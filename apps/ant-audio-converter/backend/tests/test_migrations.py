from __future__ import annotations

import sqlite3
from pathlib import Path

import pytest

from app.core.migrations import CURRENT_SCHEMA_VERSION, run_migrations


def test_migrations_schema_fk_indexes_and_idempotency(tmp_path: Path) -> None:
    db_file = tmp_path / "test.db"
    ver = run_migrations(db_file)
    assert ver == CURRENT_SCHEMA_VERSION

    # Re-run must be idempotent
    ver2 = run_migrations(db_file)
    assert ver2 == CURRENT_SCHEMA_VERSION

    conn = sqlite3.connect(str(db_file))
    try:
        conn.execute("PRAGMA foreign_keys = ON;")
        integrity = conn.execute("PRAGMA integrity_check;").fetchone()[0]
        assert integrity == "ok"

        tables = {
            row[0]
            for row in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table';"
            ).fetchall()
        }
        expected_tables = {
            "jobs",
            "media_items",
            "playlists",
            "playlist_items",
            "conversion_profiles",
            "download_history",
            "usb_transfer_history",
            "settings",
        }
        assert expected_tables.issubset(tables)

        indexes = {
            row[0]
            for row in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='index';"
            ).fetchall()
        }
        for idx in (
            "idx_jobs_status",
            "idx_jobs_position",
            "idx_jobs_batch_id",
            "idx_jobs_video_id",
            "idx_media_items_video_id",
            "idx_media_items_title",
            "idx_media_items_artist",
            "idx_media_items_album",
            "idx_media_items_created_at",
            "idx_media_items_sha256",
            "idx_playlist_items_pos",
            "idx_download_history_video_id",
            "idx_download_history_created_at",
            "idx_usb_transfer_history_transfer_id",
            "idx_usb_transfer_history_created_at",
        ):
            assert idx in indexes

        # Verify FK constraint rejects orphan playlist_item
        with pytest.raises(sqlite3.IntegrityError):
            conn.execute(
                """
                INSERT INTO playlist_items (id, playlist_id, media_item_id, position, added_at)
                VALUES ('pi1', 'missing-playlist', 'missing-media', 0, '2026-01-01T00:00:00Z');
                """
            )
    finally:
        conn.close()
