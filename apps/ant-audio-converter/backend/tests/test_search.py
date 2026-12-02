from __future__ import annotations

import uuid
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.database import DatabaseManager
from app.core.migrations import run_migrations
from app.core.paths import ensure_storage_dirs
from app.main import create_app
from app.models.base import utc_now_iso
from app.models.history import SearchHistory
from app.models.media import MediaItem
from app.schemas.search import YouTubeSearchRequest
from app.services.url_policy import build_suggest_url
from app.services.youtube_search import (
    RawSearchEntry,
    build_search_target,
    clear_suggest_cache,
    encode_youtube_sp,
    fetch_youtube_suggestions,
    parse_search_json,
)


def test_build_suggest_url_and_protobuf_sp_filters() -> None:
    url = build_suggest_url("  sezen   aksu ", lang="tr")
    assert url.startswith("https://suggestqueries.google.com/complete/search?")
    assert "hl=tr" in url

    default_req = YouTubeSearchRequest(query="lofi hip hop")
    assert encode_youtube_sp(default_req) == "EgIQAQ=="
    assert encode_youtube_sp(YouTubeSearchRequest(query="lofi", content_type="all")) == ""
    assert build_search_target(default_req) == "ytsearch18:lofi hip hop"

    adv_req = YouTubeSearchRequest(
        query="blender studio",
        content_type="video",
        sort_by="view_count",
        upload_date="week",
        duration="short",
        hd_only=True,
        subtitles_only=True,
        creative_commons_only=True,
    )
    sp = encode_youtube_sp(adv_req)
    assert sp
    target = build_search_target(adv_req)
    assert target.startswith("https://www.youtube.com/results?search_query=blender+studio&sp=")


def test_parse_search_json_excludes_live_and_parses_videos_and_playlists() -> None:
    payload = {
        "entries": [
            {
                "id": "live1234567",
                "title": "Live Stream",
                "live_status": "is_live",
                "is_live": True,
            },
            {
                "id": "aqz-KE-bpKQ",
                "title": "Big Buck Bunny 60fps 4K",
                "channel": "Blender Foundation",
                "duration": 634,
                "view_count": 12500000,
                "thumbnails": [{"url": "https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg"}],
            },
            {
                "id": "aqz-KE-bpKQ",
                "title": "Duplicate entry should skip",
            },
            {
                "id": "PL1234567890ABCDEF",
                "title": "Open Movies Playlist",
                "uploader": "Blender",
                "ie_key": "YoutubeTab",
                "thumbnails": [{"url": "https://i.ytimg.com/vi/WhWc3b3KhnY/mqdefault.jpg"}],
            },
        ]
    }
    res_all = parse_search_json(payload, live_exclude=True, limit=10, content_type="all")
    assert [r.id for r in res_all] == ["aqz-KE-bpKQ", "PL1234567890ABCDEF"]
    assert res_all[0].kind == "video"
    assert res_all[1].kind == "playlist"
    assert res_all[1].proxy_video_id == "WhWc3b3KhnY"

    res_vid = parse_search_json(payload, live_exclude=True, limit=10, content_type="video")
    assert [r.id for r in res_vid] == ["aqz-KE-bpKQ"]


