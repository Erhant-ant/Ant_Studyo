from __future__ import annotations

import time

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.security import SessionManager
from app.main import create_app


def test_bad_host_rejected(test_settings: Settings) -> None:
    app = create_app(test_settings)
    with TestClient(app, base_url="http://127.0.0.1:8765") as tc:
        resp = tc.get("/api/v1/health", headers={"Host": "evil.com"})
        assert resp.status_code == 400


def test_foreign_origin_rejected(test_settings: Settings) -> None:
    app = create_app(test_settings)
    with TestClient(app, base_url="http://127.0.0.1:8765") as tc:
        resp = tc.get("/api/v1/health", headers={"Origin": "https://evil.com"})
        assert resp.status_code == 403
        assert resp.json()["error"]["code"] == "ORIGIN_FORBIDDEN"


def test_missing_and_wrong_session_token_rejected(test_settings: Settings) -> None:
    app = create_app(test_settings)
    with TestClient(app, base_url="http://127.0.0.1:8765") as tc:
        r_missing = tc.get("/api/v1/settings")
        assert r_missing.status_code == 401
        assert r_missing.json()["error"]["code"] == "UNAUTHORIZED"

        r_wrong = tc.get("/api/v1/settings", headers={"X-AAC-Token": "wrong-token"})
        assert r_wrong.status_code == 401


def test_cross_site_session_bootstrap_rejected(test_settings: Settings) -> None:
    app = create_app(test_settings)
    with TestClient(app, base_url="http://127.0.0.1:8765") as tc:
        resp = tc.get("/api/v1/session", headers={"Sec-Fetch-Site": "cross-site"})
        assert resp.status_code == 403
        assert resp.json()["error"]["code"] == "CROSS_SITE_FORBIDDEN"


def test_signed_url_tamper_and_expiry() -> None:
    mgr = SessionManager()
    exp, sig = mgr.sign_media_url("/api/v1/library/abc/stream", ttl_seconds=60)
    assert mgr.verify_signature("/api/v1/library/abc/stream", exp, sig) is True
    assert mgr.verify_signature("/api/v1/library/other/stream", exp, sig) is False
    assert mgr.verify_signature("/api/v1/library/abc/stream", exp + 1, sig) is False
    assert mgr.verify_signature("/api/v1/library/abc/stream", exp, "0" * 64) is False
    assert mgr.verify_signature("/api/v1/library/abc/stream", int(time.time()) - 5, sig) is False


def test_security_headers_and_no_cors_in_prod(client: TestClient) -> None:
    resp = client.get("/api/v1/health", headers={"Origin": "http://127.0.0.1:8765"})
    assert resp.status_code == 200
    assert "Content-Security-Policy" in resp.headers
    assert "object-src 'none'" in resp.headers["Content-Security-Policy"]
    assert "base-uri 'self'" in resp.headers["Content-Security-Policy"]
    assert resp.headers["X-Content-Type-Options"] == "nosniff"
    assert resp.headers["Referrer-Policy"] == "no-referrer"
    assert resp.headers["Cross-Origin-Opener-Policy"] == "same-origin"
    assert resp.headers["X-Permitted-Cross-Domain-Policies"] == "none"
    assert "Permissions-Policy" in resp.headers
    assert "access-control-allow-origin" not in {k.lower() for k in resp.headers}

    sess = client.get("/api/v1/session")
    assert sess.status_code == 200
    assert sess.headers.get("Cache-Control") == "no-store"


def test_non_loopback_host_rejected_by_settings() -> None:
    import pytest
    from pydantic import ValidationError

    with pytest.raises(ValidationError):
        Settings(host="0.0.0.0")


def test_m3u_export_prevents_newline_and_directive_injection(test_settings: Settings) -> None:
    import uuid
    from pathlib import Path

    from app.core.database import DatabaseManager
    from app.core.migrations import run_migrations
    from app.core.paths import ensure_storage_dirs
    from app.models.base import utc_now_iso
    from app.models.media import MediaItem

    storage = ensure_storage_dirs(test_settings.resolved_storage_dir)
    run_migrations(storage.db_file)
    db_mgr = DatabaseManager(storage.db_file)

    now = utc_now_iso()
    mid = str(uuid.uuid4())
    with db_mgr.session_factory() as db:
        db.add(
            MediaItem(
                id=mid,
                source_type="local_path",
                file_path=str(Path(test_settings.effective_default_output_dir) / "#inject.mp3"),
                file_name="#inject.mp3\nhttp://evil.example/a.mp3",
                format="mp3",
                codec="mp3",
                bitrate_kbps=192,
                sample_rate=44100,
                channels=2,
                duration_sec=120.0,
                size_bytes=1024,
                title="Track\r\n#EXTINF:0,EVIL",
                artist="Artist\nBAD",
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
        pl = tc.post("/api/v1/playlists", json={"name": "Mix\r\n#EXTINF:0,BAD"}).json()
        tc.post(f"/api/v1/playlists/{pl['id']}/items", json={"media_ids": [mid]})
        m3u = tc.get(f"/api/v1/playlists/{pl['id']}/m3u")
        assert m3u.status_code == 200
        lines = [line for line in m3u.text.splitlines() if line]
        assert len(lines) == 4
        assert lines[0] == "#EXTM3U"
        assert lines[1] == "#PLAYLIST:Mix #EXTINF:0,BAD"
        assert lines[2] == "#EXTINF:120,Artist BAD - Track #EXTINF:0,EVIL"
        assert lines[3].startswith("./#inject.mp3")


def test_export_zip_blocks_forbidden_project_path(test_settings: Settings) -> None:
    import uuid

    from app.core.database import DatabaseManager
    from app.core.migrations import run_migrations
    from app.core.paths import ensure_storage_dirs
    from app.models.base import utc_now_iso
    from app.models.media import MediaItem

    storage = ensure_storage_dirs(test_settings.resolved_storage_dir)
    run_migrations(storage.db_file)
    db_mgr = DatabaseManager(storage.db_file)

    now = utc_now_iso()
    mid = str(uuid.uuid4())
    secret_src = (test_settings.project_root / "backend" / "app" / "main.py").resolve()
    with db_mgr.session_factory() as db:
        db.add(
            MediaItem(
                id=mid,
                source_type="local_path",
                file_path=str(secret_src),
                file_name="main.py",
                format="mp3",
                codec="mp3",
                bitrate_kbps=192,
                sample_rate=44100,
                channels=2,
                duration_sec=10.0,
                size_bytes=512,
                title="Secret",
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
        resp = tc.post("/api/v1/jobs/export-zip", json={"media_ids": [mid]})
        assert resp.status_code == 403
        assert resp.json()["error"]["code"] == "FORBIDDEN_PATH"


def test_rollback_ytdlp_rejects_malformed_marker(test_settings: Settings) -> None:
    import pytest

    from app.core.errors import AppError
    from app.core.paths import ensure_storage_dirs
    from app.services.updater import rollback_ytdlp

    storage = ensure_storage_dirs(test_settings.resolved_storage_dir)
    (storage.database / "ytdlp_prev_version.txt").write_text(
        "2026.01.01 @ https://evil.example/malicious.whl",
        encoding="utf-8",
    )
    with pytest.raises(AppError) as exc_info:
        rollback_ytdlp(test_settings)
    assert exc_info.value.code == "INVALID_VERSION_MARKER"
