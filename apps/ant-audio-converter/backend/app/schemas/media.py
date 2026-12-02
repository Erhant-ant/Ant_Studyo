from __future__ import annotations

from pydantic import BaseModel, Field

from app.schemas.jobs import ConversionOptions


class AudioFormatOption(BaseModel):
    format_id: str
    ext: str | None = None
    acodec: str | None = None
    abr_kbps: float | None = None
    asr_hz: int | None = None
    filesize_bytes: int | None = None


class VideoFormatOption(BaseModel):
    format_id: str
    ext: str | None = None
    vcodec: str | None = None
    height: int | None = None
    width: int | None = None
    fps: float | None = None
    tbr_kbps: float | None = None
    filesize_bytes: int | None = None
    quality_label: str | None = None


class ChapterInfo(BaseModel):
    title: str
    start_time: float
    end_time: float


class SubtitleTrackInfo(BaseModel):
    lang: str
    name: str | None = None
    is_auto: bool = False


class PlaylistEntryInfo(BaseModel):
    index: int
    video_id: str
    title: str
    uploader: str | None = None
    duration_sec: float | None = None
    url: str
    already_converted: bool = False


class AnalyzeRequest(BaseModel):
    url: str = Field(min_length=1, max_length=2048)


class AnalyzeResponse(BaseModel):
    kind: str
    canonical_url: str
    video_id: str | None = None
    playlist_id: str | None = None
    title: str | None = None
    channel: str | None = None
    artist: str | None = None
    track: str | None = None
    album: str | None = None
    release_year: int | None = None
    duration_sec: float | None = None
    thumbnail_url: str | None = None
    cached_thumbnail_url: str | None = None
    audio_formats: list[AudioFormatOption] = Field(default_factory=list)
    video_formats: list[VideoFormatOption] = Field(default_factory=list)
    chapters: list[ChapterInfo] = Field(default_factory=list)
    subtitle_languages: list[SubtitleTrackInfo] = Field(default_factory=list)
    entries: list[PlaylistEntryInfo] = Field(default_factory=list)
    already_converted: bool = False
    downloaded_formats: list[str] = Field(default_factory=list)
    estimated_size_bytes: int | None = None
    estimated_size_is_approx: bool = False
    warnings: list[dict[str, str]] = Field(default_factory=list)


class BatchAnalyzeRequest(BaseModel):
    urls: list[str] = Field(min_length=1, max_length=200)


class BatchAnalyzeItem(BaseModel):
    raw_url: str
    ok: bool
    error_code: str | None = None
    error_message: str | None = None
    duplicate_in_batch: bool = False
    result: AnalyzeResponse | None = None


class BatchAnalyzeResponse(BaseModel):
    items: list[BatchAnalyzeItem]


class ProbeSummary(BaseModel):
    format_name: str
    duration_sec: float | None = None
    size_bytes: int
    has_video: bool
    codec: str | None = None
    bitrate_kbps: int | None = None
    sample_rate: int | None = None
    channels: int | None = None


class UploadResponse(BaseModel):
    upload_id: str
    filename: str
    size_bytes: int
    probe: ProbeSummary


class LocalProbeRequest(BaseModel):
    path: str = Field(min_length=1, max_length=1024)


class LocalProbeResponse(BaseModel):
    path: str
    filename: str
    probe: ProbeSummary


class EstimateRequest(BaseModel):
    duration_sec: float = Field(gt=0.0, le=86400.0)
    source_bitrate_kbps: int | None = Field(default=None, gt=0)
    options: ConversionOptions = Field(default_factory=ConversionOptions)


class EstimateResponse(BaseModel):
    estimated_bytes: int
    is_approximate: bool
    warnings: list[dict[str, str]] = Field(default_factory=list)
