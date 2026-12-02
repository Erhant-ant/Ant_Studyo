from __future__ import annotations

import base64
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from tests.conftest import SyntheticMedia


def _create_completed_media(
    client: TestClient, src_path: Path, title: str, artist: str
) -> dict:
    job = client.post(
        "/api/v1/jobs",
        json={
            "source": {"type": "local_path", "path": str(src_path)},
            "options": {"format": "mp3", "bitrate_mode": "cbr", "bitrate_kbps": 192},
            "metadata": {"title": title, "artist": artist, "album": "Test Album"},
        },
    ).json()
    deadline = time.monotonic() + 20.0
    while time.monotonic() < deadline:
        res = client.get(f"/api/v1/jobs/{job['id']}").json()
        if res["status"] == "completed":
            return client.get(f"/api/v1/library/{res['media_item_id']}").json()
        assert res["status"] not in ("failed", "cancelled", "interrupted"), res
        time.sleep(0.1)
    raise AssertionError("Job timed out")


@pytest.mark.ffmpeg
def test_library_search_range_streaming_metadata_rename_playlists_and_delete(
    client: TestClient,
    synthetic_media: SyntheticMedia,
) -> None:
    m1 = _create_completed_media(client, synthetic_media.sine_wav, "Gülümse", "Sezen")
    m2 = _create_completed_media(client, synthetic_media.sine_wav, "Çîroka Gelê", "Şêx Ûmer")

    # Search & facets
    search = client.get("/api/v1/library", params={"q": "Çîroka"}).json()
    assert search["total"] == 1
    assert search["items"][0]["id"] == m2["id"]

    facets = client.get("/api/v1/library/facets").json()
    assert "Sezen" in facets["artists"]
    assert "Test Album" in facets["albums"]

    # HTTP Range Request streaming with HMAC-signed URL (no X-AAC-Token header!)
    stream_url = m1["stream_url"]
    r_range = client.get(
        stream_url,
        headers={"X-AAC-Token": "", "Range": "bytes=0-1023"},
    )
    assert r_range.status_code == 206
    assert "content-range" in {k.lower() for k in r_range.headers}
    assert len(r_range.content) == 1024

    # Edit metadata + embed cover via base64
    cover_b64 = base64.b64encode(synthetic_media.cover_png.read_bytes()).decode("ascii")
    patch = client.patch(
        f"/api/v1/library/{m1['id']}/metadata",
        json={
            "title": "Gülümse (Yeni)",
            "is_favorite": True,
            "cover_base64": cover_b64,
        },
    )
    assert patch.status_code == 200
    updated_m1 = patch.json()
    assert updated_m1["title"] == "Gülümse (Yeni)"
    assert updated_m1["is_favorite"] is True
    assert updated_m1["has_cover"] is True
    assert updated_m1["cover_url"] is not None

    # Fetch extracted cover via signed cover URL
    cover_resp = client.get(updated_m1["cover_url"], headers={"X-AAC-Token": ""})
    assert cover_resp.status_code == 200
    assert cover_resp.headers["content-type"].startswith("image/")

    # Rename file safely
    rename_resp = client.patch(
        f"/api/v1/library/{m1['id']}/rename",
        json={"new_name": "Sezen - Gulumse Renamed"},
    )
    assert rename_resp.status_code == 200
    assert rename_resp.json()["file_name"] == "Sezen - Gulumse Renamed.mp3"
    assert Path(rename_resp.json()["file_path"]).is_file()

    # Playlists CRUD + items + reorder + M3U
    pl = client.post("/api/v1/playlists", json={"name": "Favoriler"}).json()
    assert pl["item_count"] == 0
    add_res = client.post(
        f"/api/v1/playlists/{pl['id']}/items",
        json={"media_ids": [m1["id"], m2["id"]]},
    )
    assert add_res.json()["added"] == 2

    reordered = client.post(
        f"/api/v1/playlists/{pl['id']}/reorder",
        json={"media_ids": [m2["id"], m1["id"]]},
    ).json()
    assert [i["id"] for i in reordered["items"]] == [m2["id"], m1["id"]]

    m3u_resp = client.get(f"/api/v1/playlists/{pl['id']}/m3u")
    assert m3u_resp.status_code == 200
    assert "#EXTM3U" in m3u_resp.text

    # Missing file on disk must NOT auto-delete DB row; marks file_missing=True
    m2_path = Path(m2["file_path"])
    m2_path.unlink()
    listed = client.get("/api/v1/library", params={"q": "Çîroka"}).json()
    assert listed["total"] == 1
    assert listed["items"][0]["file_missing"] is True

    # Permanent delete without confirm=true rejected; with confirm=true succeeds
    del_no_confirm = client.delete(
        f"/api/v1/library/{m1['id']}",
        params={"mode": "permanent", "confirm": "false"},
    )
    assert del_no_confirm.status_code == 422
    assert del_no_confirm.json()["error"]["code"] == "CONFIRM_REQUIRED"

    del_ok = client.delete(
        f"/api/v1/library/{m1['id']}",
        params={"mode": "permanent", "confirm": "true"},
    )
    assert del_ok.status_code == 200
    assert not Path(rename_resp.json()["file_path"]).exists()
