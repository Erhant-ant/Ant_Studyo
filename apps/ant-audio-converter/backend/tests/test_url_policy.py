from __future__ import annotations

import pytest

from app.core.errors import ForbiddenError, ValidationAppError
from app.services.url_policy import validate_url


@pytest.mark.parametrize(
    ("raw", "expected_kind", "expected_canonical"),
    [
        (
            "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
            "video",
            "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
        ),
        (
            "http://youtube.com/watch?v=aqz-KE-bpKQ&feature=share",
            "video",
            "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
        ),
        (
            "https://youtu.be/aqz-KE-bpKQ?t=12",
            "video",
            "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
        ),
        (
            "https://m.youtube.com/shorts/aqz-KE-bpKQ",
            "shorts",
            "https://www.youtube.com/shorts/aqz-KE-bpKQ",
        ),
        (
            "https://music.youtube.com/watch?v=aqz-KE-bpKQ",
            "video",
            "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
        ),
        (
            "https://www.youtube.com/embed/aqz-KE-bpKQ",
            "video",
            "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
        ),
        (
            "https://www.youtube.com/live/aqz-KE-bpKQ",
            "video",
            "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
        ),
        (
            "https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf",
            "playlist",
            "https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf",
        ),
        (
            "https://www.youtube.com/watch?v=aqz-KE-bpKQ&list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf",
            "video_in_playlist",
            "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
        ),
    ],
)
def test_valid_youtube_urls_canonicalized(
    raw: str, expected_kind: str, expected_canonical: str
) -> None:
    parsed = validate_url(raw)
    assert parsed.kind == expected_kind
    assert parsed.canonical_url == expected_canonical


@pytest.mark.parametrize(
    "ssrf_url",
    [
        "http://127.0.0.1/watch?v=aqz-KE-bpKQ",
        "http://169.254.169.254/latest/meta-data/",
        "file:///C:/Windows/win.ini",
        "javascript:alert(1)",
        "data:text/html,<script>alert(1)</script>",
        "https://youtube.com.evil.com/watch?v=aqz-KE-bpKQ",
        "https://youtube.com@evil.com/watch?v=aqz-KE-bpKQ",
        "https://www.youtube.com:8080/watch?v=aqz-KE-bpKQ",
        "https://[::1]/watch?v=aqz-KE-bpKQ",
        "https://xn--youtube-9db.com/watch?v=aqz-KE-bpKQ",
        "https://evil.com/#youtube.com",
        "https://vimeo.com/123456789",
    ],
)
def test_ssrf_and_unsupported_hosts_rejected(ssrf_url: str) -> None:
    with pytest.raises(ForbiddenError):
        validate_url(ssrf_url)


@pytest.mark.parametrize(
    "bad_url",
    [
        "",
        "https://www.youtube.com/watch?v=short",
        "https://www.youtube.com/watch?v=aqz-KE;bpKQ",
        "https://www.youtube.com/watch?v=aqz-KE&bpKQ",
        "https://www.youtube.com/playlist?list=RDMMaqz-KE-bpKQ",
        "https://www.youtube.com/channel/UC12345",
        "https://www.youtube.com/watch?v=aqz-KE-bpKQ\n--exec=calc",
    ],
)
def test_invalid_ids_paths_and_mixes_rejected(bad_url: str) -> None:
    with pytest.raises(ValidationAppError):
        validate_url(bad_url)