def test_suggest_history_library_and_offline_fallback(test_settings: Settings) -> None:
    storage = ensure_storage_dirs(test_settings.resolved_storage_dir)
    run_migrations(storage.db_file)
    db_mgr = DatabaseManager(storage.db_file)
    now = utc_now_iso()
    with db_mgr.session_factory() as db:
        db.add(
            SearchHistory(
                id=str(uuid.uuid4()),
                query="sezen aksu firuze",
                filters_json="{}",
                result_count=12,
                created_at=now,
            )
        )
        db.add(
            MediaItem(
                id=str(uuid.uuid4()),
                source_type="url",
                file_path=str(test_settings.effective_default_output_dir / "sezen.mp3"),
                file_name="sezen.mp3",
                format="mp3",
                codec="mp3",
                title="Sezen Aksu - Gülümse",
                artist="Sezen Aksu",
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

        # Offline word prediction returns history + library seamlessly
        r_off = tc.get("/api/v1/search/suggest", params={"q": "sezen", "online": "false"})
        assert r_off.status_code == 200
        data_off = r_off.json()
        assert data_off["online_used"] is False
        texts = [s["text"] for s in data_off["suggestions"]]
        assert "sezen aksu firuze" in texts
        assert "Sezen Aksu - Gülümse" in texts

        # Online suggestion network failure degrades gracefully to local suggestions
        with patch("app.services.youtube_search.fetch_youtube_suggestions", return_value=[]):
            r_fail = tc.get("/api/v1/search/suggest", params={"q": "sezen", "online": "true"})
            assert r_fail.status_code == 200
            assert r_fail.json()["online_used"] is False
            assert len(r_fail.json()["suggestions"]) >= 2


def test_search_history_downloaded_badge_and_thumbnail_security(
    test_settings: Settings, tmp_path: Path
) -> None:
    storage = ensure_storage_dirs(test_settings.resolved_storage_dir)
    run_migrations(storage.db_file)
    db_mgr = DatabaseManager(storage.db_file)
    now = utc_now_iso()

    downloaded_file = test_settings.effective_default_output_dir / "spring.mp3"
    downloaded_file.parent.mkdir(parents=True, exist_ok=True)
    downloaded_file.write_bytes(b"ID3test")

    # Place cached thumbnail JPEG cleanly to test signed serving without network
    cached_thumb = storage.thumbnails / "WhWc3b3KhnY.jpg"
    cached_thumb.write_bytes(b"\xff\xd8\xff\xe0TESTJPEG")

    with db_mgr.session_factory() as db:
        db.add(
            MediaItem(
                id=str(uuid.uuid4()),
                video_id="WhWc3b3KhnY",
                source_type="url",
                file_path=str(downloaded_file),
                file_name=downloaded_file.name,
                format="mp3",
                codec="mp3",
                title="Spring",
                created_at=now,
                updated_at=now,
            )
        )
        db.commit()
    db_mgr.dispose()

    fake_entries = [
        RawSearchEntry(
            kind="video",
            id="WhWc3b3KhnY",
            title="Spring - Blender Open Movie",
            channel="Blender Studio",
            duration_sec=465.0,
            view_count=11000000,
            upload_date="20190404",
            canonical_url="https://www.youtube.com/watch?v=WhWc3b3KhnY",
            thumbnail_url="https://i.ytimg.com/vi/WhWc3b3KhnY/hqdefault.jpg",
            proxy_video_id="WhWc3b3KhnY",
        )
    ]

    app = create_app(test_settings)
    with TestClient(app, base_url="http://127.0.0.1:8765") as tc:
        tok = tc.get("/api/v1/session").json()["token"]
        tc.headers.update({"X-AAC-Token": tok})

        with patch("app.services.youtube_search.search_youtube", return_value=fake_entries):
            sr = tc.post(
                "/api/v1/search",
                json={"query": "blender spring", "sort_by": "view_count"},
            )
        assert sr.status_code == 200
        body = sr.json()
        assert body["total"] == 1
        item = body["results"][0]
        assert item["already_downloaded"] is True
        assert item["downloaded_formats"] == ["mp3"]
        proxy_url = item["thumbnail_proxy_url"]
        assert proxy_url.startswith("/api/v1/search/thumbnail/WhWc3b3KhnY?exp=")

        # Signed proxy URL serves thumbnail without X-AAC-Token header (CSP safe)
        thumb_resp = tc.get(proxy_url, headers={"X-AAC-Token": ""})
        assert thumb_resp.status_code == 200
        assert thumb_resp.headers["content-type"] == "image/jpeg"

        # Tampered/bad video ID rejected cleanly
        bad_thumb = tc.get("/api/v1/search/thumbnail/invalid_id")
        assert bad_thumb.status_code == 422

        # History persistence, single delete, and clear
        hist = tc.get("/api/v1/search/history").json()
        assert len(hist) == 1
        assert hist[0]["query"] == "blender spring"
        del_one = tc.delete(f"/api/v1/search/history/{hist[0]['id']}")
        assert del_one.status_code == 200
        assert tc.get("/api/v1/search/history").json() == []


def test_suggest_turkish_folding_multitoken_and_cache(test_settings: Settings) -> None:
    storage = ensure_storage_dirs(test_settings.resolved_storage_dir)
    run_migrations(storage.db_file)
    db_mgr = DatabaseManager(storage.db_file)
    now = utc_now_iso()
    with db_mgr.session_factory() as db:
        for i in range(6):
            db.add(
                SearchHistory(
                    id=str(uuid.uuid4()),
                    query=f"Ahmet Kaya Şarkıları Vol {i}",
                    filters_json="{}",
                    result_count=5,
                    created_at=now,
                )
            )
        db.commit()
    db_mgr.dispose()

    app = create_app(test_settings)
    with TestClient(app, base_url="http://127.0.0.1:8765") as tc:
        tok = tc.get("/api/v1/session").json()["token"]
        tc.headers.update({"X-AAC-Token": tok})

        # Diacritic folding + reversed token order matches local history when offline
        r_fold = tc.get(
            "/api/v1/search/suggest",
            params={"q": "kaya ahmet sarki", "online": "false", "limit": 6},
        )
        assert r_fold.status_code == 200
        texts = [s["text"] for s in r_fold.json()["suggestions"]]
        assert "Ahmet Kaya Şarkıları Vol 0" in texts

        # Online mode reserves slots for YouTube predictions even with 6 local history matches
        with patch(
            "app.services.youtube_search.fetch_youtube_suggestions",
            return_value=["ahmet kaya kum gibi", "ahmet kaya geçmedi yare sözümüz"],
        ):
            r_mix = tc.get(
                "/api/v1/search/suggest",
                params={"q": "ahmet kaya", "online": "true", "limit": 6},
            )
            assert r_mix.status_code == 200
            mix_sources = {s["text"]: s["source"] for s in r_mix.json()["suggestions"]}
            assert mix_sources.get("ahmet kaya kum gibi") == "youtube"
            assert mix_sources.get("ahmet kaya geçmedi yare sözümüz") == "youtube"

    # TTL cache test for fetch_youtube_suggestions
    clear_suggest_cache()
    calls = 0

    class _FakeResp:
        status_code = 200

        def json(self) -> list:
            return ["ahmet kaya", ["ahmet kaya kum gibi", "ahmet kaya canlı"]]

    def _fake_get(*args, **kwargs):
        nonlocal calls
        calls += 1
        return _FakeResp()

    with patch("app.services.youtube_search.httpx.Client.get", side_effect=_fake_get):
        first = fetch_youtube_suggestions("  Ahmet   Kaya ", lang="tr", limit=5)
        second = fetch_youtube_suggestions("ahmet kaya", lang="tr", limit=5)
    assert calls == 1
    assert first == ["ahmet kaya kum gibi", "ahmet kaya canlı"]
    assert second == first
