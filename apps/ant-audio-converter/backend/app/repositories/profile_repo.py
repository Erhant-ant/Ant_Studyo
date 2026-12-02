from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.profile import ConversionProfile


class ProfileRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def list_all(self) -> list[ConversionProfile]:
        stmt = select(ConversionProfile).order_by(
            ConversionProfile.is_builtin.desc(),
            ConversionProfile.name.asc(),
        )
        return list(self.session.scalars(stmt).all())

    def get_by_id(self, profile_id: str) -> ConversionProfile | None:
        return self.session.get(ConversionProfile, profile_id)
