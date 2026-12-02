from __future__ import annotations

import sys
from pathlib import Path
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.core.paths import default_output_dir

APP_NAME = "Ant Audio Converter"
APP_VERSION = "1.0.0"

_ALLOWED_LOOPBACK_HOSTS = {"127.0.0.1", "::1", "localhost"}


def _detect_project_root() -> Path:
    if getattr(sys, "frozen", False):
        exe_dir = Path(sys.executable).resolve().parent
        if (exe_dir / "frontend" / "build" / "web").is_dir():
            return exe_dir
        if (exe_dir.parent.parent / "backend").is_dir():
            return exe_dir.parent.parent
        return exe_dir
    return Path(__file__).resolve().parents[3]


_DEFAULT_PROJECT_ROOT = _detect_project_root()


class Settings(BaseSettings):
    """Application settings loaded from environment variables and .env."""

    model_config = SettingsConfigDict(
        env_prefix="AAC_",
        env_file=str(_DEFAULT_PROJECT_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    host: str = "127.0.0.1"
    port: int = Field(default=8765, ge=1024, le=65535)
    dev_mode: bool = False
    dev_origins: list[str] = Field(
        default_factory=lambda: [
            "http://127.0.0.1:8766",
            "http://localhost:8766",
        ]
    )

    project_root: Path = _DEFAULT_PROJECT_ROOT
    storage_dir: Path | None = None
    default_output_dir_override: Path | None = None
    ffmpeg_path: Path | None = None
    ffprobe_path: Path | None = None

    max_upload_mb: int = Field(default=4096, ge=1, le=32768)
    job_timeout_sec: int = Field(default=10800, ge=60, le=86400)
    analyze_timeout_sec: int = Field(default=90, ge=10, le=600)
    max_playlist_items: int = Field(default=500, ge=1, le=2000)
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"

    @field_validator("host")
    @classmethod
    def validate_loopback_host(cls, value: str) -> str:
        normalized = value.strip().lower()
        if normalized not in _ALLOWED_LOOPBACK_HOSTS:
            allowed = ", ".join(sorted(_ALLOWED_LOOPBACK_HOSTS))
            raise ValueError(f"AAC_HOST must be a loopback address ({allowed})")
        return normalized

    @field_validator("project_root", mode="before")
    @classmethod
    def resolve_project_root(cls, value: Path | str) -> Path:
        return Path(value).resolve()

    @field_validator(
        "storage_dir",
        "default_output_dir_override",
        "ffmpeg_path",
        "ffprobe_path",
        mode="before",
    )
    @classmethod
    def parse_optional_path(cls, value: Path | str | None) -> Path | None:
        if value is None:
            return None
        if isinstance(value, str) and not value.strip():
            return None
        return Path(value).expanduser().resolve()

    @property
    def resolved_storage_dir(self) -> Path:
        if self.storage_dir is not None:
            return self.storage_dir
        return (self.project_root / "storage").resolve()

    @property
    def effective_default_output_dir(self) -> Path:
        if self.default_output_dir_override is not None:
            return self.default_output_dir_override.resolve()
        return default_output_dir()

    @property
    def frontend_build_dir(self) -> Path:
        return (self.project_root / "frontend" / "build" / "web").resolve()

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


_settings_override: Settings | None = None
_cached_settings: Settings | None = None


def set_settings_override(settings: Settings | None) -> None:
    """Override active settings instance (intended for tests)."""
    global _settings_override
    _settings_override = settings


def reset_settings_cache() -> None:
    """Clear cached default settings."""
    global _cached_settings
    _cached_settings = None


def get_settings() -> Settings:
    """Return the active Settings instance."""
    global _cached_settings
    if _settings_override is not None:
        return _settings_override
    if _cached_settings is None:
        _cached_settings = Settings()
    return _cached_settings
