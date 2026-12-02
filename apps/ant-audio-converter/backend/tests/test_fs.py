from __future__ import annotations

import os
from pathlib import Path

from fastapi.testclient import TestClient

from app.core.config import Settings


def test_fs_roots_and_browse(client: TestClient, tmp_path: Path) -> None:
    roots = client.get("/api/v1/fs/roots")
    assert roots.status_code == 200
    assert any(r["kind"] == "output" for r in roots.json())

    sub = tmp_path / "output" / "SubFolder"
    sub.mkdir(parents=True, exist_ok=True)
    browse = client.get("/api/v1/fs/browse")
    assert browse.status_code == 200
    names = [d["name"] for d in browse.json()["directories"]]
    assert "SubFolder" in names


def test_fs_browse_blocks_traversal_and_forbidden_dirs(
    client: TestClient, test_settings: Settings, tmp_path: Path
) -> None:
    traversal = client.get("/api/v1/fs/browse", params={"path": str(tmp_path / ".." / "output")})
    assert traversal.status_code == 422
    assert traversal.json()["error"]["code"] == "INVALID_PATH"

    sys_root = os.environ.get("SystemRoot", r"C:\Windows")
    win_resp = client.get("/api/v1/fs/browse", params={"path": sys_root})
    assert win_resp.status_code == 403
    assert win_resp.json()["error"]["code"] == "FORBIDDEN_DIR"

    backend_resp = client.get(
        "/api/v1/fs/browse", params={"path": str(test_settings.project_root / "backend")}
    )
    assert backend_resp.status_code == 403


def test_fs_mkdir_creates_folder_and_blocks_forbidden_parents(
    client: TestClient, test_settings: Settings, tmp_path: Path
) -> None:
    parent = tmp_path / "output"
    parent.mkdir(parents=True, exist_ok=True)

    ok_resp = client.post(
        "/api/v1/fs/mkdir",
        json={"parent_path": str(parent), "name": "Kürtçe & Türkçe Şarkılar"},
    )
    assert ok_resp.status_code == 200
    created_path = Path(ok_resp.json()["current_path"])
    assert created_path.is_dir()
    assert created_path.parent == parent.resolve()

    bad_resp = client.post(
        "/api/v1/fs/mkdir",
        json={"parent_path": str(test_settings.project_root / "backend"), "name": "hack"},
    )
    assert bad_resp.status_code == 403
    assert bad_resp.json()["error"]["code"] == "FORBIDDEN_OUTPUT_DIR"


def test_is_forbidden_path_blocks_system_drive_root(test_settings: Settings) -> None:
    from app.core.paths import is_forbidden_path

    if os.name == "nt":
        sys_drive = os.environ.get("SystemDrive", "C:") + "\\"
        assert is_forbidden_path(Path(sys_drive), test_settings.project_root) is True
    else:
        assert is_forbidden_path(Path("/"), test_settings.project_root) is True
