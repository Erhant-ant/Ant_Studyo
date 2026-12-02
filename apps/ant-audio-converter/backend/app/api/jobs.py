from __future__ import annotations

import json
import re
import uuid
import zipfile
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.core.errors import (
    AppError,
    ConflictError,
    ForbiddenError,
    NotFoundError,
    ValidationAppError,
)
from app.core.paths import (
    StoragePaths,
    get_storage_paths,
    is_forbidden_path,
    is_within,
    validate_output_directory,
)
from app.core.security import require_session
from app.models.base import utc_now_iso
from app.models.job import Job
from app.repositories.history_repo import HistoryRepository
from app.repositories.job_repo import JobRepository
from app.repositories.media_repo import MediaRepository
from app.repositories.settings_repo import SettingsRepository
from app.schemas.common import Page
from app.schemas.jobs import (
    BatchFailedItem,
    BatchJobCreateRequest,
    BatchJobResponse,
    BatchSkippedItem,
    ConversionOptions,
    JobCreateRequest,
    JobOut,
    JobReorderRequest,
    JobSourceInput,
    MetadataOverride,
    ZipExportRequest,
)
from app.schemas.settings import AppSettings
from app.services import file_manager
from app.services.events import EventBus
from app.services.queue_manager import QueueManager
from app.services.url_policy import validate_url

router = APIRouter(prefix="/jobs", tags=["jobs"], dependencies=[Depends(require_session)])

_UUID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I)


def job_to_out(job: Job) -> JobOut:
    try:
        warnings = json.loads(job.warnings_json or "[]")
    except json.JSONDecodeError:
        warnings = []
    return JobOut(
        id=job.id,
        batch_id=job.batch_id,
        source_type=job.source_type,
        source_url=job.source_url,
        video_id=job.video_id,
        title=job.title,
        status=job.status,
        stage=job.stage,
        position=job.position,
        progress=job.progress,
        downloaded_bytes=job.downloaded_bytes,
        total_bytes=job.total_bytes,
        speed_bps=job.speed_bps,
        eta_sec=job.eta_sec,
        warnings=warnings,
        error_code=job.error_code,
        error_message=job.error_message,
        attempts=job.attempts,
        media_item_id=job.media_item_id,
        output_dir=job.output_dir,
        filename_template=job.filename_template,
        duplicate_behavior=job.duplicate_behavior,
        created_at=job.created_at,
        started_at=job.started_at,
        finished_at=job.finished_at,
        updated_at=job.updated_at,
    )


def _resolve_target_output_dir(
    requested_dir: str | None,
    app_settings: AppSettings,
    settings: Settings,
) -> str:
    if requested_dir is not None:
        resolved_out = validate_output_directory(requested_dir, settings.project_root)
        allowed_roots = [Path(p).resolve() for p in app_settings.allowed_output_dirs]
        default_root = Path(app_settings.default_output_dir).resolve()
        if default_root not in allowed_roots:
            allowed_roots.append(default_root)
        if not any(is_within(root, resolved_out) for root in allowed_roots):
            raise ForbiddenError(
                code="OUTPUT_DIR_NOT_ALLOWED",
                message="Requested output directory is not in allowed output directories.",
            )
        return str(resolved_out)

    resolved_out = validate_output_directory(
        app_settings.default_output_dir, settings.project_root
    )
    return str(resolved_out)


