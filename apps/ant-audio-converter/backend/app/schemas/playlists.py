from __future__ import annotations

from pydantic import BaseModel, Field

from app.schemas.library import MediaItemOut


class PlaylistCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    source_url: str | None = Field(default=None, max_length=2048)


class PlaylistUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=500)


class PlaylistOut(BaseModel):
    id: str
    name: str
    description: str | None = None
    source_url: str | None = None
    is_system: bool
    item_count: int
    created_at: str
    updated_at: str


class PlaylistDetailOut(PlaylistOut):
    items: list[MediaItemOut]


class PlaylistItemsRequest(BaseModel):
    media_ids: list[str] = Field(min_length=1, max_length=500)
