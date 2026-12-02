from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.history import UsbTransferHistory


class UsbRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def add_many(self, rows: list[UsbTransferHistory]) -> None:
        if not rows:
            return
        self.session.add_all(rows)
        self.session.commit()

    def list_transfers(
        self,
        *,
        drive_letter: str | None = None,
        page: int = 1,
        page_size: int = 50,
    ) -> tuple[list[UsbTransferHistory], int]:
        stmt = select(UsbTransferHistory)
        count_stmt = select(func.count(UsbTransferHistory.id))
        if drive_letter:
            stmt = stmt.where(UsbTransferHistory.drive_letter == drive_letter)
            count_stmt = count_stmt.where(UsbTransferHistory.drive_letter == drive_letter)
        total = int(self.session.scalar(count_stmt) or 0)
        offset = max(0, (page - 1) * page_size)
        items = list(
            self.session.scalars(
                stmt.order_by(UsbTransferHistory.created_at.desc())
                .offset(offset)
                .limit(page_size)
            ).all()
        )
        return items, total
