from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.history import DownloadHistory


class HistoryRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def add(self, entry: DownloadHistory) -> DownloadHistory:
        self.session.add(entry)
        self.session.commit()
        self.session.refresh(entry)
        return entry

    def has_completed_video(self, video_id: str) -> bool:
        stmt = (
            select(func.count(DownloadHistory.id))
            .where(DownloadHistory.video_id == video_id)
            .where(DownloadHistory.status == "completed")
        )
        return int(self.session.scalar(stmt) or 0) > 0

    def list_history(
        self,
        *,
        status: str | None = None,
        source_type: str | None = None,
        video_id: str | None = None,
        page: int = 1,
        page_size: int = 50,
    ) -> tuple[list[DownloadHistory], int]:
        stmt = select(DownloadHistory)
        count_stmt = select(func.count(DownloadHistory.id))

        if status:
            stmt = stmt.where(DownloadHistory.status == status)
            count_stmt = count_stmt.where(DownloadHistory.status == status)
        if source_type:
            stmt = stmt.where(DownloadHistory.source_type == source_type)
            count_stmt = count_stmt.where(DownloadHistory.source_type == source_type)
        if video_id:
            stmt = stmt.where(DownloadHistory.video_id == video_id)
            count_stmt = count_stmt.where(DownloadHistory.video_id == video_id)

        total = int(self.session.scalar(count_stmt) or 0)
        offset = max(0, (page - 1) * page_size)
        stmt = stmt.order_by(DownloadHistory.created_at.desc()).offset(offset).limit(page_size)
        items = list(self.session.scalars(stmt).all())
        return items, total
