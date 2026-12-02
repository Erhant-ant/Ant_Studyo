from __future__ import annotations

import json
import re
import sys
import threading
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import httpx

from app.core.config import Settings, get_settings
from app.core.errors import AppError, ExternalServiceError
from app.services.metadata import prepare_cover
from app.services.tools import resolve_deno_path, resolve_ffmpeg_path, run_process
from app.services.url_policy import ParsedUrl, validate_thumbnail_url

_MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024
_VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")


@dataclass(frozen=True)
class DownloadProgress:
    downloaded_bytes: int
    total_bytes: int | None
    speed_bps: float | None
    eta_sec: int | None
    status: str
    percent: float | None


@dataclass(frozen=True)
class AudioFormatInfo:
    format_id: str
    ext: str | None
    acodec: str | None
    abr_kbps: float | None
    asr_hz: int | None
    filesize_bytes: int | None


@dataclass(frozen=True)
class PlaylistItemSummary:
    index: int
    video_id: str
    title: str
    uploader: str | None
    duration_sec: float | None
    url: str


@dataclass(frozen=True)
class AnalyzeResult:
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
    audio_formats: list[AudioFormatInfo] = field(default_factory=list)
    entries: list[PlaylistItemSummary] = field(default_factory=list)


def _opt_int(val: Any) -> int | None:
    if val is None or val in ("NA", "N/A", "None", ""):
        return None
    try:
        return int(float(val))
    except (TypeError, ValueError):
        return None


def _opt_float(val: Any) -> float | None:
    if val is None or val in ("NA", "N/A", "None", ""):
        return None
    try:
        return float(val)
    except (TypeError, ValueError):
        return None


def parse_progress_line(line: str) -> DownloadProgress | None:
    """Parse structured AACPROG yt-dlp progress line safely (handles NA/unknown totals)."""
    if not line.startswith("AACPROG "):
        return None
    raw = line[len("AACPROG ") :].strip()
    parts = raw.split("|")
    if len(parts) < 6:
        return None

    dl = _opt_int(parts[0]) or 0
    total = _opt_int(parts[1]) or _opt_int(parts[2])
    speed = _opt_float(parts[3])
    eta = _opt_int(parts[4])
    status = parts[5].strip().lower() or "downloading"

    pct: float | None = None
    if total is not None and total > 0:
        pct = min(100.0, max(0.0, (dl / total) * 100.0))

    return DownloadProgress(
        downloaded_bytes=max(0, dl),
        total_bytes=total if (total and total > 0) else None,
        speed_bps=speed if (speed and speed >= 0) else None,
        eta_sec=eta if (eta is not None and eta >= 0) else None,
        status=status,
        percent=pct,
    )


def map_ytdlp_error(stderr: str) -> tuple[str, str]:
    """Map yt-dlp stderr messages to standardized application error codes."""
    text = (stderr or "").lower()

    if "members-only" in text or "join this channel" in text or "members only" in text:
        return (
            "MEMBERS_ONLY",
            "This video is restricted to channel members and cannot be downloaded.",
        )
    if (
        "sign in to confirm your age" in text
        or "age-restricted" in text
        or "inappropriate for some users" in text
    ):
        return (
            "AGE_RESTRICTED",
            "This video is age-restricted and requires platform authentication.",
        )
    if (
        "private video" in text
        or "sign in" in text
        or "login required" in text
        or "confirm you’re not a bot" in text
        or "confirm you're not a bot" in text
    ):
        return (
            "ACCESS_RESTRICTED",
            "Content access is restricted or requires sign-in.",
        )
    if "not available in your country" in text or "geo-restricted" in text:
        return (
            "GEO_RESTRICTED",
            "This video is not available in your region.",
        )
    if (
        "video unavailable" in text
        or "has been removed" in text
        or "this video isn't available" in text
        or "copyright" in text
        or "account associated with this video has been terminated" in text
    ):
        return (
            "UNAVAILABLE",
            "This video is unavailable or has been removed.",
        )
    if (
        "getaddrinfo" in text
        or "timed out" in text
        or "unable to download webpage" in text
        or "failed to resolve" in text
        or "name resolution" in text
        or "connection refused" in text
        or "connection reset" in text
        or "network is unreachable" in text
        or "ssl" in text
    ):
        return (
            "NETWORK_ERROR",
            "Network error while reaching the media source. Check your internet connection.",
        )
    return (
        "UNKNOWN_DOWNLOAD_ERROR",
        "Media source failed with an unexpected error.",
    )


