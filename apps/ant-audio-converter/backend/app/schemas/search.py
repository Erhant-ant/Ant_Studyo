from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

SearchContentType = Literal["all", "video", "playlist"]
SearchSortBy = Literal["relevance", "upload_date", "view_count", "rating"]
SearchUploadDate = Literal["any", "hour", "today", "week", "month", "year"]
SearchDuration = Literal["any", "short", "medium", "long"]


class SuggestItem(BaseModel):
    text: str
    source: Literal["history", "library", "youtube"]


class SearchSuggestResponse(BaseModel):
    query: str
    online_used: bool = False
    suggestions: list[SuggestItem] = Field(default_factory=list)


class YouTubeSearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=200)
    limit: int = Field(default=18, ge=1, le=50)
    content_type: SearchContentType = "video"
    sort_by: SearchSortBy = "relevance"
    upload_date: SearchUploadDate = "any"
    duration: SearchDuration = "any"
    hd_only: bool = False
    subtitles_only: bool = False
    creative_commons_only: bool = False
    live_exclude: bool = True
    save_history: bool = True


class YouTubeSearchResultItem(BaseModel):
    kind: Literal["video", "playlist"] = "video"
    id: str
    title: str
    channel: str | None = None
    duration_sec: float | None = None
    view_count: int | None = None
    upload_date: str | None = None
    canonical_url: str
    thumbnail_url: str | None = None
    thumbnail_proxy_url: str | None = None
    already_downloaded: bool = False
    downloaded_formats: list[str] = Field(default_factory=list)


class YouTubeSearchResponse(BaseModel):
    query: str
    applied_filters: dict[str, object] = Field(default_factory=dict)
    total: int
    results: list[YouTubeSearchResultItem] = Field(default_factory=list)


class SearchHistoryOut(BaseModel):
    id: str
    query: str
    filters: dict[str, object] = Field(default_factory=dict)
    result_count: int
    created_at: str
