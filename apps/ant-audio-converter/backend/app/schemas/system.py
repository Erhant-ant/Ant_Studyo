from __future__ import annotations

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str
    version: str


class SessionResponse(BaseModel):
    token: str
    header_name: str = "X-AAC-Token"


class ToolStatus(BaseModel):
    name: str
    found: bool
    version: str | None = None
    path: str | None = None


class SystemStatusResponse(BaseModel):
    app_name: str
    app_version: str
    python_version: str
    platform: str
    tools: dict[str, ToolStatus]
    cpu_percent: float
    memory_percent: float
    memory_available_mb: int
    output_dir: str
    output_disk_free_bytes: int
    output_disk_total_bytes: int
    db_size_bytes: int
    schema_version: int


class StatsResponse(BaseModel):
    completed_media_count: int
    total_archive_size_bytes: int
    output_disk_free_bytes: int
    active_jobs_count: int
    pending_jobs_count: int


class BackupInfo(BaseModel):
    name: str
    size_bytes: int
    created_at: str


class RestoreRequest(BaseModel):
    name: str = Field(min_length=1, max_length=128)


class RestoreResponse(BaseModel):
    restored_from: str
    safety_backup: str
    schema_version: int


class FsEntry(BaseModel):
    name: str
    path: str


class FsRoot(BaseModel):
    label: str
    path: str
    kind: str


class FsBrowseResponse(BaseModel):
    current_path: str
    parent_path: str | None
    directories: list[FsEntry]


class AllowedDirRequest(BaseModel):
    path: str = Field(min_length=1, max_length=512)


class CreateDirRequest(BaseModel):
    parent_path: str = Field(min_length=1, max_length=512)
    name: str = Field(min_length=1, max_length=120)