def parse_analyze_json(payload: dict[str, Any], parsed: ParsedUrl) -> AnalyzeResult:
    """Transform raw yt-dlp JSON metadata into AnalyzeResult without inventing fields."""
    if payload.get("is_live") is True or payload.get("live_status") == "is_live":
        raise ExternalServiceError(
            code="LIVE_NOT_SUPPORTED",
            message="Live streams are not supported for conversion.",
            status_code=422,
        )

    if parsed.kind == "playlist" or payload.get("_type") == "playlist":
        entries: list[PlaylistItemSummary] = []
        raw_entries = payload.get("entries") or []
        for idx, entry in enumerate(raw_entries, start=1):
            if not isinstance(entry, dict):
                continue
            vid = str(entry.get("id") or "").strip()
            if not _VIDEO_ID_RE.match(vid):
                continue
            title = str(entry.get("title") or "").strip()
            if not title or title in ("[Private video]", "[Deleted video]"):
                continue
            entries.append(
                PlaylistItemSummary(
                    index=idx,
                    video_id=vid,
                    title=title,
                    uploader=entry.get("uploader") or entry.get("channel"),
                    duration_sec=_opt_float(entry.get("duration")),
                    url=f"https://www.youtube.com/watch?v={vid}",
                )
            )
        return AnalyzeResult(
            kind="playlist",
            canonical_url=parsed.canonical_url,
            playlist_id=parsed.playlist_id or payload.get("id"),
            title=payload.get("title"),
            channel=payload.get("uploader") or payload.get("channel"),
            entries=entries,
        )

    raw_formats = payload.get("formats") or []
    audio_formats: list[AudioFormatInfo] = []
    for fmt in raw_formats:
        if not isinstance(fmt, dict):
            continue
        acodec = fmt.get("acodec")
        if not acodec or acodec == "none":
            continue
        vcodec = fmt.get("vcodec")
        # Prefer audio-only or clearly labeled audio properties
        filesize = _opt_int(fmt.get("filesize")) or _opt_int(fmt.get("filesize_approx"))
        audio_formats.append(
            AudioFormatInfo(
                format_id=str(fmt.get("format_id") or ""),
                ext=fmt.get("ext"),
                acodec=str(acodec),
                abr_kbps=_opt_float(fmt.get("abr")),
                asr_hz=_opt_int(fmt.get("asr")),
                filesize_bytes=filesize if vcodec in (None, "none") else None,
            )
        )

    release_year = _opt_int(payload.get("release_year"))
    if release_year is None and isinstance(payload.get("upload_date"), str):
        ud = payload["upload_date"]
        if len(ud) >= 4 and ud[:4].isdigit():
            y = int(ud[:4])
            if 1900 <= y <= 2100:
                release_year = y

    return AnalyzeResult(
        kind=parsed.kind,
        canonical_url=parsed.canonical_url,
        video_id=parsed.video_id or payload.get("id"),
        playlist_id=parsed.playlist_id,
        title=payload.get("title"),
        channel=payload.get("channel") or payload.get("uploader"),
        artist=payload.get("artist"),
        track=payload.get("track"),
        album=payload.get("album"),
        release_year=release_year,
        duration_sec=_opt_float(payload.get("duration")),
        thumbnail_url=payload.get("thumbnail"),
        audio_formats=audio_formats,
    )


def _base_ytdlp_args() -> list[str]:
    args = [sys.executable, "-m", "yt_dlp", "--ignore-config", "--no-warnings"]
    deno_path = resolve_deno_path()
    if deno_path is not None:
        args.extend(["--js-runtimes", f"deno:{deno_path}"])
    return args


def analyze_url(parsed: ParsedUrl, settings: Settings | None = None) -> AnalyzeResult:
    """Analyze a validated canonical YouTube URL via isolated yt-dlp process."""
    cfg = settings or get_settings()
    args = _base_ytdlp_args()
    args.extend(["--skip-download", "--dump-single-json", "--socket-timeout", "20"])
    if parsed.kind == "playlist":
        args.extend(["--flat-playlist", "--playlist-end", str(cfg.max_playlist_items)])
    else:
        args.append("--no-playlist")
    args.extend(["--", parsed.canonical_url])

    res = run_process(args, timeout=float(cfg.analyze_timeout_sec))
    if res.timed_out:
        raise ExternalServiceError(
            code="NETWORK_ERROR",
            message="Media analysis timed out.",
            status_code=504,
        )
    if res.returncode != 0 or not res.stdout.strip():
        code, msg = map_ytdlp_error(res.stderr)
        raise ExternalServiceError(
            code=code,
            message=msg,
            status_code=422 if code != "NETWORK_ERROR" else 502,
            details={"stderr": res.stderr[-400:] if res.stderr else ""},
        )

    try:
        payload = json.loads(res.stdout)
    except json.JSONDecodeError as exc:
        raise ExternalServiceError(
            code="ANALYZE_INVALID_JSON",
            message="Failed to parse media metadata response.",
        ) from exc

    return parse_analyze_json(payload, parsed)


