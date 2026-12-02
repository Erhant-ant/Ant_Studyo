from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from app.schemas.settings import (
    DuplicateBehavior,
    FilenameTemplate,
    OutputFormat,
    VideoCodecPreference,
    VideoQuality,
)

VIDEO_OUTPUT_FORMATS = frozenset({"mp4", "mkv", "webm"})
_SUBTITLE_LANG_RE = re.compile(r"^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})?$")
ALLOWED_SAMPLE_RATES = (22050, 32000, 44100, 48000, 96000)
ALLOWED_BITRATES_BY_FORMAT: dict[str, tuple[int, ...]] = {
    "mp3": (64, 96, 128, 192, 256, 320),
    "m4a": (96, 128, 160, 192, 256, 320),
    "aac": (96, 128, 160, 192, 256, 320),
    "ogg": (96, 128, 160, 192, 256, 320),
    "opus": (64, 96, 128, 160, 192, 256),
    "mp4": (96, 128, 160, 192, 256, 320),
    "mkv": (96, 128, 160, 192, 256, 320),
    "webm": (96, 128, 160, 192, 256, 320),
}
CAR_MODE_BITRATES = (128, 192, 256, 320)
ALLOWED_VBR_QUALITIES = (0, 2, 4)


class ConversionOptions(BaseModel):
    format: OutputFormat = "mp3"
    bitrate_mode: Literal["cbr", "vbr", "lossless"] = "cbr"
    bitrate_kbps: int | None = 192
    vbr_quality: int | None = None
    sample_rate: Literal[22050, 32000, 44100, 48000, 96000] | None = None
    channels: Literal[1, 2] | None = None
    normalize: bool = False
    trim_start: float | None = Field(default=None, ge=0.0)
    trim_end: float | None = Field(default=None, gt=0.0)
    remove_silence: bool = False
    car_mode: bool = False
    id3v1: bool = False
    embed_cover: bool = True
    strip_cover: bool = False
    ascii_filenames: bool = False
    # Video & advanced download options
    video_quality: VideoQuality | None = None
    video_codec: VideoCodecPreference = "auto"
    include_audio: bool = True
    download_subtitles: bool = False
    subtitle_langs: list[str] = Field(default_factory=lambda: ["tr", "en"])
    embed_subtitles: bool = True
    save_thumbnail: bool = False

    @model_validator(mode="after")
    def validate_format_rules(self) -> ConversionOptions:
        if self.trim_start is not None and self.trim_end is not None:
            if self.trim_end <= self.trim_start:
                raise ValueError("trim_end must be greater than trim_start.")

        cleaned_langs: list[str] = []
        for raw_lang in self.subtitle_langs[:5]:
            code = raw_lang.strip()
            if code and _SUBTITLE_LANG_RE.match(code) and code not in cleaned_langs:
                cleaned_langs.append(code)
        self.subtitle_langs = cleaned_langs or ["tr", "en"]

        if self.car_mode:
            if self.format != "mp3":
                raise ValueError("Car Audio Compatibility mode requires format='mp3'.")
            if self.bitrate_mode != "cbr":
                raise ValueError("Car Audio Compatibility mode requires bitrate_mode='cbr'.")
            if self.bitrate_kbps is None:
                self.bitrate_kbps = 192
            if self.bitrate_kbps not in CAR_MODE_BITRATES:
                raise ValueError(
                    f"Car Audio mode supports bitrates {CAR_MODE_BITRATES}, "
                    f"got {self.bitrate_kbps}."
                )
            self.sample_rate = 44100
            self.channels = 2

        if self.format in VIDEO_OUTPUT_FORMATS:
            if self.video_quality is None:
                self.video_quality = "1080p"
            if self.bitrate_mode == "lossless":
                self.bitrate_mode = "cbr"
            allowed = ALLOWED_BITRATES_BY_FORMAT[self.format]
            if self.bitrate_kbps is None:
                self.bitrate_kbps = 192
            if self.bitrate_kbps not in allowed:
                raise ValueError(
                    f"Audio bitrate {self.bitrate_kbps} kbps is not valid for '{self.format}'."
                )
            self.vbr_quality = None
        elif self.format in ("wav", "flac"):
            if self.bitrate_mode != "lossless":
                raise ValueError(f"Format '{self.format}' requires bitrate_mode='lossless'.")
            self.bitrate_kbps = None
            self.vbr_quality = None
        else:
            if self.bitrate_mode == "lossless":
                raise ValueError(
                    f"Lossless mode is only supported for 'wav' and 'flac', not '{self.format}'."
                )

            if self.bitrate_mode == "vbr":
                if self.format == "mp3":
                    q = 2 if self.vbr_quality is None else self.vbr_quality
                    if q not in ALLOWED_VBR_QUALITIES:
                        raise ValueError(f"MP3 VBR quality must be one of {ALLOWED_VBR_QUALITIES}.")
                    self.vbr_quality = q
                    self.bitrate_kbps = None
                elif self.format == "opus":
                    allowed = ALLOWED_BITRATES_BY_FORMAT["opus"]
                    br = 160 if self.bitrate_kbps is None else self.bitrate_kbps
                    if br not in allowed:
                        raise ValueError(f"Opus bitrate must be one of {allowed}.")
                    self.bitrate_kbps = br
                else:
                    raise ValueError(f"VBR mode is not supported for format '{self.format}'.")
            else:
                # CBR mode
                allowed = ALLOWED_BITRATES_BY_FORMAT[self.format]
                if self.bitrate_kbps is None:
                    self.bitrate_kbps = 192 if 192 in allowed else 160
                if self.bitrate_kbps not in allowed:
                    raise ValueError(
                        f"Bitrate {self.bitrate_kbps} kbps is not valid for '{self.format}'. "
                        f"Allowed: {allowed}."
                    )
                self.vbr_quality = None

        if self.format == "mp3" and self.sample_rate is not None and self.sample_rate > 48000:
            raise ValueError("MP3 sample_rate cannot exceed 48000 Hz.")

        if self.format == "opus" and self.sample_rate is not None and self.sample_rate != 48000:
            raise ValueError("Opus requires a sample_rate of 48000 Hz.")

        if self.strip_cover:
            self.embed_cover = False

        return self


