from __future__ import annotations

import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.schemas.jobs import ConversionOptions
from app.services.downloader import build_video_format_selector, parse_analyze_json
from app.services.probe import probe_media
from app.services.url_policy import ParsedUrl
from tests.conftest import SyntheticMedia


def test_video_conversion_options_and_subtitle_sanitization() -> None:
    opts = ConversionOptions(
        format="mp4",
        video_quality="1080p",
        video_codec="h264",
        include_audio=True,
        download_subtitles=True,
        subtitle_langs=["tr", "en-US", "--exec=evil", "bad lang"],
    )
    assert opts.subtitle_langs == ["tr", "en-US"]
    assert opts.bitrate_kbps == 192

    # Car mode only allowed on MP3
    with pytest.raises(ValidationError):
        ConversionOptions(format="mp4", car_mode=True)

    # Format selectors
    sel_mp4 = build_video_format_selector(opts)
    assert "[height<=1080]" in sel_mp4
    assert "avc1" in sel_mp4

    sel_silent = build_video_format_selector(
        ConversionOptions(format="webm", video_quality="720p", include_audio=False)
    )
    assert "[height<=720]" in sel_silent
    assert "+" not in sel_silent


def test_parse_analyze_json_extracts_resolutions_chapters_and_subtitles() -> None:
    parsed = ParsedUrl(
        kind="video",
        video_id="aqz-KE-bpKQ",
        playlist_id=None,
        canonical_url="https://www.youtube.com/watch?v=aqz-KE-bpKQ",
    )
    payload = {
        "id": "aqz-KE-bpKQ",
        "title": "Big Buck Bunny",
        "channel": "Blender",
        "duration": 596.0,
        "formats": [
            {
                "format_id": "251",
                "ext": "webm",
                "acodec": "opus",
                "vcodec": "none",
                "abr": 160.0,
            },
            {
                "format_id": "137",
                "ext": "mp4",
                "vcodec": "avc1.640028",
                "acodec": "none",
                "height": 1080,
                "width": 1920,
                "fps": 30,
                "tbr": 3200.0,
            },
            {
                "format_id": "313",
                "ext": "webm",
                "vcodec": "vp9",
                "acodec": "none",
                "height": 2160,
                "width": 3840,
                "fps": 60,
                "tbr": 14000.0,
            },
        ],
        "chapters": [
            {"title": "Intro", "start_time": 0.0, "end_time": 60.0},
            {"title": "Forest Scene", "start_time": 60.0, "end_time": 240.0},
        ],
        "subtitles": {"tr": [{"name": "Turkish"}], "en": [{"name": "English"}]},
        "automatic_captions": {"de": [{"name": "German"}], "live_chat": []},
    }
    res = parse_analyze_json(payload, parsed)
    assert [v.height for v in res.video_formats] == [2160, 1080]
    assert res.video_formats[0].quality_label == "2160p (4K)"
    assert len(res.chapters) == 2
    assert res.chapters[1].title == "Forest Scene"
    assert [s.lang for s in res.subtitle_languages] == ["tr", "en", "de"]


def _wait_job(client: TestClient, job_id: str) -> dict:
    deadline = time.monotonic() + 30.0
    while time.monotonic() < deadline:
        res = client.get(f"/api/v1/jobs/{job_id}").json()
        if res["status"] in ("completed", "failed", "cancelled"):
            return res
        time.sleep(0.1)
    raise AssertionError(f"Job {job_id} timed out")


@pytest.mark.ffmpeg
def test_local_video_conversion_mp4_and_silent_mkv(
    client: TestClient,
    synthetic_media: SyntheticMedia,
) -> None:
    # 1. MP4 conversion with audio & cover metadata
    r_mp4 = client.post(
        "/api/v1/jobs",
        json={
            "source": {"type": "local_path", "path": str(synthetic_media.video_mp4)},
            "options": {
                "format": "mp4",
                "video_quality": "720p",
                "video_codec": "h264",
                "include_audio": True,
                "bitrate_kbps": 192,
            },
            "metadata": {"title": "Video Test", "artist": "Ant Studio"},
        },
    )
    assert r_mp4.status_code == 201
    mp4_job = _wait_job(client, r_mp4.json()["id"])
    assert mp4_job["status"] == "completed", mp4_job

    lib_mp4 = client.get(f"/api/v1/library/{mp4_job['media_item_id']}").json()
    assert lib_mp4["format"] == "mp4"
    mp4_path = Path(lib_mp4["file_path"])
    assert mp4_path.is_file()
    mp4_probe = probe_media(mp4_path, require_audio=True)
    assert mp4_probe.has_video is True
    assert mp4_probe.primary_audio is not None

    stream_resp = client.get(lib_mp4["stream_url"], headers={"X-AAC-Token": ""})
    assert stream_resp.status_code == 200
    assert stream_resp.headers["content-type"].startswith("video/mp4")

    # 2. Silent MKV with trim range
    r_mkv = client.post(
        "/api/v1/jobs",
        json={
            "source": {"type": "local_path", "path": str(synthetic_media.video_mp4)},
            "options": {
                "format": "mkv",
                "video_quality": "720p",
                "video_codec": "auto",
                "include_audio": False,
                "trim_start": 0.5,
                "trim_end": 2.5,
            },
            "metadata": {"title": "Silent Trim Clip"},
        },
    )
    assert r_mkv.status_code == 201
    mkv_job = _wait_job(client, r_mkv.json()["id"])
    assert mkv_job["status"] == "completed", mkv_job

    lib_mkv = client.get(f"/api/v1/library/{mkv_job['media_item_id']}").json()
    assert lib_mkv["format"] == "mkv"
    mkv_probe = probe_media(Path(lib_mkv["file_path"]), require_audio=False)
    assert mkv_probe.has_video is True
    assert mkv_probe.primary_audio is None
    assert mkv_probe.duration_sec is not None
    assert 1.4 <= mkv_probe.duration_sec <= 2.6