def _resolve_job_source(
    source: JobSourceInput,
    storage: StoragePaths,
    settings: Settings,
) -> tuple[str | None, str | None, str | None]:
    if source.type == "url":
        parsed = validate_url(source.url or "")
        if parsed.kind == "playlist":
            raise ValidationAppError(
                code="PLAYLIST_REQUIRES_BATCH",
                message="Playlists cannot be submitted as a single conversion job.",
            )
        return parsed.canonical_url, None, parsed.video_id

    if source.type == "upload":
        uid = (source.upload_id or "").strip()
        if not _UUID_RE.match(uid):
            raise ValidationAppError(code="INVALID_UPLOAD_ID", message="Invalid upload_id.")
        upload_dir = (storage.temp_uploads / uid).resolve()
        if not is_within(storage.temp_uploads, upload_dir) or not upload_dir.is_dir():
            raise NotFoundError(code="UPLOAD_NOT_FOUND", message="Uploaded file was not found.")
        files = [p for p in upload_dir.iterdir() if p.is_file()]
        if not files:
            raise NotFoundError(code="UPLOAD_NOT_FOUND", message="Uploaded file was not found.")
        return None, str(files[0].resolve()), None

    raw_path = (source.path or "").strip()
    if ".." in Path(raw_path).parts:
        raise ValidationAppError(code="INVALID_PATH", message="Invalid local file path.")
    candidate = Path(raw_path)
    if not candidate.is_absolute():
        raise ValidationAppError(
            code="INVALID_PATH", message="Local file path must be absolute."
        )
    resolved_src = candidate.resolve()
    if is_forbidden_path(resolved_src.parent, settings.project_root):
        raise ForbiddenError(
            code="FORBIDDEN_PATH",
            message="Reading files from system or source directories is forbidden.",
        )
    if not resolved_src.is_file():
        raise NotFoundError(code="FILE_NOT_FOUND", message="Local media file does not exist.")
    return None, str(resolved_src), None


def _build_job_row(
    *,
    batch_id: str | None,
    source_type: str,
    source_url: str | None,
    source_path: str | None,
    video_id: str | None,
    position: int,
    options: ConversionOptions,
    metadata: MetadataOverride,
    target_output_dir: str,
    filename_template: str,
    duplicate_behavior: str,
) -> Job:
    now = utc_now_iso()
    return Job(
        id=str(uuid.uuid4()),
        batch_id=batch_id,
        source_type=source_type,
        source_url=source_url,
        source_path=source_path,
        video_id=video_id,
        title=metadata.title,
        status="pending",
        stage="pending",
        position=position,
        options_json=options.model_dump_json(),
        metadata_json=metadata.model_dump_json(),
        output_dir=target_output_dir,
        filename_template=filename_template,
        duplicate_behavior=duplicate_behavior,
        progress=0.0,
        downloaded_bytes=0,
        total_bytes=None,
        speed_bps=None,
        eta_sec=None,
        warnings_json="[]",
        error_code=None,
        error_message=None,
        attempts=0,
        media_item_id=None,
        created_at=now,
        started_at=None,
        finished_at=None,
        updated_at=now,
    )