class MetadataOverride(BaseModel):
    title: str | None = Field(default=None, max_length=300)
    artist: str | None = Field(default=None, max_length=300)
    album: str | None = Field(default=None, max_length=300)
    album_artist: str | None = Field(default=None, max_length=300)
    track_number: int | None = Field(default=None, ge=1, le=9999)
    year: int | None = Field(default=None, ge=1900, le=2100)
    genre: str | None = Field(default=None, max_length=120)


class JobSourceInput(BaseModel):
    type: Literal["url", "upload", "local_path"]
    url: str | None = Field(default=None, max_length=2048)
    upload_id: str | None = Field(default=None, max_length=128)
    path: str | None = Field(default=None, max_length=1024)

    @model_validator(mode="after")
    def check_source_fields(self) -> JobSourceInput:
        if self.type == "url" and not (self.url and self.url.strip()):
            raise ValueError("url is required when source.type='url'.")
        if self.type == "upload" and not (self.upload_id and self.upload_id.strip()):
            raise ValueError("upload_id is required when source.type='upload'.")
        if self.type == "local_path" and not (self.path and self.path.strip()):
            raise ValueError("path is required when source.type='local_path'.")
        return self


class JobCreateRequest(BaseModel):
    source: JobSourceInput
    options: ConversionOptions = Field(default_factory=ConversionOptions)
    metadata: MetadataOverride = Field(default_factory=MetadataOverride)
    output_dir: str | None = Field(default=None, max_length=1024)
    filename_template: FilenameTemplate | None = None
    duplicate_behavior: DuplicateBehavior | None = None


class JobOut(BaseModel):
    id: str
    batch_id: str | None = None
    source_type: str
    source_url: str | None = None
    video_id: str | None = None
    title: str | None = None
    status: str
    stage: str
    position: int
    progress: float
    downloaded_bytes: int
    total_bytes: int | None = None
    speed_bps: float | None = None
    eta_sec: int | None = None
    warnings: list[dict[str, str]] = Field(default_factory=list)
    error_code: str | None = None
    error_message: str | None = None
    attempts: int
    media_item_id: str | None = None
    output_dir: str
    filename_template: str
    duplicate_behavior: str
    created_at: str
    started_at: str | None = None
    finished_at: str | None = None
    updated_at: str


class BatchJobItemInput(BaseModel):
    source: JobSourceInput
    metadata: MetadataOverride = Field(default_factory=MetadataOverride)


class BatchJobCreateRequest(BaseModel):
    items: list[BatchJobItemInput] = Field(min_length=1, max_length=500)
    options: ConversionOptions = Field(default_factory=ConversionOptions)
    output_dir: str | None = Field(default=None, max_length=1024)
    filename_template: FilenameTemplate | None = None
    duplicate_behavior: DuplicateBehavior | None = None
    skip_already_converted: bool = True


class BatchSkippedItem(BaseModel):
    source: str
    video_id: str | None = None
    reason: str


class BatchFailedItem(BaseModel):
    source: str
    error_code: str
    error_message: str


class BatchJobResponse(BaseModel):
    batch_id: str
    queued_jobs: list[JobOut]
    skipped_items: list[BatchSkippedItem]
    failed_items: list[BatchFailedItem]


class JobReorderRequest(BaseModel):
    job_ids: list[str] = Field(min_length=1, max_length=500)


class ZipExportRequest(BaseModel):
    media_ids: list[str] = Field(min_length=1, max_length=200)
