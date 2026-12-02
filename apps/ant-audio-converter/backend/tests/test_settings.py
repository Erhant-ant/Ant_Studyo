from __future__ import annotations

import os
from pathlib import Path

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


def test_settings_defaults_patch_persist_and_reset(
    test_settings: Settings, tmp_path: Path
) -> None:
    app1 = create_app(test_settings)
    with TestClient(app1, base_url="http://127.0.0.1:8765") as tc1:
        tok = tc1.get("/api/v1/session").json()["token"]
        tc1.headers.update({"X-AAC-Token": tok})

        defaults = tc1.get("/api/v1/settings").json()
        assert defaults["language"] == "tr"
        assert defaults["default_format"] == "mp3"
        assert defaults["default_bitrate"] == 192
        assert defaults["concurrency"] == 2

        custom_dir = tmp_path / "custom_music"
        patch_resp = tc1.patch(
            "/api/v1/settings",
            json={
                "language": "en",
                "default_bitrate": 320,
                "concurrency": 4,
                "default_output_dir": str(custom_dir),
            },
        )
        assert patch_resp.status_code == 200
        patched = patch_resp.json()
        assert patched["language"] == "en"
        assert patched["default_bitrate"] == 320
        assert patched["concurrency"] == 4
        assert str(custom_dir.resolve()) in patched["allowed_output_dirs"]

    # New app instance on the same DB must observe persisted settings
    app2 = create_app(test_settings)
    with TestClient(app2, base_url="http://127.0.0.1:8765") as tc2:
        tok2 = tc2.get("/api/v1/session").json()["token"]
        tc2.headers.update({"X-AAC-Token": tok2})
        loaded = tc2.get("/api/v1/settings").json()
        assert loaded["language"] == "en"
        assert loaded["default_bitrate"] == 320
        assert loaded["concurrency"] == 4

        reset_resp = tc2.post("/api/v1/settings/reset")
        assert reset_resp.status_code == 200
        assert reset_resp.json()["language"] == "tr"
        assert reset_resp.json()["default_bitrate"] == 192


def test_settings_invalid_values_and_forbidden_dir(
    client: TestClient, test_settings: Settings
) -> None:
    bad_concurrency = client.patch("/api/v1/settings", json={"concurrency": 9})
    assert bad_concurrency.status_code == 422
    assert bad_concurrency.json()["error"]["code"] == "VALIDATION_ERROR"

    bad_bitrate = client.patch("/api/v1/settings", json={"default_bitrate": 999})
    assert bad_bitrate.status_code == 422

    # Forbidden system directory
    sys_root = os.environ.get("SystemRoot", r"C:\Windows")
    forbidden_sys = client.patch(
        "/api/v1/settings",
        json={"default_output_dir": str(Path(sys_root) / "TempTest")},
    )
    assert forbidden_sys.status_code == 403
    assert forbidden_sys.json()["error"]["code"] == "FORBIDDEN_OUTPUT_DIR"

    # Forbidden application source directory
    forbidden_src = client.patch(
        "/api/v1/settings",
        json={"default_output_dir": str(test_settings.project_root / "backend")},
    )
    assert forbidden_src.status_code == 403
    assert forbidden_src.json()["error"]["code"] == "FORBIDDEN_OUTPUT_DIR"