def download_audio(
    parsed: ParsedUrl,
    job_dir: Path,
    *,
    on_progress: Callable[[DownloadProgress], None] | None = None,
    cancel_event: threading.Event | None = None,
    timeout_sec: float = 3600.0,
    settings: Settings | None = None,
) -> Path:
    """Download best audio stream for a validated canonical URL into job_dir."""
    cfg = settings or get_settings()
    if parsed.kind == "playlist":
        raise ExternalServiceError(
            code="PLAYLIST_REQUIRES_BATCH",
            message="Playlists must be expanded into individual video jobs.",
            status_code=422,
        )

    args = _base_ytdlp_args()
    args.extend(
        [
            "-f",
            "bestaudio/best",
            "-o",
            str(job_dir / "source.%(ext)s"),
            "--no-playlist",
            "--continue",
            "--newline",
            "--no-mtime",
            "--retries",
            "3",
            "--fragment-retries",
            "3",
            "--socket-timeout",
            "30",
            "--max-filesize",
            "4G",
        ]
    )
    ffmpeg_bin = resolve_ffmpeg_path(cfg)
    if ffmpeg_bin is not None:
        args.extend(["--ffmpeg-location", str(ffmpeg_bin.parent)])

    args.extend(
        [
            "--progress-template",
            "download:AACPROG %(progress.downloaded_bytes)s|%(progress.total_bytes)s|"
            "%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s|"
            "%(progress.status)s",
            "--",
            parsed.canonical_url,
        ]
    )

    def _on_line(line: str) -> None:
        if on_progress is None:
            return
        prog = parse_progress_line(line)
        if prog is not None:
            on_progress(prog)

    res = run_process(
        args,
        timeout=timeout_sec,
        cancel_event=cancel_event,
        on_stdout_line=_on_line,
        capture_stdout=False,
    )
    if res.cancelled:
        raise AppError(code="JOB_CANCELLED", message="Download was cancelled.", status_code=499)
    if res.timed_out:
        raise ExternalServiceError(
            code="DOWNLOAD_TIMEOUT",
            message="Download exceeded maximum allowed duration.",
            status_code=504,
        )
    if res.returncode != 0:
        code, msg = map_ytdlp_error(res.stderr)
        raise ExternalServiceError(
            code=code,
            message=msg,
            status_code=422 if code != "NETWORK_ERROR" else 502,
            details={"stderr": res.stderr[-400:] if res.stderr else ""},
        )

    candidates = [
        p
        for p in job_dir.glob("source.*")
        if p.is_file() and not p.name.endswith((".part", ".ytdl"))
    ]
    if not candidates:
        raise ExternalServiceError(
            code="DOWNLOAD_MISSING_OUTPUT",
            message="Downloader finished without producing an audio file.",
        )
    return max(candidates, key=lambda p: p.stat().st_size)


def fetch_thumbnail(
    raw_url: str,
    video_id: str,
    thumbnails_dir: Path,
    *,
    work_dir: Path | None = None,
    settings: Settings | None = None,
) -> Path | None:
    """Safely download and cache a thumbnail from allowlisted ytimg/ggpht hosts as JPEG."""
    if not _VIDEO_ID_RE.match(video_id):
        return None
    cached = thumbnails_dir / f"{video_id}.jpg"
    if cached.is_file() and cached.stat().st_size > 0:
        return cached

    try:
        safe_url = validate_thumbnail_url(raw_url)
    except AppError:
        return None

    thumbnails_dir.mkdir(parents=True, exist_ok=True)
    tmp_dir = work_dir or thumbnails_dir
    tmp_raw = tmp_dir / f".thumb_{uuid.uuid4().hex}"

    try:
        with httpx.Client(follow_redirects=False, timeout=15.0) as client:
            with client.stream("GET", safe_url) as resp:
                if resp.status_code != 200:
                    return None
                ctype = (resp.headers.get("content-type") or "").lower()
                if not ctype.startswith("image/"):
                    return None
                total = 0
                with tmp_raw.open("wb") as fh:
                    for chunk in resp.iter_bytes(65536):
                        total += len(chunk)
                        if total > _MAX_THUMBNAIL_BYTES:
                            return None
                        fh.write(chunk)

        jpeg_bytes = prepare_cover(
            tmp_raw,
            tmp_dir,
            max_px=1000,
            square_crop=False,
            settings=settings,
        )
        cached.write_bytes(jpeg_bytes)
        return cached
    except Exception:
        return None
    finally:
        tmp_raw.unlink(missing_ok=True)
