from __future__ import annotations

from pydantic import BaseModel


class DownloadHistoryOut(BaseModel):
    id: str
    job_id: str | None = None
    media_item_id: str | None = None
    video_id: str | None = None
    source_type: str
    source_url: str | None = None
    title: str | None = None
    status: str
    format: str
    bitrate_kbps: int | None = None
    output_path: str | None = None
    error_code: str | None = None
    error_message: str | None = None
    created_at: str
