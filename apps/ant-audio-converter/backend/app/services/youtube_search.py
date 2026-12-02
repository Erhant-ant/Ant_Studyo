from __future__ import annotations

import base64
import json
import re
import sys
import threading
import time
from dataclasses import dataclass
from typing import Any
from urllib.parse import quote, quote_plus

import httpx

from app.core.config import Settings, get_settings
from app.core.errors import ExternalServiceError, ValidationAppError
from app.schemas.search import YouTubeSearchRequest
from app.services.downloader import map_ytdlp_error
from app.services.tools import resolve_deno_path, run_process
from app.services.url_policy import build_suggest_url

_VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
_PLAYLIST_ID_RE = re.compile(r"^[A-Za-z0-9_-]{10,64}$")
_THUMB_VID_RE = re.compile(r"/vi(?:_webp)?/([A-Za-z0-9_-]{11})/")
_CONTROL_RE = re.compile(r"[\x00-\x1f\x7f]+")

_SUGGEST_CACHE_TTL_SEC = 60.0
_SUGGEST_CACHE_MAX_ENTRIES = 256
_SUGGEST_CACHE: dict[tuple[str, str], tuple[float, list[str]]] = {}
_SUGGEST_CACHE_LOCK = threading.Lock()


@dataclass(frozen=True)
class RawSearchEntry:
    kind: str  # "video" | "playlist"
    id: str
    title: str
    channel: str | None
    duration_sec: float | None
    view_count: int | None
    upload_date: str | None
    canonical_url: str
    thumbnail_url: str | None
    proxy_video_id: str | None


def _encode_varint(field_no: int, val: int) -> bytes:
    return bytes([(field_no << 3) | 0, val])


def _encode_submsg(field_no: int, payload: bytes) -> bytes:
    return bytes([(field_no << 3) | 2, len(payload)]) + payload


def encode_youtube_sp(req: YouTubeSearchRequest) -> str:
    """Build YouTube protobuf `sp` search filter string for advanced filtering."""
    parts = bytearray()
    sort_map = {"rating": 1, "upload_date": 2, "view_count": 3}
    if req.sort_by in sort_map:
        parts.extend(_encode_varint(1, sort_map[req.sort_by]))

    f2 = bytearray()
    upload_map = {"hour": 1, "today": 2, "week": 3, "month": 4, "year": 5}
    if req.upload_date in upload_map:
        f2.extend(_encode_varint(1, upload_map[req.upload_date]))

    type_map = {"video": 1, "playlist": 3}
    if req.content_type in type_map:
        f2.extend(_encode_varint(2, type_map[req.content_type]))

    dur_map = {"short": 1, "long": 2, "medium": 3}
    if req.duration in dur_map and req.content_type != "playlist":
        f2.extend(_encode_varint(3, dur_map[req.duration]))

    if req.hd_only:
        f2.extend(_encode_varint(4, 1))
    if req.subtitles_only:
        f2.extend(_encode_varint(5, 1))
    if req.creative_commons_only:
        f2.extend(_encode_varint(6, 1))

    if f2:
        parts.extend(_encode_submsg(2, bytes(f2)))
    if not parts:
        return ""
    return base64.b64encode(bytes(parts)).decode("ascii")


def build_search_target(req: YouTubeSearchRequest) -> str:
    """Build yt-dlp search target (either ytsearchN: or filtered YouTube results URL)."""
    clean_query = _CONTROL_RE.sub(" ", req.query).strip()
    clean_query = " ".join(clean_query.split())
    if not clean_query:
        raise ValidationAppError(code="QUERY_INVALID", message="Search query cannot be empty.")

    has_advanced_filters = (
        req.content_type != "video"
        or req.sort_by != "relevance"
        or req.upload_date != "any"
        or req.duration != "any"
        or req.hd_only
        or req.subtitles_only
        or req.creative_commons_only
    )
    if not has_advanced_filters:
        return f"ytsearch{req.limit}:{clean_query}"

    sp = encode_youtube_sp(req)
    base = f"https://www.youtube.com/results?search_query={quote_plus(clean_query)}"
    return f"{base}&sp={quote(sp)}" if sp else base


