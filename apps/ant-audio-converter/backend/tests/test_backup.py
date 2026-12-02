from __future__ import annotations

from fastapi.testclient import TestClient


def test_backup_and_restore_round_trip(client: TestClient) -> None:
    # Change setting before backup
    r1 = client.patch("/api/v1/settings", json={"language": "en", "concurrency": 3})
    assert r1.status_code == 200

    b_resp = client.post("/api/v1/system/backup")
    assert b_resp.status_code == 200
    backup_name = b_resp.json()["name"]
    assert backup_name.endswith(".db")

    list_resp = client.get("/api/v1/system/backups")
    assert list_resp.status_code == 200
    assert any(b["name"] == backup_name for b in list_resp.json())

    # Mutate settings after backup
    r2 = client.patch("/api/v1/settings", json={"language": "tr", "concurrency": 1})
    assert r2.status_code == 200
    assert client.get("/api/v1/settings").json()["language"] == "tr"

    # Restore backup and verify previous state returns
    restore_resp = client.post("/api/v1/system/restore", json={"name": backup_name})
    assert restore_resp.status_code == 200
    assert restore_resp.json()["restored_from"] == backup_name

    restored_settings = client.get("/api/v1/settings").json()
    assert restored_settings["language"] == "en"
    assert restored_settings["concurrency"] == 3


def test_restore_rejects_traversal_name(client: TestClient) -> None:
    resp = client.post("/api/v1/system/restore", json={"name": "../ant_audio.db"})
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_BACKUP_NAME"
