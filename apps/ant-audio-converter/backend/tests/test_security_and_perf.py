from __future__ import annotations

import time
import uuid
from pathlib import Path

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.database import DatabaseManager
from app.core.migrations import run_migrations
from app.core.paths import ensure_storage_dirs
from app.main import create_app
from app.models.base import utc_now_iso
from app.models.media import MediaItem


def test_upload_size_limit_and_path_traversal_guards(tmp_path: Path) -> None:
    project_root = Path(__file__).resolve().parents[2]
    cfg = Settings(
        project_root=project_root,
        storage_dir=tmp_path / "storage",
        default_output_dir_override=tmp_path / "output",
        max_upload_mb=1,  # 1 MB limit for test
    )
    app = create_app(cfg)
    with TestClient(app, base_url="http://127.0.0.1:8765") as tc:
        tok = tc.get("/api/v1/session").json()["token"]
        tc.headers.update({"X-AAC-Token": tok})

        # Exceeds 1 MB upload limit -> 413 FILE_TOO_LARGE
        oversize_payload = b"0" * (1024 * 1024 + 64)
        up = tc.post(
            "/api/v1/media/upload",
            content=oversize_payload,
            headers={"Content-Type": "application/octet-stream", "X-Filename": "big.mp3"},
        )
        assert up.status_code == 413
        assert up.json()["error"]["code"] == "FILE_TOO_LARGE"

        # Path traversal in local_path job
        trav = tc.post(
            "/api/v1/jobs",
            json={"source": {"type": "local_path", "path": str(tmp_path / ".." / "secret.mp3")}},
        )
        assert trav.status_code == 422

        # Command injection string in URL must fail validation safely without hitting network
        from app.services.url_policy import validate_url

        canon = validate_url("https://www.youtube.com/watch?v=aqz-KE-bpKQ&x=$(calc)|whoami")
        assert canon.canonical_url == "https://www.youtube.com/watch?v=aqz-KE-bpKQ"

        inj_v = tc.post(
            "/api/v1/media/analyze",
            json={"url": "https://www.youtube.com/watch?v=$(calc.exe)"},
        )
        assert inj_v.status_code == 422


def test_library_pagination_performance_on_500_items(test_settings: Settings) -> None:
    storage = ensure_storage_dirs(test_settings.resolved_storage_dir)
    run_migrations(storage.db_file)
    db_mgr = DatabaseManager(storage.db_file)

    now = utc_now_iso()
    rows = [
        MediaItem(
            id=str(uuid.uuid4()),
            source_type="local_path",
            file_path=str(test_settings.effective_default_output_dir / f"track_{i:04d}.mp3"),
            file_name=f"track_{i:04d}.mp3",
            format="mp3",
            codec="mp3",
            bitrate_kbps=192,
            sample_rate=44100,
            channels=2,
            duration_sec=180.0,
            size_bytes=4_320_000,
            title=f"Track {i:04d}",
            artist=f"Artist {i % 25}",
            album=f"Album {i % 10}",
            has_cover=0,
            is_favorite=1 if i % 5 == 0 else 0,
            file_missing=1,
            created_at=now,
            updated_at=now,
        )
        for i in range(500)
    ]
    with db_mgr.session_factory() as db:
        db.add_all(rows)
        db.commit()
    db_mgr.dispose()

    app = create_app(test_settings)
    with TestClient(app, base_url="http://127.0.0.1:8765") as tc:
        tok = tc.get("/api/v1/session").json()["token"]
        tc.headers.update({"X-AAC-Token": tok})

        t0 = time.perf_counter()
        page_resp = tc.get("/api/v1/library", params={"page": 3, "page_size": 50})
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        assert page_resp.status_code == 200
        data = page_resp.json()
        assert data["total"] == 500
        assert len(data["items"]) == 50
        assert elapsed_ms < 500.0
