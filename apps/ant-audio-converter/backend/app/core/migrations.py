from __future__ import annotations

import json
import sqlite3
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.paths import default_output_dir

CURRENT_SCHEMA_VERSION = 2

V1_SQL = """
CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    batch_id TEXT,
    source_type TEXT NOT NULL CHECK (source_type IN ('url', 'upload', 'local_path')),
    source_url TEXT,
    source_path TEXT,
    video_id TEXT,
    title TEXT,
    status TEXT NOT NULL CHECK (
        status IN (
            'pending', 'analyzing', 'downloading', 'converting',
            'writing_metadata', 'verifying', 'completed',
            'failed', 'cancelled', 'interrupted'
        )
    ),
    stage TEXT NOT NULL,
    position INTEGER NOT NULL DEFAULT 0,
    options_json TEXT NOT NULL,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    output_dir TEXT NOT NULL,
    filename_template TEXT NOT NULL,
    duplicate_behavior TEXT NOT NULL CHECK (duplicate_behavior IN ('rename', 'skip', 'overwrite')),
    progress REAL NOT NULL DEFAULT 0.0,
    downloaded_bytes INTEGER NOT NULL DEFAULT 0,
    total_bytes INTEGER,
    speed_bps REAL,
    eta_sec INTEGER,
    warnings_json TEXT NOT NULL DEFAULT '[]',
    error_code TEXT,
    error_message TEXT,
    attempts INTEGER NOT NULL DEFAULT 0,
    media_item_id TEXT REFERENCES media_items(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    started_at TEXT,
    finished_at TEXT,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_position ON jobs(position);
CREATE INDEX IF NOT EXISTS idx_jobs_batch_id ON jobs(batch_id);
CREATE INDEX IF NOT EXISTS idx_jobs_video_id ON jobs(video_id);

CREATE TABLE IF NOT EXISTS media_items (
    id TEXT PRIMARY KEY,
    job_id TEXT REFERENCES jobs(id) ON DELETE SET NULL,
    video_id TEXT,
    source_type TEXT NOT NULL CHECK (source_type IN ('url', 'upload', 'local_path')),
    source_url TEXT,
    file_path TEXT NOT NULL UNIQUE,
    file_name TEXT NOT NULL,
    format TEXT NOT NULL,
    codec TEXT NOT NULL,
    bitrate_kbps INTEGER,
    sample_rate INTEGER,
    channels INTEGER,
    duration_sec REAL,
    size_bytes INTEGER NOT NULL DEFAULT 0,
    title TEXT NOT NULL,
    artist TEXT,
    album TEXT,
    album_artist TEXT,
    track_number INTEGER,
    year INTEGER,
    genre TEXT,
    has_cover INTEGER NOT NULL DEFAULT 0,
    is_favorite INTEGER NOT NULL DEFAULT 0,
    sha256 TEXT,
    file_missing INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_media_items_video_id ON media_items(video_id);
CREATE INDEX IF NOT EXISTS idx_media_items_title ON media_items(title);
CREATE INDEX IF NOT EXISTS idx_media_items_artist ON media_items(artist);
CREATE INDEX IF NOT EXISTS idx_media_items_album ON media_items(album);
CREATE INDEX IF NOT EXISTS idx_media_items_created_at ON media_items(created_at);
CREATE INDEX IF NOT EXISTS idx_media_items_sha256 ON media_items(sha256);

CREATE TABLE IF NOT EXISTS playlists (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    source_url TEXT,
    is_system INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS playlist_items (
    id TEXT PRIMARY KEY,
    playlist_id TEXT NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
    media_item_id TEXT NOT NULL REFERENCES media_items(id) ON DELETE CASCADE,
    position INTEGER NOT NULL DEFAULT 0,
    added_at TEXT NOT NULL,
    UNIQUE(playlist_id, media_item_id)
);

CREATE INDEX IF NOT EXISTS idx_playlist_items_pos ON playlist_items(playlist_id, position);

CREATE TABLE IF NOT EXISTS conversion_profiles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    format TEXT NOT NULL,
    bitrate_mode TEXT NOT NULL CHECK (bitrate_mode IN ('cbr', 'vbr', 'lossless')),
    bitrate_kbps INTEGER,
    vbr_quality INTEGER,
    sample_rate INTEGER,
    channels INTEGER,
    normalize INTEGER NOT NULL DEFAULT 0,
    car_mode INTEGER NOT NULL DEFAULT 0,
    id3v1 INTEGER NOT NULL DEFAULT 0,
    embed_cover INTEGER NOT NULL DEFAULT 1,
    ascii_filenames INTEGER NOT NULL DEFAULT 0,
    is_builtin INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS download_history (
    id TEXT PRIMARY KEY,
    job_id TEXT REFERENCES jobs(id) ON DELETE SET NULL,
    media_item_id TEXT REFERENCES media_items(id) ON DELETE SET NULL,
    video_id TEXT,
    source_type TEXT NOT NULL,
    source_url TEXT,
    title TEXT,
    status TEXT NOT NULL,
    format TEXT NOT NULL,
    bitrate_kbps INTEGER,
    output_path TEXT,
    error_code TEXT,
    error_message TEXT,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_download_history_video_id ON download_history(video_id);
CREATE INDEX IF NOT EXISTS idx_download_history_created_at ON download_history(created_at);

CREATE TABLE IF NOT EXISTS usb_transfer_history (
    id TEXT PRIMARY KEY,
    transfer_id TEXT NOT NULL,
    media_item_id TEXT REFERENCES media_items(id) ON DELETE SET NULL,
    drive_letter TEXT NOT NULL,
    drive_label TEXT,
    target_path TEXT NOT NULL,
    file_size_bytes INTEGER NOT NULL DEFAULT 0,
    checksum TEXT,
    verified INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL,
    error_message TEXT,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_usb_transfer_history_transfer_id
    ON usb_transfer_history(transfer_id);
CREATE INDEX IF NOT EXISTS idx_usb_transfer_history_created_at
    ON usb_transfer_history(created_at);

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
"""

