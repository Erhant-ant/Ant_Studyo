from __future__ import annotations

import asyncio
import re
import shutil
import uuid
from pathlib import Path
from urllib.parse import unquote

from fastapi import APIRouter, Depends, Request
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.core.errors import (
    AppError,
    ForbiddenError,
    MediaCorruptError,
    NotFoundError,
    ValidationAppError,
)
from app.core.paths import get_storage_paths, is_forbidden_path, is_within
from app.core.security import require_session
from app.repositories.history_repo import HistoryRepository
from app.repositories.media_repo import MediaRepository
from app.repositories.settings_repo import SettingsRepository
from app.schemas.jobs import VIDEO_OUTPUT_FORMATS, ConversionOptions
from app.schemas.media import (
    AnalyzeRequest,
    AnalyzeResponse,
    AudioFormatOption,
    BatchAnalyzeItem,
    BatchAnalyzeRequest,
    BatchAnalyzeResponse,
    ChapterInfo,
    EstimateRequest,
    EstimateResponse,
    LocalProbeRequest,
    LocalProbeResponse,
    PlaylistEntryInfo,
    ProbeSummary,
    SubtitleTrackInfo,
    UploadResponse,
    VideoFormatOption,
)
from app.services import converter, downloader
from app.services.file_manager import sanitize_component
from app.services.probe import ProbeResult, probe_media
from app.services.url_policy import validate_url

router = APIRouter(prefix="/media", tags=["media"], dependencies=[Depends(require_session)])

ALLOWED_MEDIA_EXTENSIONS = frozenset(
    {
        "mp4",
        "mkv",
        "webm",
        "mov",
        "avi",
        "m4v",
        "flv",
        "wmv",
        "ts",
        "3gp",
        "mp3",
        "wav",
        "flac",
        "m4a",
        "aac",
        "ogg",
        "opus",
        "wma",
        "aif",
        "aiff",
    }
)
_VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")


def _probe_to_summary(probe: ProbeResult) -> ProbeSummary:
    audio = probe.primary_audio
    return ProbeSummary(
        format_name=probe.format_name,
        duration_sec=probe.duration_sec,
        size_bytes=probe.size_bytes,
        has_video=probe.has_video,
        codec=audio.codec_name if audio else None,
        bitrate_kbps=probe.audio_bitrate_kbps,
        sample_rate=audio.sample_rate if audio else None,
        channels=audio.channels if audio else None,
    )


def _is_video_converted(db: Session, video_id: str | None) -> bool:
    if not video_id:
        return False
    items = MediaRepository(db).find_by_video_id(video_id)
    if any(Path(item.file_path).is_file() for item in items):
        return True
    return HistoryRepository(db).has_completed_video(video_id)


