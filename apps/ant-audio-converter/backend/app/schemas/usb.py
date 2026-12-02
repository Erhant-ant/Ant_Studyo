from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.settings import DuplicateBehavior


class UsbDriveOut(BaseModel):
    drive_letter: str
    label: str
    total_bytes: int
    used_bytes: int
    free_bytes: int
    filesystem: str
    accessible: bool
    is_fat32: bool


class UsbTransferRequest(BaseModel):
    drive_letter: str = Field(min_length=1, max_length=16)
    media_ids: list[str] = Field(min_length=1, max_length=500)
    folder_mode: Literal["root", "artist", "album", "custom"] = "root"
    custom_folder: str | None = Field(default=None, max_length=120)
    number_tracks: bool = False
    duplicate_behavior: DuplicateBehavior = "skip"
    confirm_overwrite: bool = False
    ascii_filenames: bool = False
    strip_cover: bool = False
    create_m3u: bool = False
    verify_checksum: bool = True


class UsbTransferFileResult(BaseModel):
    media_item_id: str
    source_name: str
    target_path: str | None = None
    status: Literal["copied", "skipped", "failed"]
    bytes_copied: int = 0
    checksum: str | None = None
    verified: bool = False
    error_code: str | None = None
    error_message: str | None = None


class UsbTransferResponse(BaseModel):
    transfer_id: str
    drive_letter: str
    total_files: int
    copied_count: int
    skipped_count: int
    failed_count: int
    total_bytes_copied: int
    m3u_path: str | None = None
    results: list[UsbTransferFileResult]


class UsbTransferHistoryOut(BaseModel):
    id: str
    transfer_id: str
    media_item_id: str | None = None
    drive_letter: str
    drive_label: str | None = None
    target_path: str
    file_size_bytes: int
    checksum: str | None = None
    verified: bool
    status: str
    error_message: str | None = None
    created_at: str
