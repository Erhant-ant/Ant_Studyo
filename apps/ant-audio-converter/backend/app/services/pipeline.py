from __future__ import annotations

import json
import logging
import shutil
import threading
import time
import uuid
from pathlib import Path

from sqlalchemy import func, update
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings
from app.core.errors import AppError
from app.core.paths import StoragePaths
from app.models.base import utc_now_iso
from app.models.history import DownloadHistory
from app.models.job import Job
from app.models.media import MediaItem
from app.repositories.settings_repo import SettingsRepository
from app.schemas.jobs import VIDEO_OUTPUT_FORMATS, ConversionOptions, MetadataOverride
from app.services import converter, downloader, file_manager, metadata
from app.services.converter import FORMAT_SPECS
from app.services.events import EventBus
from app.services.probe import ProbeResult, probe_media
from app.services.tools import require_ffmpeg
from app.services.url_policy import validate_url

logger = logging.getLogger(__name__)


def _emit_job_event(event_bus: EventBus, job: Job) -> None:
    event_bus.publish_threadsafe(
        {
            "type": "job_update",
            "job": {
                "id": job.id,
                "status": job.status,
                "stage": job.stage,
                "progress": round(job.progress, 2),
                "downloaded_bytes": job.downloaded_bytes,
                "total_bytes": job.total_bytes,
                "speed_bps": job.speed_bps,
                "eta_sec": job.eta_sec,
                "title": job.title,
                "error_code": job.error_code,
                "error_message": job.error_message,
                "media_item_id": job.media_item_id,
            },
        }
    )


