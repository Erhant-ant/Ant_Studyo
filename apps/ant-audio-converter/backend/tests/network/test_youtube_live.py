from __future__ import annotations

from pathlib import Path

import pytest

from app.core.config import Settings
from app.services.downloader import analyze_url, download_audio
from app.services.probe import probe_media
from app.services.url_policy import validate_url

pytestmark = pytest.mark.network


def test_youtube_cc_by_live_analyze_and_download(tmp_path: Path) -> None:
    project_root = Path(__file__).resolve().parents[3]
    settings = Settings(project_root=project_root, storage_dir=tmp_path / "storage")
    parsed = validate_url("https://www.youtube.com/watch?v=aqz-KE-bpKQ")

    analysis = analyze_url(parsed, settings=settings)
    assert analysis.video_id == "aqz-KE-bpKQ"
    assert analysis.title
    assert len(analysis.audio_formats) > 0

    dl_dir = tmp_path / "dl"
    dl_dir.mkdir(parents=True, exist_ok=True)
    downloaded = download_audio(parsed, dl_dir, timeout_sec=180.0, settings=settings)
    assert downloaded.is_file()
    assert downloaded.stat().st_size > 0

    probe = probe_media(downloaded, settings=settings)
    assert probe.primary_audio is not None
