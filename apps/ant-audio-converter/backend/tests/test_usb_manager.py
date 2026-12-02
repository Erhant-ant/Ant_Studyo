from __future__ import annotations

import shutil
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.services.usb_manager import UsbDriveInfo
from tests.conftest import SyntheticMedia


def _make_media(client: TestClient, src: Path, title: str, artist: str) -> dict:
    job = client.post(
        "/api/v1/jobs",
        json={
            "source": {"type": "local_path", "path": str(src)},
            "options": {"format": "mp3", "bitrate_mode": "cbr", "bitrate_kbps": 192},
            "metadata": {"title": title, "artist": artist, "album": "Arşiv"},
        },
    ).json()
    deadline = time.monotonic() + 20.0
    while time.monotonic() < deadline:
        res = client.get(f"/api/v1/jobs/{job['id']}").json()
        if res["status"] == "completed":
            return client.get(f"/api/v1/library/{res['media_item_id']}").json()
        time.sleep(0.1)
    raise AssertionError("Job timed out")


@pytest.mark.ffmpeg
def test_usb_drive_listing_transfer_checksum_skip_and_disconnect(
    test_settings: Settings,
    synthetic_media: SyntheticMedia,
    tmp_path: Path,
) -> None:
    usb_root = tmp_path / "mock_usb_E"
    usb_root.mkdir(parents=True, exist_ok=True)
    # Pre-existing user file on USB must NEVER be deleted
    existing_user_file = usb_root / "my_docs.txt"
    existing_user_file.write_text("keep me", encoding="utf-8")

    mock_drives = [
        UsbDriveInfo(
            drive_letter="E:",
            label="CAR_MUSIC",
            total_bytes=16 * 1024 * 1024 * 1024,
            used_bytes=1024 * 1024,
            free_bytes=8 * 1024 * 1024 * 1024,
            filesystem="FAT32",
            accessible=True,
            root_path=usb_root,
        )
    ]

    app = create_app(test_settings)
    with TestClient(app, base_url="http://127.0.0.1:8765") as tc:
        app.state.usb_drive_provider = lambda: mock_drives
        tok = tc.get("/api/v1/session").json()["token"]
        tc.headers.update({"X-AAC-Token": tok})

        drives_resp = tc.get("/api/v1/usb/drives")
        assert drives_resp.status_code == 200
        assert drives_resp.json()[0]["drive_letter"] == "E:"
        assert drives_resp.json()[0]["is_fat32"] is True

        m1 = _make_media(tc, synthetic_media.sine_wav, "Çîrok", "Şêx Ûmer")
        lib_file = Path(m1["file_path"])
        assert lib_file.is_file()

        # Transfer with artist folder, numbering, ASCII filenames, M3U, checksum verification
        tr1 = tc.post(
            "/api/v1/usb/transfer",
            json={
                "drive_letter": "E:",
                "media_ids": [m1["id"]],
                "folder_mode": "artist",
                "number_tracks": True,
                "duplicate_behavior": "skip",
                "ascii_filenames": True,
                "create_m3u": True,
                "verify_checksum": True,
            },
        )
        assert tr1.status_code == 200
        data1 = tr1.json()
        assert data1["copied_count"] == 1
        assert data1["failed_count"] == 0
        assert data1["results"][0]["verified"] is True
        assert data1["results"][0]["checksum"] == m1["sha256"]
        target_p = Path(data1["results"][0]["target_path"])
        assert target_p.is_file()
        assert "Sex Umer" in str(target_p)
        assert Path(data1["m3u_path"]).is_file()
        assert lib_file.is_file()  # Original never moved/deleted
        assert existing_user_file.read_text(encoding="utf-8") == "keep me"

        # Repeat transfer with skip -> skipped_count == 1
        tr2 = tc.post(
            "/api/v1/usb/transfer",
            json={
                "drive_letter": "E:",
                "media_ids": [m1["id"]],
                "folder_mode": "artist",
                "number_tracks": True,
                "duplicate_behavior": "skip",
                "ascii_filenames": True,
            },
        )
        assert tr2.status_code == 200
        assert tr2.json()["skipped_count"] == 1

        # Overwrite without confirm_overwrite=true is rejected
        tr_overwrite_reject = tc.post(
            "/api/v1/usb/transfer",
            json={
                "drive_letter": "E:",
                "media_ids": [m1["id"]],
                "duplicate_behavior": "overwrite",
                "confirm_overwrite": False,
            },
        )
        assert tr_overwrite_reject.status_code == 422

        # Insufficient free space check
        mock_drives[0] = UsbDriveInfo(
            drive_letter="E:",
            label="CAR_MUSIC",
            total_bytes=10_000_000,
            used_bytes=9_900_000,
            free_bytes=100_000,
            filesystem="FAT32",
            accessible=True,
            root_path=usb_root,
        )
        tr_full = tc.post(
            "/api/v1/usb/transfer",
            json={"drive_letter": "E:", "media_ids": [m1["id"]]},
        )
        assert tr_full.status_code == 507
        assert tr_full.json()["error"]["code"] == "USB_DISK_FULL"

        # Mid-transfer USB disconnect simulation (OSError on copy)
        mock_drives[0] = UsbDriveInfo(
            drive_letter="E:",
            label="CAR_MUSIC",
            total_bytes=16 * 1024 * 1024 * 1024,
            used_bytes=1024,
            free_bytes=8 * 1024 * 1024 * 1024,
            filesystem="FAT32",
            accessible=True,
            root_path=usb_root,
        )
        from app.services import usb_manager

        orig_copy = usb_manager._copy_file_verified

        def _failing_copy(*_args, **_kwargs):
            raise OSError("Device was removed")

        usb_manager._copy_file_verified = _failing_copy
        try:
            tr_disc = tc.post(
                "/api/v1/usb/transfer",
                json={
                    "drive_letter": "E:",
                    "media_ids": [m1["id"]],
                    "folder_mode": "root",
                    "duplicate_behavior": "rename",
                },
            )
            assert tr_disc.status_code == 200
            assert tr_disc.json()["failed_count"] == 1
            assert tr_disc.json()["results"][0]["error_code"] == "USB_DISCONNECTED"
        finally:
            usb_manager._copy_file_verified = orig_copy

        # History endpoint lists transfers
        hist = tc.get("/api/v1/usb/transfers").json()
        assert hist["total"] >= 3
        shutil.rmtree(usb_root, ignore_errors=True)