def run_job(
    job_id: str,
    *,
    session_factory: sessionmaker[Session],
    storage: StoragePaths,
    settings: Settings,
    event_bus: EventBus,
    cancel_event: threading.Event,
) -> None:
    """Execute full conversion pipeline for a single job inside a worker thread."""
    last_db_write = 0.0
    last_event_emit = 0.0

    with session_factory() as db:
        if cancel_event.is_set():
            return
        now = utc_now_iso()
        claim = db.execute(
            update(Job)
            .where(Job.id == job_id, Job.status == "pending")
            .values(
                status="analyzing",
                stage="analyzing",
                started_at=func.coalesce(Job.started_at, now),
                attempts=Job.attempts + 1,
                progress=0.0,
                error_code=None,
                error_message=None,
                updated_at=now,
            )
        )
        db.commit()
        if int(claim.rowcount or 0) == 0:
            return

        job = db.get(Job, job_id)
        if job is None:
            return

        app_settings = SettingsRepository(
            db, default_dir=settings.effective_default_output_dir
        ).get_all()
        opts = ConversionOptions.model_validate_json(job.options_json)
        meta_override = MetadataOverride.model_validate(json.loads(job.metadata_json or "{}"))
        _emit_job_event(event_bus, job)

    job_dir = file_manager.create_job_dir(storage, job_id)

    def _update_progress(
        *,
        status: str | None = None,
        stage: str | None = None,
        progress: float | None = None,
        downloaded_bytes: int | None = None,
        total_bytes: int | None = None,
        speed_bps: float | None = None,
        eta_sec: int | None = None,
        force_db: bool = False,
    ) -> None:
        nonlocal last_db_write, last_event_emit
        now_mono = time.monotonic()
        should_db = force_db or (now_mono - last_db_write >= 1.0)
        should_evt = force_db or (now_mono - last_event_emit >= 0.25)

        if should_db:
            with session_factory() as db_inner:
                j = db_inner.get(Job, job_id)
                if j is None:
                    return
                if status is not None:
                    j.status = status
                if stage is not None:
                    j.stage = stage
                if progress is not None:
                    j.progress = float(progress)
                if downloaded_bytes is not None:
                    j.downloaded_bytes = int(downloaded_bytes)
                if total_bytes is not None:
                    j.total_bytes = total_bytes
                if speed_bps is not None:
                    j.speed_bps = speed_bps
                if eta_sec is not None:
                    j.eta_sec = eta_sec
                j.updated_at = utc_now_iso()
                db_inner.commit()
                last_db_write = now_mono
                if should_evt:
                    _emit_job_event(event_bus, j)
                    last_event_emit = now_mono
        elif should_evt:
            event_bus.publish_threadsafe(
                {
                    "type": "job_progress",
                    "job_id": job_id,
                    "status": status,
                    "stage": stage,
                    "progress": round(progress, 2) if progress is not None else None,
                    "downloaded_bytes": downloaded_bytes,
                    "total_bytes": total_bytes,
                    "speed_bps": speed_bps,
                    "eta_sec": eta_sec,
                }
            )
            last_event_emit = now_mono

    upload_cleanup_dir: Path | None = None
    job_succeeded = False
    should_clean_temp = app_settings.auto_clean_temp

    try:
        if cancel_event.is_set():
            raise AppError(code="JOB_CANCELLED", message="Job cancelled.", status_code=499)
        # Ensure FFmpeg & FFprobe exist before doing heavy work
        require_ffmpeg(settings)

        with session_factory() as db:
            job = db.get(Job, job_id)
            assert job is not None
            source_type = job.source_type
            source_url = job.source_url
            source_path_str = job.source_path
            output_dir = Path(job.output_dir)
            filename_template = job.filename_template
            duplicate_behavior = job.duplicate_behavior
            warnings_list: list[dict[str, str]] = json.loads(job.warnings_json or "[]")

        tags = metadata.Tags(
            title=meta_override.title,
            artist=meta_override.artist,
            album=meta_override.album,
            album_artist=meta_override.album_artist,
            track_number=meta_override.track_number,
            year=meta_override.year,
            genre=meta_override.genre,
        )
        cover_path: Path | None = None
        video_id: str | None = None
        duration_hint: float | None = None
        source_bitrate_hint: int | None = None
        is_video = opts.format in VIDEO_OUTPUT_FORMATS
        subtitle_files: list[Path] = []
        subs_embedded = False

        if source_type == "url":
            assert source_url is not None
            parsed = validate_url(source_url)
            video_id = parsed.video_id
            analysis = downloader.analyze_url(parsed, settings=settings)

            if cancel_event.is_set():
                raise AppError(code="JOB_CANCELLED", message="Job cancelled.", status_code=499)

            duration_hint = analysis.duration_sec
            raw_title = tags.title or analysis.track or analysis.title or (video_id or "Untitled")
            if not tags.artist:
                if analysis.artist:
                    tags.artist = analysis.artist
                elif app_settings.parse_artist_from_title and analysis.title:
                    parsed_artist, parsed_title, _ = metadata.parse_title(
                        analysis.title, analysis.channel
                    )
                    tags.artist = parsed_artist
                    if not tags.title:
                        raw_title = parsed_title
            tags.title = tags.title or raw_title
            tags.album = tags.album or analysis.album
            tags.year = tags.year or analysis.release_year

            want_cover = (opts.embed_cover and not opts.strip_cover) or opts.save_thumbnail
            if analysis.thumbnail_url and video_id and want_cover:
                cover_path = downloader.fetch_thumbnail(
                    analysis.thumbnail_url,
                    video_id,
                    storage.thumbnails,
                    work_dir=job_dir,
                    settings=settings,
                )

            with session_factory() as db:
                j = db.get(Job, job_id)
                if j:
                    j.video_id = video_id
                    j.title = tags.title
                    j.updated_at = utc_now_iso()
                    db.commit()

            est_bytes, _ = converter.estimate_size(duration_hint or 180.0, opts)
            file_manager.check_free_space(output_dir, est_bytes)

            _update_progress(status="downloading", stage="downloading", progress=0.0, force_db=True)

            def _on_dl_prog(prog: downloader.DownloadProgress) -> None:
                _update_progress(
                    status="downloading",
                    stage="downloading",
                    progress=prog.percent if prog.percent is not None else 0.0,
                    downloaded_bytes=prog.downloaded_bytes,
                    total_bytes=prog.total_bytes,
                    speed_bps=prog.speed_bps,
                    eta_sec=prog.eta_sec,
                )

            if is_video:
                input_file, subtitle_files = downloader.download_video(
                    parsed,
                    job_dir,
                    opts,
                    on_progress=_on_dl_prog,
                    cancel_event=cancel_event,
                    timeout_sec=float(settings.job_timeout_sec),
                    settings=settings,
                )
            else:
                input_file = downloader.download_audio(
                    parsed,
                    job_dir,
                    on_progress=_on_dl_prog,
                    cancel_event=cancel_event,
                    timeout_sec=float(settings.job_timeout_sec),
                    settings=settings,
                )
            probe: ProbeResult = probe_media(
                input_file,
                settings=settings,
                require_audio=(not is_video or opts.include_audio),
            )
            source_bitrate_hint = probe.audio_bitrate_kbps
        else:
            assert source_path_str is not None
            input_file = Path(source_path_str)
            if source_type == "upload":
                upload_cleanup_dir = input_file.parent
            probe = probe_media(
                input_file,
                settings=settings,
                require_audio=(not is_video or opts.include_audio),
            )
            duration_hint = probe.duration_sec
            source_bitrate_hint = probe.audio_bitrate_kbps

            fallback_stem = input_file.stem
            raw_title = tags.title or probe.tags.get("title") or fallback_stem
            if not tags.artist:
                probe_artist = probe.tags.get("artist")
                if probe_artist:
                    tags.artist = probe_artist
                elif app_settings.parse_artist_from_title:
                    parsed_artist, parsed_title, _ = metadata.parse_title(raw_title)
                    tags.artist = parsed_artist
                    if not tags.title and not probe.tags.get("title"):
                        raw_title = parsed_title
            tags.title = tags.title or raw_title
            tags.album = tags.album or probe.tags.get("album")
            tags.album_artist = tags.album_artist or probe.tags.get("album_artist")
            tags.genre = tags.genre or probe.tags.get("genre")

            with session_factory() as db:
                j = db.get(Job, job_id)
                if j:
                    j.title = tags.title
                    j.updated_at = utc_now_iso()
                    db.commit()

            est_bytes, _ = converter.estimate_size(duration_hint or 180.0, opts)
            file_manager.check_free_space(output_dir, est_bytes)

        if cancel_event.is_set():
            raise AppError(code="JOB_CANCELLED", message="Job cancelled.", status_code=499)

        warnings_list.extend(converter.quality_warnings(source_bitrate_hint, opts))

        _update_progress(status="converting", stage="converting", progress=0.0, force_db=True)
        spec = FORMAT_SPECS[opts.format]
        tmp_converted = job_dir / f"converted.{spec.ext}"

        def _on_conv_prog(pct: float) -> None:
            _update_progress(
                status="converting",
                stage="converting",
                progress=pct,
            )

        if is_video:
            eff_dur, stream_copied, subs_embedded = converter.convert_video(
                input_file,
                tmp_converted,
                opts,
                probe,
                subtitle_files=subtitle_files,
                metadata_tags={
                    "title": tags.title or "",
                    "artist": tags.artist or "",
                    "album": tags.album or "",
                },
                on_progress=_on_conv_prog,
                cancel_event=cancel_event,
                timeout_sec=float(settings.job_timeout_sec),
                settings=settings,
            )
        else:
            eff_dur, stream_copied = converter.convert_audio(
                input_file,
                tmp_converted,
                opts,
                probe,
                on_progress=_on_conv_prog,
                cancel_event=cancel_event,
                timeout_sec=float(settings.job_timeout_sec),
                settings=settings,
            )

        # Metadata writing stage
        if (app_settings.write_metadata or opts.car_mode) and (
            not is_video or opts.format == "mp4"
        ):
            _update_progress(
                status="writing_metadata", stage="writing_metadata", progress=95.0, force_db=True
            )
            cover_bytes: bytes | None = None
            if cover_path is not None and opts.embed_cover and not opts.strip_cover:
                max_px = 500 if opts.car_mode else 1000
                cover_bytes = metadata.prepare_cover(
                    cover_path, job_dir, max_px=max_px, square_crop=not is_video, settings=settings
                )
            meta_warnings = metadata.write_tags(
                tmp_converted,
                opts.format,
                tags,
                cover_jpeg=cover_bytes,
                id3v1=opts.id3v1 or opts.car_mode,
                remove_cover=opts.strip_cover,
            )
            warnings_list.extend(meta_warnings)

        # Verify output with FFprobe
        _update_progress(status="verifying", stage="verifying", progress=98.0, force_db=True)
        verified_probe = converter.verify_output(
            tmp_converted,
            opts,
            expected_duration_sec=eff_dur,
            was_stream_copied=stream_copied,
            settings=settings,
        )

        # Compute final path and move atomically
        rel_parts = file_manager.render_template(
            filename_template,  # type: ignore[arg-type]
            title=tags.title,
            artist=tags.artist,
            album=tags.album,
            index=1,
            ascii_mode=opts.ascii_filenames,
        )
        dest_path = file_manager.build_destination_path(
            output_dir,
            rel_parts,
            spec.ext,
            ascii_mode=opts.ascii_filenames,
        )
        final_path, skipped = file_manager.atomic_move_to_destination(
            tmp_converted,
            dest_path,
            duplicate_behavior,  # type: ignore[arg-type]
        )

        sha256 = file_manager.compute_sha256(final_path) if final_path.is_file() else None
        final_size = final_path.stat().st_size if final_path.is_file() else 0
        audio_info = verified_probe.primary_audio
        video_info = verified_probe.primary_video

        if not skipped and final_path.is_file():
            if opts.save_thumbnail and cover_path is not None and cover_path.is_file():
                thumb_dest = final_path.with_suffix(".jpg")
                try:
                    shutil.copy2(cover_path, thumb_dest)
                except OSError:
                    pass
            if subtitle_files and (
                not opts.embed_subtitles or not subs_embedded or opts.format == "webm"
            ):
                for sub_f in subtitle_files:
                    if not sub_f.is_file():
                        continue
                    parts = sub_f.name.split(".")
                    lang_suffix = (
                        ".".join(parts[1:]) if len(parts) >= 2 else sub_f.suffix.lstrip(".")
                    )
                    sub_dest = final_path.parent / f"{final_path.stem}.{lang_suffix}"
                    try:
                        shutil.copy2(sub_f, sub_dest)
                    except OSError:
                        pass

        resolved_codec = (
            video_info.codec_name
            if is_video and video_info is not None
            else (audio_info.codec_name if audio_info else opts.format)
        )

        with session_factory() as db:
            j = db.get(Job, job_id)
            assert j is not None
            done_now = utc_now_iso()

            has_cover_flag = 1 if (cover_path and opts.embed_cover and not opts.strip_cover) else 0
            if skipped:
                warnings_list.append(
                    {
                        "code": "FILE_SKIPPED_EXISTS",
                        "message": (
                            "Destination file already exists and was skipped: "
                            f"{final_path.name}"
                        ),
                    }
                )
                existing_media = (
                    db.query(MediaItem).filter(MediaItem.file_path == str(final_path)).first()
                )
                media_id = existing_media.id if existing_media else None
            else:
                media_id = str(uuid.uuid4())
                # If overwrite replaced an existing path, update it rather than violating UNIQUE
                existing_media = (
                    db.query(MediaItem).filter(MediaItem.file_path == str(final_path)).first()
                )
                if existing_media is not None:
                    media_id = existing_media.id
                    existing_media.job_id = j.id
                    existing_media.video_id = video_id
                    existing_media.source_type = j.source_type
                    existing_media.source_url = j.source_url
                    existing_media.file_name = final_path.name
                    existing_media.format = opts.format
                    existing_media.codec = resolved_codec
                    existing_media.bitrate_kbps = (
                        verified_probe.audio_bitrate_kbps or opts.bitrate_kbps
                    )
                    existing_media.sample_rate = audio_info.sample_rate if audio_info else None
                    existing_media.channels = audio_info.channels if audio_info else None
                    existing_media.duration_sec = verified_probe.duration_sec
                    existing_media.size_bytes = final_size
                    existing_media.title = tags.title or final_path.stem
                    existing_media.artist = tags.artist
                    existing_media.album = tags.album
                    existing_media.album_artist = tags.album_artist
                    existing_media.track_number = tags.track_number
                    existing_media.year = tags.year
                    existing_media.genre = tags.genre
                    existing_media.has_cover = has_cover_flag
                    existing_media.sha256 = sha256
                    existing_media.file_missing = 0
                    existing_media.updated_at = done_now
                else:
                    db.add(
                        MediaItem(
                            id=media_id,
                            job_id=j.id,
                            video_id=video_id,
                            source_type=j.source_type,
                            source_url=j.source_url,
                            file_path=str(final_path),
                            file_name=final_path.name,
                            format=opts.format,
                            codec=resolved_codec,
                            bitrate_kbps=verified_probe.audio_bitrate_kbps or opts.bitrate_kbps,
                            sample_rate=audio_info.sample_rate if audio_info else None,
                            channels=audio_info.channels if audio_info else None,
                            duration_sec=verified_probe.duration_sec,
                            size_bytes=final_size,
                            title=tags.title or final_path.stem,
                            artist=tags.artist,
                            album=tags.album,
                            album_artist=tags.album_artist,
                            track_number=tags.track_number,
                            year=tags.year,
                            genre=tags.genre,
                            has_cover=has_cover_flag,
                            is_favorite=0,
                            sha256=sha256,
                            file_missing=0,
                            created_at=done_now,
                            updated_at=done_now,
                        )
                    )
                db.flush()

            db.add(
                DownloadHistory(
                    id=str(uuid.uuid4()),
                    job_id=j.id,
                    media_item_id=media_id,
                    video_id=video_id,
                    source_type=j.source_type,
                    source_url=j.source_url,
                    title=tags.title or final_path.stem,
                    status="skipped" if skipped else "completed",
                    format=opts.format,
                    bitrate_kbps=verified_probe.audio_bitrate_kbps or opts.bitrate_kbps,
                    output_path=str(final_path),
                    created_at=done_now,
                )
            )

            j.status = "completed"
            j.stage = "completed"
            j.progress = 100.0
            j.media_item_id = media_id
            j.warnings_json = json.dumps(warnings_list)
            j.finished_at = done_now
            j.updated_at = done_now
            db.commit()
            _emit_job_event(event_bus, j)

        job_succeeded = True
        if upload_cleanup_dir is not None and upload_cleanup_dir.exists():
            shutil.rmtree(upload_cleanup_dir, ignore_errors=True)

    except AppError as exc:
        is_cancel = exc.code == "JOB_CANCELLED" or cancel_event.is_set()
        _finalize_failure(
            session_factory=session_factory,
            job_id=job_id,
            status="cancelled" if is_cancel else "failed",
            error_code="JOB_CANCELLED" if is_cancel else exc.code,
            error_message=exc.message,
            opts=opts,
            event_bus=event_bus,
        )
    except Exception as exc:
        logger.exception("Unexpected error in conversion pipeline for job %s", job_id, exc_info=exc)
        _finalize_failure(
            session_factory=session_factory,
            job_id=job_id,
            status="cancelled" if cancel_event.is_set() else "failed",
            error_code="JOB_CANCELLED" if cancel_event.is_set() else "PIPELINE_ERROR",
            error_message="Conversion failed due to an unexpected internal error.",
            opts=opts,
            event_bus=event_bus,
        )
    finally:
        if job_succeeded or should_clean_temp:
            file_manager.cleanup_job_dir(storage, job_id)


def _finalize_failure(
    *,
    session_factory: sessionmaker[Session],
    job_id: str,
    status: str,
    error_code: str,
    error_message: str,
    opts: ConversionOptions,
    event_bus: EventBus,
) -> None:
    with session_factory() as db:
        j = db.get(Job, job_id)
        if j is None:
            return
        now = utc_now_iso()
        j.status = status
        j.stage = status
        j.error_code = error_code
        j.error_message = error_message
        j.finished_at = now
        j.updated_at = now
        db.add(
            DownloadHistory(
                id=str(uuid.uuid4()),
                job_id=j.id,
                media_item_id=None,
                video_id=j.video_id,
                source_type=j.source_type,
                source_url=j.source_url,
                title=j.title,
                status=status,
                format=opts.format,
                bitrate_kbps=opts.bitrate_kbps,
                output_path=None,
                error_code=error_code,
                error_message=error_message,
                created_at=now,
            )
        )
        db.commit()
        _emit_job_event(event_bus, j)