V2_SQL = """
CREATE TABLE IF NOT EXISTS search_history (
    id TEXT PRIMARY KEY,
    query TEXT NOT NULL,
    filters_json TEXT NOT NULL DEFAULT '{}',
    result_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_search_history_query ON search_history(query);
CREATE INDEX IF NOT EXISTS idx_search_history_created_at ON search_history(created_at);
"""

MIGRATIONS: list[tuple[int, str]] = [
    (1, V1_SQL),
    (2, V2_SQL),
]


def _utc_now_iso() -> str:
    return datetime.now(UTC).isoformat()


def run_migrations(db_path: Path) -> int:
    """Apply pending SQLite migrations using PRAGMA user_version."""
    conn = sqlite3.connect(str(db_path), timeout=30)
    try:
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.execute("PRAGMA journal_mode = WAL;")
        conn.execute("PRAGMA busy_timeout = 5000;")
        current_version = int(conn.execute("PRAGMA user_version;").fetchone()[0])

        for version, ddl in MIGRATIONS:
            if version > current_version:
                with conn:
                    conn.executescript(ddl)
                    conn.execute(f"PRAGMA user_version = {int(version)};")
                current_version = version

        return current_version
    finally:
        conn.close()


def default_settings_dict(default_dir: Path | None = None) -> dict[str, object]:
    resolved_output = str((default_dir or default_output_dir()).resolve())
    return {
        "language": "tr",
        "theme": "dark",
        "default_format": "mp3",
        "default_bitrate": 192,
        "default_output_dir": resolved_output,
        "allowed_output_dirs": [resolved_output],
        "concurrency": 2,
        "filename_template": "artist_title",
        "embed_cover": True,
        "write_metadata": True,
        "normalize": False,
        "car_mode": False,
        "notify_on_complete": True,
        "auto_clean_temp": True,
        "duplicate_behavior": "rename",
        "history_retention_days": 90,
        "parse_artist_from_title": True,
        "ascii_filenames": False,
    }


