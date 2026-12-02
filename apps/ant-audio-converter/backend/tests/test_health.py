from __future__ import annotations

from fastapi.testclient import TestClient

from app.core.migrations import CURRENT_SCHEMA_VERSION


def test_health_no_auth_required(client: TestClient) -> None:
    resp = client.get("/api/v1/health", headers={"X-AAC-Token": ""})
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert "version" in body


def test_system_status_and_stats(client: TestClient) -> None:
    status_resp = client.get("/api/v1/system/status")
    assert status_resp.status_code == 200
    data = status_resp.json()
    assert data["schema_version"] == CURRENT_SCHEMA_VERSION
    assert data["tools"]["ffmpeg"]["found"] is True
    assert data["tools"]["ffprobe"]["found"] is True
    assert data["tools"]["yt_dlp"]["found"] is True

    stats_resp = client.get("/api/v1/stats")
    assert stats_resp.status_code == 200
    stats = stats_resp.json()
    assert stats["completed_media_count"] == 0
    assert stats["total_archive_size_bytes"] == 0
    assert stats["output_disk_free_bytes"] > 0

    profiles_resp = client.get("/api/v1/profiles")
    assert profiles_resp.status_code == 200
    profiles = profiles_resp.json()
    assert any(p["id"] == "car-audio" for p in profiles)
    assert any(p["id"] == "mp3-192" for p in profiles)

    history_resp = client.get("/api/v1/history")
    assert history_resp.status_code == 200
    assert history_resp.json()["total"] == 0
