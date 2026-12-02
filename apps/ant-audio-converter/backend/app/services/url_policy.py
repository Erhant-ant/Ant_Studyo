from __future__ import annotations

import ipaddress
import re
from dataclasses import dataclass
from typing import Literal
from urllib.parse import parse_qs, quote_plus, urlsplit

from app.core.errors import ForbiddenError, ValidationAppError

ALLOWED_YOUTUBE_HOSTS = frozenset(
    {
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "music.youtube.com",
        "youtu.be",
    }
)

ALLOWED_THUMBNAIL_HOSTS = frozenset(
    {
        "i.ytimg.com",
        "i1.ytimg.com",
        "i2.ytimg.com",
        "i3.ytimg.com",
        "i4.ytimg.com",
        "i9.ytimg.com",
        "s.ytimg.com",
        "yt3.ggpht.com",
        "yt3.googleusercontent.com",
    }
)

ALLOWED_SUGGEST_HOSTS = frozenset({"suggestqueries.google.com"})

_VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
_PLAYLIST_ID_RE = re.compile(r"^[A-Za-z0-9_-]{10,64}$")
_MAX_URL_LENGTH = 2048

UrlKind = Literal["video", "shorts", "playlist", "video_in_playlist"]


@dataclass(frozen=True)
class ParsedUrl:
    kind: UrlKind
    video_id: str | None
    playlist_id: str | None
    canonical_url: str


def _is_ip_literal(host: str) -> bool:
    stripped = host.strip("[]")
    try:
        ipaddress.ip_address(stripped)
        return True
    except ValueError:
        return False


def _validate_host_basics(raw: str, allowed_hosts: frozenset[str]) -> tuple[str, str, str]:
    text = raw.strip()
    if not text:
        raise ValidationAppError(code="URL_INVALID", message="URL cannot be empty.")
    if len(text) > _MAX_URL_LENGTH:
        raise ValidationAppError(
            code="URL_INVALID",
            message=f"URL exceeds maximum allowed length of {_MAX_URL_LENGTH} characters.",
        )
    if any(ch.isspace() or ord(ch) < 32 for ch in text):
        raise ValidationAppError(code="URL_INVALID", message="URL contains invalid characters.")

    parts = urlsplit(text)
    scheme = parts.scheme.lower()
    if scheme == "http":
        scheme = "https"
    elif scheme != "https":
        raise ForbiddenError(
            code="URL_SCHEME_FORBIDDEN",
            message="Only HTTPS/HTTP YouTube URLs are permitted.",
        )

    if parts.username is not None or parts.password is not None or "@" in parts.netloc:
        raise ForbiddenError(
            code="URL_USERINFO_FORBIDDEN",
            message="URLs containing embedded credentials or userinfo are forbidden.",
        )

    try:
        port = parts.port
    except ValueError as exc:
        raise ValidationAppError(
            code="URL_INVALID", message="URL contains an invalid port."
        ) from exc

    if port is not None and port != 443:
        raise ForbiddenError(
            code="URL_PORT_FORBIDDEN",
            message="Non-standard URL ports are not permitted.",
        )

    hostname = (parts.hostname or "").lower().rstrip(".")
    if not hostname or _is_ip_literal(hostname):
        raise ForbiddenError(
            code="URL_SSRF_BLOCKED",
            message="IP addresses and invalid hostnames are not permitted.",
        )
    if hostname.startswith("xn--") or ".xn--" in hostname:
        raise ForbiddenError(
            code="URL_UNSUPPORTED",
            message="Internationalized punycode domains are not permitted.",
        )
    if hostname not in allowed_hosts:
        raise ForbiddenError(
            code="URL_UNSUPPORTED",
            message=f"Host '{hostname}' is not in the supported source allowlist.",
        )

    return hostname, parts.path, parts.query


