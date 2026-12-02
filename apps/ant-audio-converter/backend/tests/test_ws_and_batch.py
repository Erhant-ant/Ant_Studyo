from __future__ import annotations

import io
import time
import zipfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.core.config import Settings
from app.main import create_app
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


def test_websocket_auth_origin_snapshot_and_ping(test_settings: Settings) -> None:
    app = create_app(test_settings)
    with TestClient(app, base_url="http://127.0.0.1:8765") as tc:
        token = tc.get("/api/v1/session").json()["token"]

        # Reject missing or invalid token with WS 1008
        with pytest.raises(WebSocketDisconnect) as exc_tok:
            with tc.websocket_connect(
                "/api/v1/ws/jobs?token=wrong-token",
                headers={"Host": "127.0.0.1:8765"},
            ):
                pass
        assert exc_tok.value.code == 1008

        # Reject foreign Origin with WS 1008
        with pytest.raises(WebSocketDisconnect) as exc_orig:
            with tc.websocket_connect(
                f"/api/v1/ws/jobs?token={token}",
                headers={"Host": "127.0.0.1:8765", "Origin": "https://evil.example"},
            ):
                pass
        assert exc_orig.value.code == 1008

        # Accept valid token + origin, verify snapshot and ping/pong
        with tc.websocket_connect(
            f"/api/v1/ws/jobs?token={token}",
            headers={"Host": "127.0.0.1:8765", "Origin": "http://127.0.0.1:8765"},
        ) as ws:
            snap = ws.receive_json()
            assert snap["type"] == "snapshot"
            assert isinstance(snap["jobs"], list)

            ws.send_text("ping")
            pong = ws.receive_json()
            assert pong["type"] == "pong"


@pytest.mark.ffmpeg
def test_batch_dedup_retry_reorder_clear_and_zip_export(
    client: TestClient,
    synthetic_media: SyntheticMedia,
    tmp_path: Path,
) -> None:
    # Batch with 2 valid local files + 1 missing file + duplicate URL pair
    src1 = tmp_path / "batch1.wav"
    src2 = tmp_path / "batch2.wav"
    src1.write_bytes(synthetic_media.sine_wav.read_bytes())
    src2.write_bytes(synthetic_media.sine_wav.read_bytes())

    resp = client.post(
        "/api/v1/jobs/batch",
        json={
            "items": [
                {"source": {"type": "local_path", "path": str(src1)}, "metadata": {"title": "B1"}},
                {"source": {"type": "local_path", "path": str(src2)}, "metadata": {"title": "B2"}},
                {
                    "source": {"type": "local_path", "path": str(tmp_path / "does_not_exist.wav")},
                    "metadata": {"title": "Missing"},
                },
                {"source": {"type": "url", "url": "https://youtu.be/aqz-KE-bpKQ"}},
                {"source": {"type": "url", "url": "https://www.youtube.com/watch?v=aqz-KE-bpKQ"}},
            ],
            "options": {"format": "mp3", "bitrate_mode": "cbr", "bitrate_kbps": 128},
        },
    )
    assert resp.status_code == 201
    body = resp.json()
    assert len(body["failed_items"]) == 1
    assert body["failed_items"][0]["error_code"] == "FILE_NOT_FOUND"
    assert any(s["reason"] == "DUPLICATE_IN_BATCH" for s in body["skipped_items"])

    local_jobs = [j for j in body["queued_jobs"] if j["source_type"] == "local_path"]
    assert len(local_jobs) == 2

    # Cancel the URL job if still pending/active so test stays offline and fast
    url_jobs = [j for j in body["queued_jobs"] if j["source_type"] == "url"]
    for uj in url_jobs:
        client.post(f"/api/v1/jobs/{uj['id']}/cancel")

    done1 = _poll_job(client, local_jobs[0]["id"])
    done2 = _poll_job(client, local_jobs[1]["id"])
    assert done1["status"] == "completed"
    assert done2["status"] == "completed"

    # Export completed media items as ZIP
    zip_resp = client.post(
        "/api/v1/jobs/export-zip",
        json={"media_ids": [done1["media_item_id"], done2["media_item_id"]]},
    )
    assert zip_resp.status_code == 200
    assert zip_resp.headers["content-type"] == "application/zip"
    with zipfile.ZipFile(io.BytesIO(zip_resp.content)) as zf:
        names = zf.namelist()
        assert len(names) == 2

    # Test cancel -> retry flow on a slow job
    j_cancel = client.post(
        "/api/v1/jobs",
        json={
            "source": {"type": "local_path", "path": str(synthetic_media.long_wav)},
            "options": {"format": "mp3", "bitrate_mode": "cbr", "bitrate_kbps": 320},
            "metadata": {"title": "Retryable"},
        },
    ).json()
    client.post(f"/api/v1/jobs/{j_cancel['id']}/cancel")
    cancelled = _poll_job(client, j_cancel["id"])
    assert cancelled["status"] == "cancelled"

    retried = client.post(f"/api/v1/jobs/{j_cancel['id']}/retry")
    assert retried.status_code == 200
    assert retried.json()["status"] == "pending"
    # Cancel again immediately so test exits cleanly
    client.post(f"/api/v1/jobs/{j_cancel['id']}/cancel")
    _poll_job(client, j_cancel["id"])

    # Clear finished preserves library items
    clear_resp = client.post("/api/v1/jobs/clear-finished")
    assert clear_resp.status_code == 200
    assert clear_resp.json()["cleared"] >= 2
    lib_resp = client.get("/api/v1/library")
    assert lib_resp.status_code == 200
    assert lib_resp.json()["total"] == 2
