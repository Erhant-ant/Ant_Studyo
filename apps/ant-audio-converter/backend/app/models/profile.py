from __future__ import annotations

from sqlalchemy import Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class ConversionProfile(Base):
    __tablename__ = "conversion_profiles"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String, nullable=False, unique=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    format: Mapped[str] = mapped_column(String, nullable=False)
    bitrate_mode: Mapped[str] = mapped_column(String, nullable=False)
    bitrate_kbps: Mapped[int | None] = mapped_column(Integer, nullable=True)
    vbr_quality: Mapped[int | None] = mapped_column(Integer, nullable=True)
    sample_rate: Mapped[int | None] = mapped_column(Integer, nullable=True)
    channels: Mapped[int | None] = mapped_column(Integer, nullable=True)
    normalize: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    car_mode: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    id3v1: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    embed_cover: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    ascii_filenames: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_builtin: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[str] = mapped_column(String, nullable=False)
    updated_at: Mapped[str] = mapped_column(String, nullable=False)
