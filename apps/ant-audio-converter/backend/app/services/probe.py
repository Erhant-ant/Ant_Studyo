from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from app.core.config import Settings
from app.core.errors import MediaCorruptError
from app.services.tools import require_ffprobe, run_process


@dataclass(frozen=True)
class VideoStreamInfo:
    index: int
    codec_name: str
    width: int | None
    height: int | None
    bit_rate_bps: int | None
    fps: float | None = None


@dataclass(frozen=True)
class AudioStreamInfo:
    index: int
    codec_name: str
    bit_rate_bps: int | None
    sample_rate: int | None
    channels: int | None
    channel_layout: str | None


@dataclass(frozen=True)
class ProbeResult:
    file_path: str
    format_name: str
    duration_sec: float | None
    size_bytes: int
    bit_rate_bps: int | None
    has_video: bool
    audio_streams: list[AudioStreamInfo] = field(default_factory=list)
    video_streams: list[VideoStreamInfo] = field(default_factory=list)
    tags: dict[str, str] = field(default_factory=dict)

    @property
    def primary_audio(self) -> AudioStreamInfo | None:
        return self.audio_streams[0] if self.audio_streams else None

    @property
    def primary_video(self) -> VideoStreamInfo | None:
        return self.video_streams[0] if self.video_streams else None

    @property
    def audio_bitrate_kbps(self) -> int | None:
        audio = self.primary_audio
        if audio and audio.bit_rate_bps:
            return max(1, round(audio.bit_rate_bps / 1000))
        if self.bit_rate_bps and not self.has_video:
            return max(1, round(self.bit_rate_bps / 1000))
        return None


def _parse_int(val: Any) -> int | None:
    if val is None or val == "N/A" or val == "":
        return None
    try:
        parsed = int(float(val))
        return parsed if parsed > 0 else None
    except (TypeError, ValueError):
        return None


def _parse_float(val: Any) -> float | None:
    if val is None or val == "N/A" or val == "":
        return None
    try:
        parsed = float(val)
        return parsed if parsed >= 0 else None
    except (TypeError, ValueError):
        return None


def probe_media(
    file_path: Path,
    *,
    settings: Settings | None = None,
    require_audio: bool = True,
) -> ProbeResult:
    """Inspect a media file using ffprobe and return structured audio/format metadata."""
    ffprobe = require_ffprobe(settings)
    resolved = file_path.resolve()
    if not resolved.is_file():
        raise MediaCorruptError(
            code="MEDIA_NOT_FOUND",
            message=f"Media file does not exist: {resolved.name}",
        )

    args = [
        str(ffprobe),
        "-v",
        "error",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        str(resolved),
    ]
    res = run_process(args, timeout=30.0)
    if res.returncode != 0 or not res.stdout.strip():
        raise MediaCorruptError(
            code="MEDIA_CORRUPT",
            message="FFprobe could not parse the media file.",
            details={"stderr": res.stderr[-400:] if res.stderr else ""},
        )

    try:
        payload = json.loads(res.stdout)
    except json.JSONDecodeError as exc:
        raise MediaCorruptError(
            code="MEDIA_CORRUPT",
            message="FFprobe returned invalid JSON output.",
        ) from exc

    fmt = payload.get("format") or {}
    streams = payload.get("streams") or []

    has_video = False
    audio_streams: list[AudioStreamInfo] = []
    video_streams: list[VideoStreamInfo] = []
    for st in streams:
        codec_type = str(st.get("codec_type", "")).lower()
        if codec_type == "video":
            # Attached cover art is marked disposition.attached_pic=1; don't confuse with real video
            disp = st.get("disposition") or {}
            if not disp.get("attached_pic"):
                has_video = True
                fps_val: float | None = None
                r_rate = str(st.get("r_frame_rate") or "")
                if "/" in r_rate:
                    num, _, den = r_rate.partition("/")
                    try:
                        n, d = float(num), float(den)
                        if d > 0 and n > 0:
                            fps_val = round(n / d, 2)
                    except ValueError:
                        pass
                video_streams.append(
                    VideoStreamInfo(
                        index=int(st.get("index", 0)),
                        codec_name=str(st.get("codec_name") or "unknown").lower(),
                        width=_parse_int(st.get("width")),
                        height=_parse_int(st.get("height")),
                        bit_rate_bps=_parse_int(st.get("bit_rate")),
                        fps=fps_val,
                    )
                )
        elif codec_type == "audio":
            audio_streams.append(
                AudioStreamInfo(
                    index=int(st.get("index", 0)),
                    codec_name=str(st.get("codec_name") or "unknown").lower(),
                    bit_rate_bps=_parse_int(st.get("bit_rate")),
                    sample_rate=_parse_int(st.get("sample_rate")),
                    channels=_parse_int(st.get("channels")),
                    channel_layout=st.get("channel_layout"),
                )
            )

    if require_audio and not audio_streams:
        raise MediaCorruptError(
            code="NO_AUDIO_STREAM",
            message="Media file does not contain any audio stream.",
        )

    raw_tags = fmt.get("tags") or {}
    normalized_tags = {str(k).lower(): str(v) for k, v in raw_tags.items() if v is not None}

    size_bytes = _parse_int(fmt.get("size"))
    if size_bytes is None:
        size_bytes = resolved.stat().st_size

    return ProbeResult(
        file_path=str(resolved),
        format_name=str(fmt.get("format_name") or "unknown"),
        duration_sec=_parse_float(fmt.get("duration")),
        size_bytes=size_bytes,
        bit_rate_bps=_parse_int(fmt.get("bit_rate")),
        has_video=has_video,
        audio_streams=audio_streams,
        video_streams=video_streams,
        tags=normalized_tags,
    )
