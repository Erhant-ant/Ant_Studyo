from __future__ import annotations

import pytest

from app.core.errors import ExternalServiceError
from app.services.downloader import map_ytdlp_error, parse_analyze_json, parse_progress_line
from app.services.url_policy import ParsedUrl


def test_parse_progress_lines_including_na() -> None:
    p1 = parse_progress_line("AACPROG 1048576|2097152|NA|524288.0|2|downloading")
    assert p1 is not None
    assert p1.downloaded_bytes == 1048576
    assert p1.total_bytes == 2097152
    assert p1.percent == pytest.approx(50.0)
    assert p1.eta_sec == 2

    # Unknown total -> total_bytes is None and percent is None (indeterminate)
    p2 = parse_progress_line("AACPROG 50000|NA|NA|NA|NA|downloading")
    assert p2 is not None
    assert p2.downloaded_bytes == 50000
    assert p2.total_bytes is None
    assert p2.percent is None

    assert parse_progress_line("unrelated output") is None


@pytest.mark.parametrize(
    ("stderr", "expected_code"),
    [
        (
            "ERROR: [youtube] xyz: Private video. Sign in if you've been granted access",
            "ACCESS_RESTRICTED",
        ),
        ("ERROR: [youtube] xyz: Sign in to confirm your age", "AGE_RESTRICTED"),
        (
            "ERROR: [youtube] xyz: Join this channel to get access to members-only content",
            "MEMBERS_ONLY",
        ),
        ("ERROR: [youtube] xyz: Video unavailable. This video has been removed", "UNAVAILABLE"),
        ("ERROR: [youtube] xyz: This video is not available in your country", "GEO_RESTRICTED"),
        (
            "ERROR: Unable to download webpage: <urlopen error [Errno 11001] getaddrinfo failed>",
            "NETWORK_ERROR",
        ),
        ("ERROR: [youtube] xyz: Read timed out.", "NETWORK_ERROR"),
    ],
)
def test_map_ytdlp_error_codes(stderr: str, expected_code: str) -> None:
    code, _ = map_ytdlp_error(stderr)
    assert code == expected_code


def test_parse_analyze_json_preserves_missing_fields_and_rejects_live() -> None:
    parsed = ParsedUrl(
        kind="video",
        video_id="aqz-KE-bpKQ",
        playlist_id=None,
        canonical_url="https://www.youtube.com/watch?v=aqz-KE-bpKQ",
    )
    payload = {
        "id": "aqz-KE-bpKQ",
        "title": "Big Buck Bunny",
        "uploader": "Blender Foundation",
        "duration": 596,
        "formats": [
            {
                "format_id": "251",
                "ext": "webm",
                "acodec": "opus",
                "vcodec": "none",
                "abr": 160,
                "asr": 48000,
                "filesize": 9000000,
            },
            {"format_id": "137", "ext": "mp4", "acodec": "none", "vcodec": "avc1"},
        ],
    }
    res = parse_analyze_json(payload, parsed)
    assert res.title == "Big Buck Bunny"
    assert res.channel == "Blender Foundation"
    assert res.artist is None  # Never invented from uploader
    assert res.album is None
    assert len(res.audio_formats) == 1
    assert res.audio_formats[0].format_id == "251"

    with pytest.raises(ExternalServiceError) as exc_live:
        parse_analyze_json({"id": "aqz-KE-bpKQ", "is_live": True}, parsed)
    assert exc_live.value.code == "LIVE_NOT_SUPPORTED"