@router.post("", response_model=JobOut, status_code=status.HTTP_201_CREATED)
def create_job(
    payload: JobCreateRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> JobOut:
    storage = get_storage_paths(settings.resolved_storage_dir)
    app_settings = SettingsRepository(
        db, default_dir=settings.effective_default_output_dir
    ).get_all()

    target_output_dir = _resolve_target_output_dir(payload.output_dir, app_settings, settings)
    source_url, source_path, video_id = _resolve_job_source(payload.source, storage, settings)

    job_repo = JobRepository(db)
    job = _build_job_row(
        batch_id=None,
        source_type=payload.source.type,
        source_url=source_url,
        source_path=source_path,
        video_id=video_id,
        position=job_repo.next_position(),
        options=payload.options,
        metadata=payload.metadata,
        target_output_dir=target_output_dir,
        filename_template=payload.filename_template or app_settings.filename_template,
        duplicate_behavior=payload.duplicate_behavior or app_settings.duplicate_behavior,
    )
    created = job_repo.create(job)

    queue_mgr: QueueManager = request.app.state.queue
    queue_mgr.notify()
    return job_to_out(created)


@router.post("/batch", response_model=BatchJobResponse, status_code=status.HTTP_201_CREATED)
def create_batch_jobs(
    payload: BatchJobCreateRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> BatchJobResponse:
    storage = get_storage_paths(settings.resolved_storage_dir)
    app_settings = SettingsRepository(
        db, default_dir=settings.effective_default_output_dir
    ).get_all()
    target_output_dir = _resolve_target_output_dir(payload.output_dir, app_settings, settings)

    batch_id = str(uuid.uuid4())
    job_repo = JobRepository(db)
    media_repo = MediaRepository(db)
    history_repo = HistoryRepository(db)
    next_pos = job_repo.next_position()

    seen_video_ids: set[str] = set()
    to_create: list[Job] = []
    skipped: list[BatchSkippedItem] = []
    failed: list[BatchFailedItem] = []

    fn_tpl = payload.filename_template or app_settings.filename_template
    dup_behav = payload.duplicate_behavior or app_settings.duplicate_behavior

    for item in payload.items:
        raw_label = item.source.url or item.source.upload_id or item.source.path or ""
        try:
            source_url, source_path, video_id = _resolve_job_source(item.source, storage, settings)
        except AppError as exc:
            failed.append(
                BatchFailedItem(
                    source=raw_label,
                    error_code=exc.code,
                    error_message=exc.message,
                )
            )
            continue

        if video_id:
            if video_id in seen_video_ids:
                skipped.append(
                    BatchSkippedItem(
                        source=source_url or raw_label,
                        video_id=video_id,
                        reason="DUPLICATE_IN_BATCH",
                    )
                )
                continue
            seen_video_ids.add(video_id)

            if payload.skip_already_converted:
                existing_media = media_repo.find_by_video_id(video_id)
                has_file = any(Path(m.file_path).is_file() for m in existing_media)
                if has_file or history_repo.has_completed_video(video_id):
                    skipped.append(
                        BatchSkippedItem(
                            source=source_url or raw_label,
                            video_id=video_id,
                            reason="ALREADY_CONVERTED",
                        )
                    )
                    continue

        to_create.append(
            _build_job_row(
                batch_id=batch_id,
                source_type=item.source.type,
                source_url=source_url,
                source_path=source_path,
                video_id=video_id,
                position=next_pos,
                options=payload.options,
                metadata=item.metadata,
                target_output_dir=target_output_dir,
                filename_template=fn_tpl,
                duplicate_behavior=dup_behav,
            )
        )
        next_pos += 1

    created = job_repo.create_many(to_create)
    if created:
        queue_mgr: QueueManager = request.app.state.queue
        queue_mgr.notify()

    return BatchJobResponse(
        batch_id=batch_id,
        queued_jobs=[job_to_out(j) for j in created],
        skipped_items=skipped,
        failed_items=failed,
    )


@router.post("/reorder", response_model=list[JobOut])
def reorder_pending_jobs(
    payload: JobReorderRequest,
    db: Session = Depends(get_db),
) -> list[JobOut]:
    updated = JobRepository(db).reorder_pending(payload.job_ids)
    return [job_to_out(j) for j in updated]


@router.post("/clear-finished", response_model=dict[str, int])
def clear_finished_jobs(db: Session = Depends(get_db)) -> dict[str, int]:
    cleared = JobRepository(db).clear_finished()
    return {"cleared": cleared}


@router.post("/export-zip")
def export_library_zip(
    payload: ZipExportRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> FileResponse:
    storage = get_storage_paths(settings.resolved_storage_dir)
    media_repo = MediaRepository(db)

    files: list[Path] = []
    total_bytes = 0
    max_zip_bytes = 2 * 1024 * 1024 * 1024  # 2 GiB safety limit per ZIP export
    for mid in payload.media_ids:
        item = media_repo.get(mid)
        if item is None:
            raise NotFoundError(code="MEDIA_NOT_FOUND", message=f"Media item not found: {mid}")
        p = Path(item.file_path).resolve()
        if is_forbidden_path(p.parent, settings.project_root):
            raise ForbiddenError(
                code="FORBIDDEN_PATH",
                message="Exporting files from restricted system or project paths is forbidden.",
            )
        if not p.is_file():
            raise NotFoundError(
                code="FILE_NOT_FOUND",
                message=f"Audio file is missing on disk: {item.file_name}",
            )
        file_size = p.stat().st_size
        total_bytes += file_size
        if total_bytes > max_zip_bytes:
            raise ValidationAppError(
                code="EXPORT_TOO_LARGE",
                message="Selected files exceed the 2 GiB maximum ZIP export size.",
            )
        files.append(p)

    file_manager.check_free_space(storage.temp_exports, total_bytes)
    storage.temp_exports.mkdir(parents=True, exist_ok=True)
    zip_path = (storage.temp_exports / f"ant-audio-export-{uuid.uuid4().hex[:12]}.zip").resolve()

    used_names: set[str] = set()
    with zipfile.ZipFile(zip_path, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        for src in files:
            safe_name = file_manager.sanitize_component(src.name, preserve_extension=True)
            arc_name = safe_name
            counter = 2
            while arc_name.lower() in used_names:
                stem = Path(safe_name).stem
                ext = Path(safe_name).suffix
                arc_name = f"{stem} ({counter}){ext}"
                counter += 1
            used_names.add(arc_name.lower())
            zf.write(src, arcname=arc_name)

    background_tasks.add_task(lambda p: p.unlink(missing_ok=True), zip_path)
    return FileResponse(
        path=zip_path,
        media_type="application/zip",
        filename="ant-audio-export.zip",
    )


@router.get("", response_model=Page[JobOut])
def list_jobs(
    status_filter: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> Page[JobOut]:
    rows, total = JobRepository(db).list_jobs(status=status_filter, page=page, page_size=page_size)
    return Page(items=[job_to_out(r) for r in rows], total=total, page=page, page_size=page_size)


@router.get("/{job_id}", response_model=JobOut)
def get_job(job_id: str, db: Session = Depends(get_db)) -> JobOut:
    job = JobRepository(db).get(job_id)
    if job is None:
        raise NotFoundError(code="JOB_NOT_FOUND", message="Job not found.")
    return job_to_out(job)


@router.post("/{job_id}/cancel", response_model=JobOut)
def cancel_job(
    job_id: str,
    request: Request,
    db: Session = Depends(get_db),
) -> JobOut:
    job = JobRepository(db).get(job_id)
    if job is None:
        raise NotFoundError(code="JOB_NOT_FOUND", message="Job not found.")
    queue_mgr: QueueManager = request.app.state.queue
    queue_mgr.cancel_job(job_id)
    db.expire_all()
    refreshed = JobRepository(db).get(job_id)
    assert refreshed is not None
    return job_to_out(refreshed)


@router.post("/{job_id}/retry", response_model=JobOut)
def retry_job(
    job_id: str,
    request: Request,
    db: Session = Depends(get_db),
) -> JobOut:
    repo = JobRepository(db)
    existing = repo.get(job_id)
    if existing is None:
        raise NotFoundError(code="JOB_NOT_FOUND", message="Job not found.")
    if existing.status not in ("failed", "cancelled", "interrupted"):
        raise ConflictError(
            code="JOB_NOT_RETRYABLE",
            message=f"Job in status '{existing.status}' cannot be retried.",
        )
    retried = repo.retry_job(job_id)
    assert retried is not None

    event_bus: EventBus = request.app.state.events
    event_bus.publish_threadsafe(
        {
            "type": "job_update",
            "job": {
                "id": retried.id,
                "status": retried.status,
                "stage": retried.stage,
                "progress": retried.progress,
                "error_code": None,
                "error_message": None,
            },
        }
    )
    queue_mgr: QueueManager = request.app.state.queue
    queue_mgr.notify()
    return job_to_out(retried)