@router.post("/analyze", response_model=AnalyzeResponse)
async def analyze_media(
    payload: AnalyzeRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AnalyzeResponse:
    parsed = validate_url(payload.url)
    analysis = await asyncio.to_thread(downloader.analyze_url, parsed, settings)
    storage = get_storage_paths(settings.resolved_storage_dir)

    app_settings = SettingsRepository(
        db, default_dir=settings.effective_default_output_dir
    ).get_all()
    is_video_default = app_settings.default_format in VIDEO_OUTPUT_FORMATS
    default_opts = ConversionOptions(
        format=app_settings.default_format,
        bitrate_mode=(
            "lossless"
            if app_settings.default_format in ("wav", "flac")
            else (
                "cbr"
                if is_video_default or app_settings.default_bitrate != "vbr"
                else "vbr"
            )
        ),
        bitrate_kbps=(
            None
            if (
                app_settings.default_format in ("wav", "flac")
                or (not is_video_default and app_settings.default_bitrate == "vbr")
            )
            else (
                192
                if is_video_default and app_settings.default_bitrate == "vbr"
                else int(app_settings.default_bitrate)
            )
        ),
        car_mode=app_settings.car_mode if app_settings.default_format == "mp3" else False,
        normalize=app_settings.normalize,
        embed_cover=app_settings.embed_cover,
        ascii_filenames=app_settings.ascii_filenames,
    )

    if analysis.kind == "playlist":
        entries = [
            PlaylistEntryInfo(
                index=e.index,
                video_id=e.video_id,
                title=e.title,
                uploader=e.uploader,
                duration_sec=e.duration_sec,
                url=e.url,
                already_converted=_is_video_converted(db, e.video_id),
            )
            for e in analysis.entries
        ]
        return AnalyzeResponse(
            kind="playlist",
            canonical_url=analysis.canonical_url,
            playlist_id=analysis.playlist_id,
            title=analysis.title,
            channel=analysis.channel,
            entries=entries,
        )

    cached_thumb_url: str | None = None
    if analysis.thumbnail_url and analysis.video_id:
        cached = await asyncio.to_thread(
            downloader.fetch_thumbnail,
            analysis.thumbnail_url,
            analysis.video_id,
            storage.thumbnails,
            work_dir=storage.temp,
            settings=settings,
        )
        if cached is not None:
            cached_thumb_url = f"/api/v1/media/thumbnails/{analysis.video_id}"

    est_bytes: int | None = None
    est_approx = False
    if analysis.duration_sec is not None:
        est_bytes, est_approx = converter.estimate_size(analysis.duration_sec, default_opts)

    best_abr = max(
        (int(round(f.abr_kbps)) for f in analysis.audio_formats if f.abr_kbps),
        default=None,
    )
    warnings = converter.quality_warnings(best_abr, default_opts)

    downloaded_formats: list[str] = []
    if analysis.video_id:
        items_for_vid = MediaRepository(db).find_by_video_id(analysis.video_id)
        downloaded_formats = sorted(
            {
                it.format.lower()
                for it in items_for_vid
                if Path(it.file_path).is_file()
            }
        )

    return AnalyzeResponse(
        kind=analysis.kind,
        canonical_url=analysis.canonical_url,
        video_id=analysis.video_id,
        playlist_id=analysis.playlist_id,
        title=analysis.title,
        channel=analysis.channel,
        artist=analysis.artist,
        track=analysis.track,
        album=analysis.album,
        release_year=analysis.release_year,
        duration_sec=analysis.duration_sec,
        thumbnail_url=analysis.thumbnail_url,
        cached_thumbnail_url=cached_thumb_url,
        audio_formats=[
            AudioFormatOption(
                format_id=f.format_id,
                ext=f.ext,
                acodec=f.acodec,
                abr_kbps=f.abr_kbps,
                asr_hz=f.asr_hz,
                filesize_bytes=f.filesize_bytes,
            )
            for f in analysis.audio_formats
        ],
        video_formats=[
            VideoFormatOption(
                format_id=v.format_id,
                ext=v.ext,
                vcodec=v.vcodec,
                height=v.height,
                width=v.width,
                fps=v.fps,
                tbr_kbps=v.tbr_kbps,
                filesize_bytes=v.filesize_bytes,
                quality_label=v.quality_label,
            )
            for v in analysis.video_formats
        ],
        chapters=[
            ChapterInfo(title=c.title, start_time=c.start_time, end_time=c.end_time)
            for c in analysis.chapters
        ],
        subtitle_languages=[
            SubtitleTrackInfo(lang=s.lang, name=s.name, is_auto=s.is_auto)
            for s in analysis.subtitle_languages
        ],
        already_converted=_is_video_converted(db, analysis.video_id),
        downloaded_formats=downloaded_formats,
        estimated_size_bytes=est_bytes,
        estimated_size_is_approx=est_approx,
        warnings=warnings,
    )


@router.post("/analyze-batch", response_model=BatchAnalyzeResponse)
async def analyze_media_batch(
    payload: BatchAnalyzeRequest,
    request: Request,
    settings: Settings = Depends(get_settings),
) -> BatchAnalyzeResponse:
    sem = asyncio.Semaphore(3)
    seen_video_ids: set[str] = set()
    cleaned_urls = [u.strip() for u in payload.urls if u.strip()]
    session_factory = request.app.state.db.session_factory

    async def _analyze_one(raw_url: str, is_dup: bool) -> BatchAnalyzeItem:
        if is_dup:
            return BatchAnalyzeItem(
                raw_url=raw_url,
                ok=False,
                duplicate_in_batch=True,
                error_code="DUPLICATE_IN_BATCH",
                error_message="Duplicate video URL in batch.",
            )
        async with sem:
            try:
                with session_factory() as task_db:
                    res = await analyze_media(
                        AnalyzeRequest(url=raw_url),
                        db=task_db,
                        settings=settings,
                    )
                return BatchAnalyzeItem(raw_url=raw_url, ok=True, result=res)
            except AppError as exc:
                return BatchAnalyzeItem(
                    raw_url=raw_url,
                    ok=False,
                    error_code=exc.code,
                    error_message=exc.message,
                )
            except Exception:
                return BatchAnalyzeItem(
                    raw_url=raw_url,
                    ok=False,
                    error_code="ANALYZE_FAILED",
                    error_message="Failed to analyze media URL.",
                )

    tasks = []
    for raw_url in cleaned_urls:
        is_dup = False
        try:
            parsed = validate_url(raw_url)
            if parsed.video_id:
                if parsed.video_id in seen_video_ids:
                    is_dup = True
                else:
                    seen_video_ids.add(parsed.video_id)
        except AppError:
            pass
        tasks.append(_analyze_one(raw_url, is_dup))

    results = await asyncio.gather(*tasks)
    return BatchAnalyzeResponse(items=list(results))


@router.post("/upload", response_model=UploadResponse)
async def upload_media(
    request: Request,
    settings: Settings = Depends(get_settings),
) -> UploadResponse:
    raw_header_name = request.headers.get("x-filename", "")
    if not raw_header_name.strip():
        raise ValidationAppError(
            code="MISSING_FILENAME",
            message="X-Filename header is required for streamed uploads.",
        )

    decoded_name = Path(unquote(raw_header_name.strip())).name
    ext = Path(decoded_name).suffix.lstrip(".").lower()
    if ext not in ALLOWED_MEDIA_EXTENSIONS:
        raise ValidationAppError(
            code="UNSUPPORTED_FILE_TYPE",
            message=f"File extension '.{ext or 'none'}' is not a supported audio/video format.",
        )

    safe_name = sanitize_component(decoded_name, preserve_extension=True)
    storage = get_storage_paths(settings.resolved_storage_dir)
    upload_id = str(uuid.uuid4())
    upload_dir = (storage.temp_uploads / upload_id).resolve()
    if not is_within(storage.temp_uploads, upload_dir):
        raise ValidationAppError(code="INVALID_UPLOAD_DIR", message="Invalid upload path.")
    upload_dir.mkdir(parents=True, exist_ok=True)
    dest_file = upload_dir / safe_name

    max_bytes = settings.max_upload_bytes
    total_written = 0
    try:
        with dest_file.open("wb") as fh:
            async for chunk in request.stream():
                if not chunk:
                    continue
                total_written += len(chunk)
                if total_written > max_bytes:
                    raise AppError(
                        code="FILE_TOO_LARGE",
                        message=f"Upload exceeds maximum limit of {settings.max_upload_mb} MB.",
                        status_code=413,
                    )
                fh.write(chunk)

        if total_written == 0:
            raise MediaCorruptError(
                code="EMPTY_UPLOAD",
                message="Uploaded file is empty.",
            )

        probe = await asyncio.to_thread(
            probe_media, dest_file, settings=settings, require_audio=True
        )
    except Exception:
        shutil.rmtree(upload_dir, ignore_errors=True)
        raise

    return UploadResponse(
        upload_id=upload_id,
        filename=safe_name,
        size_bytes=total_written,
        probe=_probe_to_summary(probe),
    )


@router.post("/local", response_model=LocalProbeResponse)
async def probe_local_file(
    payload: LocalProbeRequest,
    settings: Settings = Depends(get_settings),
) -> LocalProbeResponse:
    raw = payload.path.strip()
    if ".." in Path(raw).parts:
        raise ValidationAppError(
            code="INVALID_PATH",
            message="Relative '..' segments are not allowed in local file path.",
        )
    candidate = Path(raw)
    if not candidate.is_absolute():
        raise ValidationAppError(
            code="INVALID_PATH",
            message="Local file path must be absolute.",
        )
    resolved = candidate.resolve()
    if is_forbidden_path(resolved.parent, settings.project_root):
        raise ForbiddenError(
            code="FORBIDDEN_PATH",
            message="Reading files from system or application source directories is not permitted.",
        )
    if not resolved.is_file():
        raise NotFoundError(
            code="FILE_NOT_FOUND",
            message="Selected local media file does not exist.",
        )

    ext = resolved.suffix.lstrip(".").lower()
    if ext not in ALLOWED_MEDIA_EXTENSIONS:
        raise ValidationAppError(
            code="UNSUPPORTED_FILE_TYPE",
            message=f"File extension '.{ext or 'none'}' is not a supported audio/video format.",
        )

    probe = await asyncio.to_thread(probe_media, resolved, settings=settings, require_audio=True)
    return LocalProbeResponse(
        path=str(resolved),
        filename=resolved.name,
        probe=_probe_to_summary(probe),
    )


@router.post("/estimate", response_model=EstimateResponse)
def estimate_conversion(payload: EstimateRequest) -> EstimateResponse:
    est_bytes, is_approx = converter.estimate_size(payload.duration_sec, payload.options)
    warnings = converter.quality_warnings(payload.source_bitrate_kbps, payload.options)
    return EstimateResponse(
        estimated_bytes=est_bytes,
        is_approximate=is_approx,
        warnings=warnings,
    )


@router.get("/thumbnails/{video_id}")
def get_cached_thumbnail(
    video_id: str,
    settings: Settings = Depends(get_settings),
) -> FileResponse:
    if not _VIDEO_ID_RE.match(video_id):
        raise ValidationAppError(code="INVALID_VIDEO_ID", message="Invalid video ID.")
    storage = get_storage_paths(settings.resolved_storage_dir)
    thumb_path = (storage.thumbnails / f"{video_id}.jpg").resolve()
    if not is_within(storage.thumbnails, thumb_path) or not thumb_path.is_file():
        raise NotFoundError(code="THUMBNAIL_NOT_FOUND", message="Thumbnail not found in cache.")
    return FileResponse(thumb_path, media_type="image/jpeg")
