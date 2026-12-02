from __future__ import annotations

import logging
import subprocess
import sys
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings, set_settings_override
from app.main import create_app
from app.services.tools import resolve_ffmpeg_path, resolve_ffprobe_path


def _close_root_logging() -> None:
    root = logging.getLogger()
    for handler in list(root.handlers):
        root.removeHandler(handler)
        try:
            handler.close()
        except Exception:
            pass


@dataclass(frozen=True)
class SyntheticMedia:
    sine_wav: Path
    sine_mp3: Path
    video_mp4: Path
    long_wav: Path
    silence_padded_wav: Path
    corrupt_mp4: Path
    cover_png: Path


def _run_ffmpeg(ffmpeg: Path, args: list[str]) -> None:
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0) if sys.platform == "win32" else 0
    proc = subprocess.run(
        [str(ffmpeg), "-hide_banner", "-loglevel", "error", *args],
        shell=False,
        capture_output=True,
        text=True,
        creationflags=flags,
        timeout=60,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"Failed to generate synthetic media: {proc.stderr}")


@pytest.fixture(scope="session")
def synthetic_media(tmp_path_factory: pytest.TempPathFactory) -> SyntheticMedia:
    project_root = Path(__file__).resolve().parents[2]
    cfg = Settings(project_root=project_root)
    ffmpeg = resolve_ffmpeg_path(cfg)
    ffprobe = resolve_ffprobe_path(cfg)
    if ffmpeg is None or ffprobe is None:
        pytest.skip("FFmpeg/FFprobe binaries are required for media fixtures.")

    media_dir = tmp_path_factory.mktemp("synthetic_media")
    sine_wav = media_dir / "sine_5s.wav"
    sine_mp3 = media_dir / "sine_5s_192.mp3"
    video_mp4 = media_dir / "sample_video.mp4"
    long_wav = media_dir / "long_120s.wav"
    silence_padded_wav = media_dir / "silence_padded.wav"
    corrupt_mp4 = media_dir / "corrupt.mp4"
    cover_png = media_dir / "cover_800.png"

    _run_ffmpeg(
        ffmpeg,
        [
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=440:duration=5",
            "-ar",
            "44100",
            "-ac",
            "2",
            "-y",
            str(sine_wav),
        ],
    )
    _run_ffmpeg(
        ffmpeg,
        ["-i", str(sine_wav), "-c:a", "libmp3lame", "-b:a", "192k", "-y", str(sine_mp3)],
    )
    _run_ffmpeg(
        ffmpeg,
        [
            "-f",
            "lavfi",
            "-i",
            "testsrc=duration=4:size=320x240:rate=15",
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=523.25:duration=4",
            "-c:v",
            "mpeg4",
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            "-shortest",
            "-y",
            str(video_mp4),
        ],
    )
    _run_ffmpeg(
        ffmpeg,
        [
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=440:duration=600",
            "-ar",
            "44100",
            "-ac",
            "2",
            "-y",
            str(long_wav),
        ],
    )
    _run_ffmpeg(
        ffmpeg,
        [
            "-f",
            "lavfi",
            "-i",
            "anullsrc=r=44100:cl=stereo:d=2.0",
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=440:duration=3.0:r=44100",
            "-f",
            "lavfi",
            "-i",
            "anullsrc=r=44100:cl=stereo:d=2.0",
            "-filter_complex",
            "[0:a][1:a][2:a]concat=n=3:v=0:a=1[out]",
            "-map",
            "[out]",
            "-y",
            str(silence_padded_wav),
        ],
    )
    _run_ffmpeg(
        ffmpeg,
        ["-f", "lavfi", "-i", "color=c=purple:s=800x800", "-frames:v", "1", "-y", str(cover_png)],
    )
    corrupt_mp4.write_bytes(b"NOT_A_VALID_MP4_STREAM_" * 200)

    return SyntheticMedia(
        sine_wav=sine_wav,
        sine_mp3=sine_mp3,
        video_mp4=video_mp4,
        long_wav=long_wav,
        silence_padded_wav=silence_padded_wav,
        corrupt_mp4=corrupt_mp4,
        cover_png=cover_png,
    )


@pytest.fixture()
def test_settings(tmp_path: Path) -> Iterator[Settings]:
    project_root = Path(__file__).resolve().parents[2]
    storage_dir = tmp_path / "storage"
    output_dir = tmp_path / "output"
    output_dir.mkdir(parents=True, exist_ok=True)
    cfg = Settings(
        project_root=project_root,
        storage_dir=storage_dir,
        default_output_dir_override=output_dir,
        dev_mode=False,
        log_level="INFO",
    )
    set_settings_override(cfg)
    yield cfg
    set_settings_override(None)
    _close_root_logging()


@pytest.fixture()
def client(test_settings: Settings) -> Iterator[TestClient]:
    app = create_app(test_settings)
    with TestClient(app, base_url="http://127.0.0.1:8765") as tc:
        session_resp = tc.get("/api/v1/session")
        assert session_resp.status_code == 200
        token = session_resp.json()["token"]
        tc.headers.update({"X-AAC-Token": token})
        yield tc
    _close_root_logging()