def _pick_best_thumb(entry: dict[str, Any], vid: str | None) -> str | None:
    thumbs = entry.get("thumbnails")
    if isinstance(thumbs, list) and thumbs:
        for item in reversed(thumbs):
            if isinstance(item, dict) and isinstance(item.get("url"), str):
                url = item["url"].strip()
                if url.startswith(("https://", "http://")):
                    return url
    raw_thumb = entry.get("thumbnail")
    if isinstance(raw_thumb, str) and raw_thumb.startswith(("https://", "http://")):
        return raw_thumb
    if vid and _VIDEO_ID_RE.match(vid):
        return f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg"
    return None


def _extract_proxy_vid(entry: dict[str, Any], thumb_url: str | None, vid: str | None) -> str | None:
    if vid and _VIDEO_ID_RE.match(vid):
        return vid
    if thumb_url:
        m = _THUMB_VID_RE.search(thumb_url)
        if m:
            return m.group(1)
    for t in entry.get("thumbnails") or []:
        if isinstance(t, dict) and isinstance(t.get("url"), str):
            m = _THUMB_VID_RE.search(t["url"])
            if m:
                return m.group(1)
    return None


def parse_search_json(
    payload: dict[str, Any],
    *,
    live_exclude: bool = True,
    limit: int = 18,
    content_type: str = "video",
) -> list[RawSearchEntry]:
    """Parse yt-dlp flat-playlist search output into structured search results."""
    raw_entries = payload.get("entries") or []
    results: list[RawSearchEntry] = []
    seen_ids: set[str] = set()

    for entry in raw_entries:
        if not isinstance(entry, dict):
            continue
        eid = str(entry.get("id") or "").strip()
        raw_url = str(entry.get("url") or entry.get("webpage_url") or "").strip()
        title = str(entry.get("title") or "").strip()
        if not eid or not title or title in ("[Private video]", "[Deleted video]"):
            continue

        live_status = str(entry.get("live_status") or "").lower()
        if live_exclude and (entry.get("is_live") is True or live_status == "is_live"):
            continue

        is_playlist = (
            "playlist?list=" in raw_url
            or entry.get("ie_key") == "YoutubeTab"
            or (not _VIDEO_ID_RE.match(eid) and bool(_PLAYLIST_ID_RE.match(eid)))
        )
        if is_playlist and content_type == "video":
            continue
        if not is_playlist and not _VIDEO_ID_RE.match(eid):
            continue
        if not is_playlist and content_type == "playlist":
            continue
        if eid in seen_ids:
            continue
        seen_ids.add(eid)

        kind = "playlist" if is_playlist else "video"
        canonical = (
            f"https://www.youtube.com/playlist?list={eid}"
            if is_playlist
            else f"https://www.youtube.com/watch?v={eid}"
        )

        dur_raw = entry.get("duration")
        dur_sec: float | None = None
        if isinstance(dur_raw, int | float) and dur_raw >= 0:
            dur_sec = float(dur_raw)

        views_raw = entry.get("view_count")
        view_count: int | None = None
        if isinstance(views_raw, int) and views_raw >= 0:
            view_count = views_raw

        upload_date = entry.get("upload_date")
        if upload_date is not None:
            upload_date = str(upload_date).strip() or None

        channel = entry.get("channel") or entry.get("uploader")
        if channel is not None:
            channel = str(channel).strip() or None

        thumb_url = _pick_best_thumb(entry, None if is_playlist else eid)
        proxy_vid = _extract_proxy_vid(entry, thumb_url, None if is_playlist else eid)

        results.append(
            RawSearchEntry(
                kind=kind,
                id=eid,
                title=title,
                channel=channel,
                duration_sec=dur_sec,
                view_count=view_count,
                upload_date=upload_date,
                canonical_url=canonical,
                thumbnail_url=thumb_url,
                proxy_video_id=proxy_vid,
            )
        )
        if len(results) >= limit:
            break

    return results


