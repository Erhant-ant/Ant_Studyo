from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_session
from app.repositories.history_repo import HistoryRepository
from app.schemas.common import Page
from app.schemas.history import DownloadHistoryOut

router = APIRouter(prefix="/history", tags=["history"], dependencies=[Depends(require_session)])


@router.get("", response_model=Page[DownloadHistoryOut])
def list_history(
    status: str | None = Query(default=None),
    source_type: str | None = Query(default=None),
    video_id: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> Page[DownloadHistoryOut]:
    rows, total = HistoryRepository(db).list_history(
        status=status,
        source_type=source_type,
        video_id=video_id,
        page=page,
        page_size=page_size,
    )
    items = [
        DownloadHistoryOut(
            id=r.id,
            job_id=r.job_id,
            media_item_id=r.media_item_id,
            video_id=r.video_id,
            source_type=r.source_type,
            source_url=r.source_url,
            title=r.title,
            status=r.status,
            format=r.format,
            bitrate_kbps=r.bitrate_kbps,
            output_path=r.output_path,
            error_code=r.error_code,
            error_message=r.error_message,
            created_at=r.created_at,
        )
        for r in rows
    ]
    return Page(items=items, total=total, page=page, page_size=page_size)