BUILTIN_PROFILES: list[dict[str, object]] = [
    {
        "id": "mp3-64",
        "name": "MP3 64 kbps",
        "description": "Düşük boyutlu konuşma ve podcast profili",
        "format": "mp3",
        "bitrate_mode": "cbr",
        "bitrate_kbps": 64,
        "vbr_quality": None,
        "sample_rate": None,
        "channels": None,
        "normalize": 0,
        "car_mode": 0,
        "id3v1": 0,
        "embed_cover": 1,
        "ascii_filenames": 0,
    },
    {
        "id": "mp3-96",
        "name": "MP3 96 kbps",
        "description": "Ekonomik ses profili",
        "format": "mp3",
        "bitrate_mode": "cbr",
        "bitrate_kbps": 96,
        "vbr_quality": None,
        "sample_rate": None,
        "channels": None,
        "normalize": 0,
        "car_mode": 0,
        "id3v1": 0,
        "embed_cover": 1,
        "ascii_filenames": 0,
    },
    {
        "id": "mp3-128",
        "name": "MP3 128 kbps",
        "description": "Standart taşınabilir kalite",
        "format": "mp3",
        "bitrate_mode": "cbr",
        "bitrate_kbps": 128,
        "vbr_quality": None,
        "sample_rate": None,
        "channels": None,
        "normalize": 0,
        "car_mode": 0,
        "id3v1": 0,
        "embed_cover": 1,
        "ascii_filenames": 0,
    },
    {
        "id": "mp3-192",
        "name": "MP3 192 kbps",
        "description": "Varsayılan yüksek kaliteli MP3 profili",
        "format": "mp3",
        "bitrate_mode": "cbr",
        "bitrate_kbps": 192,
        "vbr_quality": None,
        "sample_rate": None,
        "channels": None,
        "normalize": 0,
        "car_mode": 0,
        "id3v1": 0,
        "embed_cover": 1,
        "ascii_filenames": 0,
    },
    {
        "id": "mp3-256",
        "name": "MP3 256 kbps",
        "description": "Yüksek sadakatli müzik profili",
        "format": "mp3",
        "bitrate_mode": "cbr",
        "bitrate_kbps": 256,
        "vbr_quality": None,
        "sample_rate": None,
        "channels": None,
        "normalize": 0,
        "car_mode": 0,
        "id3v1": 0,
        "embed_cover": 1,
        "ascii_filenames": 0,
    },
    {
        "id": "mp3-320",
        "name": "MP3 320 kbps",
        "description": "Maksimum CBR MP3 profili",
        "format": "mp3",
        "bitrate_mode": "cbr",
        "bitrate_kbps": 320,
        "vbr_quality": None,
        "sample_rate": None,
        "channels": None,
        "normalize": 0,
        "car_mode": 0,
        "id3v1": 0,
        "embed_cover": 1,
        "ascii_filenames": 0,
    },
    {
        "id": "mp3-vbr-v2",
        "name": "MP3 VBR (V2)",
        "description": "Değişken bit hızlı LAME V2 profili",
        "format": "mp3",
        "bitrate_mode": "vbr",
        "bitrate_kbps": None,
        "vbr_quality": 2,
        "sample_rate": None,
        "channels": None,
        "normalize": 0,
        "car_mode": 0,
        "id3v1": 0,
        "embed_cover": 1,
        "ascii_filenames": 0,
    },
    {
        "id": "car-audio",
        "name": "Car Audio Compatibility",
        "description": "Araç teypleri ve USB oynatıcılar için 44.1 kHz Stereo CBR MP3 + ID3v2.3",
        "format": "mp3",
        "bitrate_mode": "cbr",
        "bitrate_kbps": 192,
        "vbr_quality": None,
        "sample_rate": 44100,
        "channels": 2,
        "normalize": 0,
        "car_mode": 1,
        "id3v1": 1,
        "embed_cover": 1,
        "ascii_filenames": 0,
    },
    {
        "id": "wav-pcm",
        "name": "WAV PCM 16-bit",
        "description": "Sıkıştırmasız stüdyo WAV",
        "format": "wav",
        "bitrate_mode": "lossless",
        "bitrate_kbps": None,
        "vbr_quality": None,
        "sample_rate": 44100,
        "channels": 2,
        "normalize": 0,
        "car_mode": 0,
        "id3v1": 0,
        "embed_cover": 0,
        "ascii_filenames": 0,
    },
    {
        "id": "flac-lossless",
        "name": "FLAC Lossless",
        "description": "Kayıpsız arşiv formatı",
        "format": "flac",
        "bitrate_mode": "lossless",
        "bitrate_kbps": None,
        "vbr_quality": None,
        "sample_rate": None,
        "channels": None,
        "normalize": 0,
        "car_mode": 0,
        "id3v1": 0,
        "embed_cover": 1,
        "ascii_filenames": 0,
    },
    {
        "id": "m4a-256",
        "name": "M4A AAC 256 kbps",
        "description": "Modern Apple/AAC kapsayıcısı",
        "format": "m4a",
        "bitrate_mode": "cbr",
        "bitrate_kbps": 256,
        "vbr_quality": None,
        "sample_rate": None,
        "channels": None,
        "normalize": 0,
        "car_mode": 0,
        "id3v1": 0,
        "embed_cover": 1,
        "ascii_filenames": 0,
    },
    {
        "id": "aac-256",
        "name": "AAC 256 kbps",
        "description": "Ham ADTS AAC ses akışı",
        "format": "aac",
        "bitrate_mode": "cbr",
        "bitrate_kbps": 256,
        "vbr_quality": None,
        "sample_rate": None,
        "channels": None,
        "normalize": 0,
        "car_mode": 0,
        "id3v1": 0,
        "embed_cover": 0,
        "ascii_filenames": 0,
    },
    {
        "id": "ogg-q5",
        "name": "OGG Vorbis 160 kbps",
        "description": "Açık kaynak Vorbis ses profili",
        "format": "ogg",
        "bitrate_mode": "cbr",
        "bitrate_kbps": 160,
        "vbr_quality": None,
        "sample_rate": None,
        "channels": None,
        "normalize": 0,
        "car_mode": 0,
        "id3v1": 0,
        "embed_cover": 1,
        "ascii_filenames": 0,
    },
    {
        "id": "opus-160",
        "name": "OPUS 160 kbps",
        "description": "Yüksek verimli modern Opus profili (48 kHz)",
        "format": "opus",
        "bitrate_mode": "cbr",
        "bitrate_kbps": 160,
        "vbr_quality": None,
        "sample_rate": 48000,
        "channels": None,
        "normalize": 0,
        "car_mode": 0,
        "id3v1": 0,
        "embed_cover": 1,
        "ascii_filenames": 0,
    },
]


def seed_defaults(session: Session, default_dir: Path | None = None) -> None:
    """Idempotently seed default settings and built-in conversion profiles."""
    now = _utc_now_iso()

    defaults = default_settings_dict(default_dir)
    for key, value in defaults.items():
        session.execute(
            text(
                """
                INSERT OR IGNORE INTO settings (key, value_json, updated_at)
                VALUES (:key, :value_json, :updated_at)
                """
            ),
            {"key": key, "value_json": json.dumps(value), "updated_at": now},
        )

    for profile in BUILTIN_PROFILES:
        session.execute(
            text(
                """
                INSERT OR IGNORE INTO conversion_profiles (
                    id, name, description, format, bitrate_mode, bitrate_kbps,
                    vbr_quality, sample_rate, channels, normalize, car_mode,
                    id3v1, embed_cover, ascii_filenames, is_builtin, created_at, updated_at
                ) VALUES (
                    :id, :name, :description, :format, :bitrate_mode, :bitrate_kbps,
                    :vbr_quality, :sample_rate, :channels, :normalize, :car_mode,
                    :id3v1, :embed_cover, :ascii_filenames, 1, :now, :now
                )
                """
            ),
            {**profile, "now": now},
        )

    session.commit()
