from __future__ import annotations

from pydantic import BaseModel, Field


class MediaItemOut(BaseModel):
    id: str
    job_id: str | None = None
    video_id: str | None = None
    source_type: str
    source_url: str | None = None
    file_path: str
    file_name: str
    format: str
    codec: str
    bitrate_kbps: int | None = None
    sample_rate: int | None = None
    channels: int | None = None
    duration_sec: float | None = None
    size_bytes: int
    title: str
    artist: str | None = None
    album: str | None = None
    album_artist: str | None = None
    track_number: int | None = None
    year: int | None = None
    genre: str | None = None
    has_cover: bool
    is_favorite: bool
    sha256: str | None = None
    file_missing: bool
    is_duplicate: bool = False
    stream_url: str
    download_url: str
    cover_url: str | None = None
    created_at: str
    updated_at: str


class LibraryFacetsOut(BaseModel):
    artists: list[str]
    albums: list[str]
    formats: list[str]


class MediaMetadataPatch(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=300)
    artist: str | None = Field(default=None, max_length=300)
    album: str | None = Field(default=None, max_length=300)
    album_artist: str | None = Field(default=None, max_length=300)
    track_number: int | None = Field(default=None, ge=1, le=9999)
    year: int | None = Field(default=None, ge=1900, le=2100)
    genre: str | None = Field(default=None, max_length=120)
    is_favorite: bool | None = None
    remove_cover: bool = False
    cover_base64: str | None = Field(default=None, max_length=7_000_000)


class BatchMetadataPatch(BaseModel):
    media_ids: list[str] = Field(min_length=1, max_length=200)
    artist: str | None = Field(default=None, max_length=300)
    album: str | None = Field(default=None, max_length=300)
    album_artist: str | None = Field(default=None, max_length=300)
    year: int | None = Field(default=None, ge=1900, le=2100)
    genre: str | None = Field(default=None, max_length=120)


class MediaRenameRequest(BaseModel):
    new_name: str = Field(min_length=1, max_length=200)


class DeleteMediaResponse(BaseModel):
    deleted_id: str
    mode: str
