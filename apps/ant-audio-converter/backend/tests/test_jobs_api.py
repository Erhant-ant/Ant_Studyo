from __future__ import annotations

import shutil
import time
import uuid
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.migrations import run_migrations
from app.core.paths import ensure_storage_dirs
from app.main import create_app
from app.models.base import utc_now_iso
from app.models.job import Job
from tests.conftest import SyntheticMedia


def _poll_job(client: TestClient, job_id: str, timeout: float = 20.0) -> dict:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        resp = client.get(f"/api/v1/jobs/{job_id}")
        assert resp.status_code == 200
        data = resp.json()
        if data["status"] in ("completed", "failed", "cancelled", "interrupted"):
            return data
        time.sleep(0.1)
    raise AssertionError(f"Job {job_id} did not finish within {timeout}s")


@pytest.mark.ffmpeg
def test_upload_convert_duplicate_and_local_path_jobs(
    client: TestClient,
    synthetic_media: SyntheticMedia,
    test_settings: Settings,
    tmp_path: Path,
) -> None:
    # 1. Streamed upload
    raw_bytes = synthetic_media.video_mp4.read_bytes()
    up_resp = client.post(
        "/api/v1/media/upload",
        content=raw_bytes,
        headers={
            "Content-Type": "application/octet-stream",
            "X-Filename": "Sample%20Video.mp4",
        },
    )
    assert up_resp.status_code == 200
    upload_id = up_resp.json()["upload_id"]
    assert up_resp.json()["probe"]["has_video"] is True

    # 2. Submit upload job -> completed MP3 in tmp output_dir
    job_resp = client.post(
        "/api/v1/jobs",
        json={
            "source": {"type": "upload", "upload_id": upload_id},
            "options": {"format": "mp3", "bitrate_mode": "cbr", "bitrate_kbps": 192},
            "metadata": {"title": "Test Track", "artist": "Ant Test"},
        },
    )
    assert job_resp.status_code == 201
    job_id = job_resp.json()["id"]

    done = _poll_job(client, job_id)
    assert done["status"] == "completed", done
    assert done["media_item_id"] is not None

    expected_file = test_settings.effective_default_output_dir / "Ant Test - Test Track.mp3"
    assert expected_file.is_file()

    # Stats & history reflect completed job
    stats = client.get("/api/v1/stats").json()
    assert stats["completed_media_count"] == 1
    assert stats["total_archive_size_bytes"] > 0
    hist = client.get("/api/v1/history").json()
    assert hist["total"] == 1

    # 3. Local file job with same metadata -> collision creates "(2).mp3" and preserves original
    local_src = tmp_path / "local_input.wav"
    shutil.copyfile(synthetic_media.sine_wav, local_src)
    probe_resp = client.post("/api/v1/media/local", json={"path": str(local_src)})
    assert probe_resp.status_code == 200

    job2_resp = client.post(
        "/api/v1/jobs",
        json={
            "source": {"type": "local_path", "path": str(local_src)},
            "options": {"format": "mp3", "bitrate_mode": "cbr", "bitrate_kbps": 192},
            "metadata": {"title": "Test Track", "artist": "Ant Test"},
        },
    )
    assert job2_resp.status_code == 201
    done2 = _poll_job(client, job2_resp.json()["id"])
    assert done2["status"] == "completed", done2

    dup_file = test_settings.effective_default_output_dir / "Ant Test - Test Track (2).mp3"
    assert dup_file.is_file()
    assert local_src.is_file()  # Original local source is never deleted


@pytest.mark.ffmpeg
def test_cancel_job_via_api(
    client: TestClient,
    synthetic_media: SyntheticMedia,
) -> None:
    job_resp = client.post(
        "/api/v1/jobs",
        json={
            "source": {"type": "local_path", "path": str(synthetic_media.long_wav)},
            "options": {"format": "mp3", "bitrate_mode": "cbr", "bitrate_kbps": 320},
            "metadata": {"title": "Cancel Me"},
        },
    )
    assert job_resp.status_code == 201
    jid = job_resp.json()["id"]

    cancel_resp = client.post(f"/api/v1/jobs/{jid}/cancel")
    assert cancel_resp.status_code == 200

    final_state = _poll_job(client, jid, timeout=15.0)
    assert final_state["status"] == "cancelled"


def test_restart_marks_active_jobs_interrupted(test_settings: Settings) -> None:
    storage = ensure_storage_dirs(test_settings.resolved_storage_dir)
    run_migrations(storage.db_file)

    from app.core.database import DatabaseManager

    db_mgr = DatabaseManager(storage.db_file)
    now = utc_now_iso()
    stale_id = str(uuid.uuid4())
    with db_mgr.session_factory() as db:
        db.add(
            Job(
                id=stale_id,
                source_type="local_path",
                source_path="C:\\missing.wav",
                status="converting",
                stage="converting",
                position=1,
                options_json='{"format":"mp3"}',
                metadata_json="{}",
                output_dir=str(test_settings.effective_default_output_dir),
                filename_template="artist_title",
                duplicate_behavior="rename",
                created_at=now,
                updated_at=now,
            )
        )
        db.commit()
    db_mgr.dispose()

    app = create_app(test_settings)
    with TestClient(app, base_url="http://127.0.0.1:8765") as tc:
        tok = tc.get("/api/v1/session").json()["token"]
        tc.headers.update({"X-AAC-Token": tok})
        job_data = tc.get(f"/api/v1/jobs/{stale_id}").json()
        assert job_data["status"] == "interrupted"
        assert job_data["error_code"] == "APP_RESTARTED"