def validate_url(raw: str) -> ParsedUrl:
    """Validate and canonicalize a YouTube video or playlist URL against SSRF/injection."""
    hostname, path, query = _validate_host_basics(raw, ALLOWED_YOUTUBE_HOSTS)
    qs = parse_qs(query, keep_blank_values=False)

    video_id: str | None = None
    playlist_id: str | None = None
    kind: UrlKind | None = None

    clean_path = path.rstrip("/") or "/"
    segments = [seg for seg in clean_path.split("/") if seg]

    if hostname == "youtu.be":
        if len(segments) != 1:
            raise ValidationAppError(
                code="URL_UNSUPPORTED", message="Unsupported youtu.be URL path."
            )
        vid = segments[0]
        if not _VIDEO_ID_RE.match(vid):
            raise ValidationAppError(code="URL_INVALID", message="Invalid YouTube video ID.")
        video_id = vid
        if "list" in qs and qs["list"]:
            playlist_id = qs["list"][0]
        kind = "video_in_playlist" if playlist_id else "video"
    else:
        if clean_path == "/watch":
            v_vals = qs.get("v")
            if not v_vals or not _VIDEO_ID_RE.match(v_vals[0]):
                raise ValidationAppError(
                    code="URL_INVALID", message="Missing or invalid 'v' video ID."
                )
            video_id = v_vals[0]
            if "list" in qs and qs["list"]:
                playlist_id = qs["list"][0]
                kind = "video_in_playlist"
            else:
                kind = "video"
        elif len(segments) == 2 and segments[0] == "shorts":
            vid = segments[1]
            if not _VIDEO_ID_RE.match(vid):
                raise ValidationAppError(code="URL_INVALID", message="Invalid Shorts video ID.")
            video_id = vid
            kind = "shorts"
        elif len(segments) == 2 and segments[0] == "embed":
            vid = segments[1]
            if not _VIDEO_ID_RE.match(vid):
                raise ValidationAppError(code="URL_INVALID", message="Invalid embed video ID.")
            video_id = vid
            kind = "video"
        elif len(segments) == 2 and segments[0] == "live":
            vid = segments[1]
            if not _VIDEO_ID_RE.match(vid):
                raise ValidationAppError(code="URL_INVALID", message="Invalid live video ID.")
            video_id = vid
            kind = "video"
        elif clean_path == "/playlist":
            list_vals = qs.get("list")
            if not list_vals or not _PLAYLIST_ID_RE.match(list_vals[0]):
                raise ValidationAppError(
                    code="URL_INVALID", message="Missing or invalid playlist ID."
                )
            playlist_id = list_vals[0]
            kind = "playlist"
        else:
            raise ValidationAppError(
                code="URL_UNSUPPORTED",
                message="Unsupported YouTube URL path format.",
            )

    if playlist_id is not None:
        if not _PLAYLIST_ID_RE.match(playlist_id):
            raise ValidationAppError(code="URL_INVALID", message="Invalid YouTube playlist ID.")
        if playlist_id.startswith("RD"):
            if kind == "playlist":
                raise ValidationAppError(
                    code="PLAYLIST_UNSUPPORTED",
                    message="Auto-generated YouTube Mix (RD*) playlists are not supported.",
                )
            # Strip auto-mix context when analyzing/downloading a single video
            playlist_id = None
            kind = "video"

    assert kind is not None
    if kind == "playlist":
        canonical = f"https://www.youtube.com/playlist?list={playlist_id}"
    elif kind == "shorts":
        canonical = f"https://www.youtube.com/shorts/{video_id}"
    else:
        canonical = f"https://www.youtube.com/watch?v={video_id}"

    return ParsedUrl(
        kind=kind,
        video_id=video_id,
        playlist_id=playlist_id,
        canonical_url=canonical,
    )


def validate_thumbnail_url(raw: str) -> str:
    """Validate a YouTube thumbnail URL against the thumbnail host allowlist."""
    hostname, path, query = _validate_host_basics(raw, ALLOWED_THUMBNAIL_HOSTS)
    if not path or any(ch in path for ch in ("..", "\\")):
        raise ValidationAppError(code="URL_INVALID", message="Invalid thumbnail URL path.")
    return f"https://{hostname}{path}" + (f"?{query}" if query else "")


def build_suggest_url(query: str, lang: str = "tr") -> str:
    """Construct SSRF-safe YouTube search autocomplete query URL on allowlisted host."""
    cleaned = " ".join((query or "").split()).strip()
    if not cleaned or len(cleaned) > 120:
        raise ValidationAppError(
            code="QUERY_INVALID",
            message="Search suggestion query must be between 1 and 120 characters.",
        )
    safe_lang = "en" if lang == "en" else "tr"
    safe_gl = "US" if safe_lang == "en" else "TR"
    candidate = (
        "https://suggestqueries.google.com/complete/search"
        f"?client=firefox&ds=yt&hl={safe_lang}&gl={safe_gl}&q={quote_plus(cleaned)}"
    )
    hostname, path, query_str = _validate_host_basics(candidate, ALLOWED_SUGGEST_HOSTS)
    return f"https://{hostname}{path}?{query_str}"
