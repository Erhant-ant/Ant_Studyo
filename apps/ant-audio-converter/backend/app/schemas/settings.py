from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator

AudioFormat = Literal["mp3", "wav", "flac", "m4a", "aac", "ogg", "opus"]
VideoFormat = Literal["mp4", "mkv", "webm"]
OutputFormat = Literal["mp3", "wav", "flac", "m4a", "aac", "ogg", "opus", "mp4", "mkv", "webm"]
VideoQuality = Literal["best", "2160p", "1440p", "1080p", "720p", "480p", "360p"]
VideoCodecPreference = Literal["auto", "h264", "vp9"]
FilenameTemplate = Literal["title", "artist_title", "index_artist_title", "artist_album_title"]
DuplicateBehavior = Literal["rename", "skip", "overwrite"]

_ALLOWED_BITRATES = {64, 96, 128, 160, 192, 256, 320}


def _validate_bitrate(value: int | str) -> int | Literal["vbr"]:
    if isinstance(value, str):
        if value.lower() == "vbr":
            return "vbr"
        raise ValueError("Bitrate string must be 'vbr'")
    if value not in _ALLOWED_BITRATES:
        raise ValueError(f"Unsupported bitrate {value}; allowed: {sorted(_ALLOWED_BITRATES)}")
    return value


class AppSettings(BaseModel):
    language: Literal["tr", "en"] = "tr"
    theme: Literal["dark", "light", "system"] = "dark"
    default_format: OutputFormat = "mp3"
    default_bitrate: int | Literal["vbr"] = 192
    default_output_dir: str
    allowed_output_dirs: list[str] = Field(default_factory=list)
    concurrency: int = Field(default=2, ge=1, le=4)
    filename_template: FilenameTemplate = "artist_title"
    embed_cover: bool = True
    write_metadata: bool = True
    normalize: bool = False
    car_mode: bool = False
    notify_on_complete: bool = True
    auto_clean_temp: bool = True
    duplicate_behavior: DuplicateBehavior = "rename"
    history_retention_days: int = Field(default=90, ge=0, le=3650)
    parse_artist_from_title: bool = True
    ascii_filenames: bool = False

    @field_validator("default_bitrate")
    @classmethod
    def check_bitrate(cls, value: int | str) -> int | Literal["vbr"]:
        return _validate_bitrate(value)


class AppSettingsPatch(BaseModel):
    language: Literal["tr", "en"] | None = None
    theme: Literal["dark", "light", "system"] | None = None
    default_format: OutputFormat | None = None
    default_bitrate: int | Literal["vbr"] | None = None
    default_output_dir: str | None = None
    allowed_output_dirs: list[str] | None = None
    concurrency: int | None = Field(default=None, ge=1, le=4)
    filename_template: FilenameTemplate | None = None
    embed_cover: bool | None = None
    write_metadata: bool | None = None
    normalize: bool | None = None
    car_mode: bool | None = None
    notify_on_complete: bool | None = None
    auto_clean_temp: bool | None = None
    duplicate_behavior: DuplicateBehavior | None = None
    history_retention_days: int | None = Field(default=None, ge=0, le=3650)
    parse_artist_from_title: bool | None = None
    ascii_filenames: bool | None = None

    @field_validator("default_bitrate")
    @classmethod
    def check_bitrate(cls, value: int | str | None) -> int | Literal["vbr"] | None:
        if value is None:
            return None
        return _validate_bitrate(value)