def search_youtube(
    req: YouTubeSearchRequest,
    settings: Settings | None = None,
) -> list[RawSearchEntry]:
    """Execute public YouTube search cleanly via isolated yt-dlp process (shell=False)."""
    cfg = settings or get_settings()
    target = build_search_target(req)
    args = [
        sys.executable,
        "-m",
        "yt_dlp",
        "--ignore-config",
        "--no-warnings",
        "--flat-playlist",
        "--playlist-end",
        str(req.limit),
        "--dump-single-json",
        "--socket-timeout",
        "20",
    ]
    deno_path = resolve_deno_path()
    if deno_path is not None:
        args.extend(["--js-runtimes", f"deno:{deno_path}"])
    args.extend(["--", target])

    res = run_process(args, timeout=min(45.0, float(cfg.analyze_timeout_sec)))
    if res.timed_out:
        raise ExternalServiceError(
            code="NETWORK_ERROR",
            message="YouTube search timed out.",
            status_code=504,
        )
    if res.returncode != 0 or not res.stdout.strip():
        code, msg = map_ytdlp_error(res.stderr)
        raise ExternalServiceError(
            code=code,
            message=msg,
            status_code=502 if code == "NETWORK_ERROR" else 422,
            details={"stderr": res.stderr[-400:] if res.stderr else ""},
        )

    try:
        payload = json.loads(res.stdout)
    except json.JSONDecodeError as exc:
        raise ExternalServiceError(
            code="SEARCH_INVALID_JSON",
            message="Failed to parse YouTube search results.",
        ) from exc

    return parse_search_json(
        payload,
        live_exclude=req.live_exclude,
        limit=req.limit,
        content_type=req.content_type,
    )


def clear_suggest_cache() -> None:
    """Clear in-memory YouTube autocomplete TTL cache."""
    with _SUGGEST_CACHE_LOCK:
        _SUGGEST_CACHE.clear()


def fetch_youtube_suggestions(query: str, *, lang: str = "tr", limit: int = 8) -> list[str]:
    """Fetch public YouTube autocomplete suggestions with zero cookies and TTL cache."""
    cleaned_q = " ".join((query or "").split()).strip()
    if not cleaned_q:
        return []
    safe_lang = "en" if lang == "en" else "tr"
    cache_key = (safe_lang, cleaned_q.lower())
    now = time.monotonic()

    with _SUGGEST_CACHE_LOCK:
        cached = _SUGGEST_CACHE.get(cache_key)
        if cached is not None and (now - cached[0]) <= _SUGGEST_CACHE_TTL_SEC:
            return cached[1][:limit]

    url = build_suggest_url(cleaned_q, lang=safe_lang)
    try:
        with httpx.Client(follow_redirects=False, timeout=2.5) as client:
            resp = client.get(url)
            if resp.status_code != 200:
                return []
            data = resp.json()
    except Exception:
        return []

    if not isinstance(data, list) or len(data) < 2 or not isinstance(data[1], list):
        return []

    out: list[str] = []
    seen: set[str] = set()
    for item in data[1]:
        if not isinstance(item, str):
            continue
        cleaned = " ".join(item.split()).strip()
        if not cleaned:
            continue
        low = cleaned.lower()
        if low in seen:
            continue
        seen.add(low)
        out.append(cleaned)
        if len(out) >= max(limit, 15):
            break

    with _SUGGEST_CACHE_LOCK:
        if len(_SUGGEST_CACHE) >= _SUGGEST_CACHE_MAX_ENTRIES:
            expired = [
                k for k, (ts, _) in _SUGGEST_CACHE.items() if (now - ts) > _SUGGEST_CACHE_TTL_SEC
            ]
            for k in expired:
                _SUGGEST_CACHE.pop(k, None)
            if len(_SUGGEST_CACHE) >= _SUGGEST_CACHE_MAX_ENTRIES:
                oldest = next(iter(_SUGGEST_CACHE))
                _SUGGEST_CACHE.pop(oldest, None)
        _SUGGEST_CACHE[cache_key] = (now, out)
    return out[:limit]
