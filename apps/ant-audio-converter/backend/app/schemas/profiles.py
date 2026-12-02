from __future__ import annotations

from pydantic import BaseModel


class ConversionProfileOut(BaseModel):
    id: str
    name: str
    description: str
    format: str
    bitrate_mode: str
    bitrate_kbps: int | None = None
    vbr_quality: int | None = None
    sample_rate: int | None = None
    channels: int | None = None
    normalize: bool
    car_mode: bool
    id3v1: bool
    embed_cover: bool
    ascii_filenames: bool
    is_builtin: bool
