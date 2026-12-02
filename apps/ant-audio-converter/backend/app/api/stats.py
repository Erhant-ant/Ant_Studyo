from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.core.paths import safe_disk_usage
from app.core.security import require_session
from app.repositories.job_repo import ACTIVE_JOB_STATUSES, JobRepository
from app.repositories.media_repo import MediaRepository
from app.repositories.settings_repo import SettingsRepository
from app.schemas.system import StatsResponse

router = APIRouter(prefix="/stats", tags=["stats"], dependencies=[Depends(require_session)])


@router.get("", response_model=StatsResponse)
def get_stats(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> StatsResponse:
    media_repo = MediaRepository(db)
    job_repo = JobRepository(db)
    settings_repo = SettingsRepository(db, default_dir=settings.effective_default_output_dir)

    app_settings = settings_repo.get_all()
    completed_count, total_size = media_repo.stats()
    _, _, free_bytes = safe_disk_usage(Path(app_settings.default_output_dir))
    active_count = job_repo.count_by_statuses(ACTIVE_JOB_STATUSES)
    pending_count = job_repo.count_by_statuses(("pending",))

    return StatsResponse(
        completed_media_count=completed_count,
        total_archive_size_bytes=total_size,
        output_disk_free_bytes=free_bytes,
        active_jobs_count=active_count,
        pending_jobs_count=pending_count,
    )
