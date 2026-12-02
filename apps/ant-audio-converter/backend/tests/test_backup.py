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


def test_restore_rejects_missing_required_tables(client: TestClient) -> None:
    import sqlite3

    storage = client.app.state.storage
    rogue_db = storage.backups / "rogue.db"
    conn = sqlite3.connect(str(rogue_db))
    try:
        conn.execute("PRAGMA user_version = 1;")
        conn.execute("CREATE TABLE unrelated (id INTEGER PRIMARY KEY);")
        conn.commit()
    finally:
        conn.close()

    resp = client.post("/api/v1/system/restore", json={"name": "rogue.db"})
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_BACKUP_SCHEMA"


def test_restore_rejects_when_queue_active(client: TestClient) -> None:
    import uuid

    from app.models.base import utc_now_iso
    from app.models.job import Job

    backup = client.post("/api/v1/system/backup")
    assert backup.status_code == 200
    backup_name = backup.json()["name"]

    db_mgr = client.app.state.db
    now = utc_now_iso()
    with db_mgr.session_factory() as db:
        db.add(
            Job(
                id=str(uuid.uuid4()),
                source_type="url",
                source_url="https://www.youtube.com/watch?v=aqz-KE-bpKQ",
                video_id="aqz-KE-bpKQ",
                title="Active",
                status="downloading",
                stage="downloading",
                position=1,
                options_json='{"format": "mp3", "bitrate_mode": "cbr", "bitrate_kbps": 192}',
                metadata_json="{}",
                output_dir=str(client.app.state.settings.effective_default_output_dir),
                filename_template="title",
                duplicate_behavior="rename",
                created_at=now,
                updated_at=now,
            )
        )
        db.commit()

    resp = client.post("/api/v1/system/restore", json={"name": backup_name})
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "QUEUE_BUSY"
