from __future__ import annotations

import platform
import re
import shutil
import sqlite3
from datetime import UTC, datetime
from pathlib import Path

import psutil
from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.core.config import APP_NAME, APP_VERSION, Settings, get_settings
from app.core.database import DatabaseManager, get_db
from app.core.errors import NotFoundError, ValidationAppError
from app.core.migrations import CURRENT_SCHEMA_VERSION, run_migrations, seed_defaults
from app.core.paths import get_storage_paths, is_within, safe_disk_usage
from app.core.security import require_session
from app.repositories.settings_repo import SettingsRepository
from app.schemas.system import (
    BackupInfo,
    RestoreRequest,
    RestoreResponse,
    SystemStatusResponse,
    ToolStatus,
)
from app.services import updater
from app.services.tools import (
    get_tool_version,
    get_ytdlp_version,
    resolve_deno_path,
    resolve_ffmpeg_path,
    resolve_ffprobe_path,
)
from app.services.updater import UpdateActionResponse, UpdatesCheckResponse

router = APIRouter(prefix="/system", tags=["system"], dependencies=[Depends(require_session)])

_BACKUP_NAME_RE = re.compile(r"^[A-Za-z0-9_.-]+\.db$")


@router.get("/status", response_model=SystemStatusResponse)
def get_system_status(
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> SystemStatusResponse:
    storage = get_storage_paths(settings.resolved_storage_dir)
    app_settings = SettingsRepository(
        db, default_dir=settings.effective_default_output_dir
    ).get_all()

    ffmpeg_path = resolve_ffmpeg_path(settings)
    ffprobe_path = resolve_ffprobe_path(settings)
    deno_path = resolve_deno_path()
    ytdlp_ver = get_ytdlp_version()

    tools = {
        "ffmpeg": ToolStatus(
            name="ffmpeg",
            found=ffmpeg_path is not None,
            version=get_tool_version(ffmpeg_path, "-version"),
            path=str(ffmpeg_path) if ffmpeg_path else None,
        ),
        "ffprobe": ToolStatus(
            name="ffprobe",
            found=ffprobe_path is not None,
            version=get_tool_version(ffprobe_path, "-version"),
            path=str(ffprobe_path) if ffprobe_path else None,
        ),
        "yt_dlp": ToolStatus(
            name="yt-dlp",
            found=ytdlp_ver is not None,
            version=ytdlp_ver,
            path=None,
        ),
        "deno": ToolStatus(
            name="deno",
            found=deno_path is not None,
            version=get_tool_version(deno_path, "--version"),
            path=str(deno_path) if deno_path else None,
        ),
    }

    mem = psutil.virtual_memory()
    cpu_pct = float(psutil.cpu_percent(interval=None))

    output_dir = Path(app_settings.default_output_dir)
    total_bytes, _, free_bytes = safe_disk_usage(output_dir)

    db_file = storage.db_file
    db_size = db_file.stat().st_size if db_file.exists() else 0

    schema_version = 0
    if db_file.exists():
        conn = sqlite3.connect(str(db_file), timeout=5)
        try:
            schema_version = int(conn.execute("PRAGMA user_version;").fetchone()[0])
        finally:
            conn.close()

    return SystemStatusResponse(
        app_name=APP_NAME,
        app_version=APP_VERSION,
        python_version=platform.python_version(),
        platform=f"{platform.system()} {platform.release()}",
        tools=tools,
        cpu_percent=cpu_pct,
        memory_percent=float(mem.percent),
        memory_available_mb=int(mem.available // (1024 * 1024)),
        output_dir=str(output_dir),
        output_disk_free_bytes=free_bytes,
        output_disk_total_bytes=total_bytes,
        db_size_bytes=db_size,
        schema_version=schema_version,
    )


def _create_sqlite_backup(src_db: Path, dest_dir: Path, prefix: str = "aac") -> Path:
    if not src_db.is_file():
        from app.core.errors import NotFoundError

        raise NotFoundError(code="DB_NOT_FOUND", message="Active database file does not exist.")
    dest_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(UTC).strftime("%Y%m%d-%H%M%S-%f")
    dest_path = (dest_dir / f"{prefix}-{stamp}.db").resolve()
    src_conn = sqlite3.connect(str(src_db), timeout=30)
    dst_conn = sqlite3.connect(str(dest_path), timeout=30)
    try:
        src_conn.backup(dst_conn)
    finally:
        dst_conn.close()
        src_conn.close()
    return dest_path


@router.post("/backup", response_model=BackupInfo)
def create_backup(settings: Settings = Depends(get_settings)) -> BackupInfo:
    storage = get_storage_paths(settings.resolved_storage_dir)
    backup_path = _create_sqlite_backup(storage.db_file, storage.backups, prefix="aac")
    stat = backup_path.stat()
    return BackupInfo(
        name=backup_path.name,
        size_bytes=stat.st_size,
        created_at=datetime.fromtimestamp(stat.st_mtime, tz=UTC).isoformat(),
    )


@router.get("/backups", response_model=list[BackupInfo])
def list_backups(settings: Settings = Depends(get_settings)) -> list[BackupInfo]:
    storage = get_storage_paths(settings.resolved_storage_dir)
    if not storage.backups.exists():
        return []
    files = sorted(
        (p for p in storage.backups.iterdir() if p.is_file() and p.suffix.lower() == ".db"),
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )
    return [
        BackupInfo(
            name=p.name,
            size_bytes=p.stat().st_size,
            created_at=datetime.fromtimestamp(p.stat().st_mtime, tz=UTC).isoformat(),
        )
        for p in files
    ]


@router.post("/restore", response_model=RestoreResponse)
def restore_backup(
    payload: RestoreRequest,
    request: Request,
    settings: Settings = Depends(get_settings),
) -> RestoreResponse:
    if not _BACKUP_NAME_RE.match(payload.name):
        raise ValidationAppError(
            code="INVALID_BACKUP_NAME",
            message="Backup filename must match [A-Za-z0-9_.-]+.db.",
        )

    storage = get_storage_paths(settings.resolved_storage_dir)
    candidate = (storage.backups / payload.name).resolve()
    if not is_within(storage.backups, candidate):
        raise ValidationAppError(
            code="INVALID_BACKUP_PATH",
            message="Backup path is outside backups directory.",
        )
    if not candidate.is_file():
        raise NotFoundError(
            code="BACKUP_NOT_FOUND",
            message="Requested backup file was not found.",
        )

    # Validate SQLite integrity and schema version before replacing active database
    try:
        chk_conn = sqlite3.connect(str(candidate), timeout=10)
        required_tables = {
            "jobs",
            "media_items",
            "playlists",
            "playlist_items",
            "conversion_profiles",
            "download_history",
            "usb_transfer_history",
            "settings",
        }
        try:
            queue_mgr = getattr(request.app.state, "queue", None)
            if queue_mgr is not None and queue_mgr.has_active_jobs():
                from app.core.errors import ConflictError

                raise ConflictError(
                    code="QUEUE_BUSY",
                    message="Cannot restore backup while conversion jobs are active.",
                )
            integrity = chk_conn.execute("PRAGMA integrity_check;").fetchone()[0]
            version = int(chk_conn.execute("PRAGMA user_version;").fetchone()[0])
            table_rows = chk_conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table';"
            ).fetchall()
            present_tables = {row[0] for row in table_rows}
        finally:
            chk_conn.close()
        if not required_tables.issubset(present_tables):
            raise ValidationAppError(
                code="INVALID_BACKUP_SCHEMA",
                message="Backup database is missing required application tables.",
            )
    except sqlite3.DatabaseError as exc:
        raise ValidationAppError(
            code="CORRUPT_BACKUP",
            message=f"Backup file is not a valid SQLite database: {exc}",
        ) from exc

    if str(integrity).lower() != "ok":
        raise ValidationAppError(
            code="CORRUPT_BACKUP",
            message="Backup database failed SQLite integrity check.",
        )
    if version > CURRENT_SCHEMA_VERSION or version < 1:
        raise ValidationAppError(
            code="INCOMPATIBLE_BACKUP_VERSION",
            message=f"Unsupported backup schema version: {version}.",
        )

    safety_backup = _create_sqlite_backup(
        storage.db_file, storage.backups, prefix="pre-restore"
    )

    db_mgr: DatabaseManager = request.app.state.db
    db_mgr.dispose()

    # Remove stale WAL/SHM sidecars if present before replacing main DB file
    for suffix in ("-wal", "-shm"):
        sidecar = Path(str(storage.db_file) + suffix)
        if sidecar.exists():
            sidecar.unlink(missing_ok=True)

    shutil.copy2(candidate, storage.db_file)
    new_version = run_migrations(storage.db_file)
    db_mgr.reload_engine()

    with db_mgr.session_factory() as session:
        seed_defaults(session, default_dir=settings.effective_default_output_dir)

    return RestoreResponse(
        restored_from=candidate.name,
        safety_backup=safety_backup.name,
        schema_version=new_version,
    )


@router.get("/updates/check", response_model=UpdatesCheckResponse)
def check_tool_updates(settings: Settings = Depends(get_settings)) -> UpdatesCheckResponse:
    return updater.check_updates(settings)


@router.post("/updates/apply/{target}", response_model=UpdateActionResponse)
def apply_tool_update(
    target: str,
    settings: Settings = Depends(get_settings),
) -> UpdateActionResponse:
    if target == "yt-dlp":
        return updater.apply_ytdlp_update(settings)
    if target == "ffmpeg":
        return updater.apply_ffmpeg_update(settings)
    raise ValidationAppError(code="UNKNOWN_TARGET", message=f"Unsupported update target: {target}")


@router.post("/updates/rollback/{target}", response_model=UpdateActionResponse)
def rollback_tool_update(
    target: str,
    settings: Settings = Depends(get_settings),
) -> UpdateActionResponse:
    if target == "yt-dlp":
        return updater.rollback_ytdlp(settings)
    if target == "ffmpeg":
        return updater.rollback_ffmpeg(settings)
    raise ValidationAppError(
        code="UNKNOWN_TARGET", message=f"Unsupported rollback target: {target}"
    )
