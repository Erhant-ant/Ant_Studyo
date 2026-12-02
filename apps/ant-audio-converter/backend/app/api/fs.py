from __future__ import annotations

import os
import stat
import sys
from pathlib import Path

import psutil
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.core.errors import ForbiddenError, ValidationAppError
from app.core.paths import (
    is_forbidden_path,
    is_within,
    known_desktop_dir,
    known_downloads_dir,
    known_music_dir,
    validate_output_directory,
)
from app.core.security import require_session
from app.repositories.settings_repo import SettingsRepository
from app.schemas.settings import AppSettingsPatch
from app.schemas.system import (
    AllowedDirRequest,
    CreateDirRequest,
    FsBrowseResponse,
    FsEntry,
    FsRoot,
)
from app.services.file_manager import sanitize_component

router = APIRouter(prefix="/fs", tags=["filesystem"], dependencies=[Depends(require_session)])


def _is_hidden_system_win_dir(path: Path) -> bool:
    """Skip Windows protected junctions and system dirs (e.g. Belgelerim, Application Data)."""
    if sys.platform != "win32":
        return path.name.startswith(".")
    if path.name.startswith("$"):
        return True
    try:
        attrs = path.lstat().st_file_attributes
        is_hidden = bool(attrs & stat.FILE_ATTRIBUTE_HIDDEN)
        is_system = bool(attrs & stat.FILE_ATTRIBUTE_SYSTEM)
        is_reparse = bool(attrs & stat.FILE_ATTRIBUTE_REPARSE_POINT)
        if is_system or (is_hidden and is_reparse):
            return True
    except OSError:
        return True
    return False


def _fallback_browse_dir(settings: Settings) -> Path:
    for cand in (
        known_music_dir(),
        known_downloads_dir(),
        Path.home(),
    ):
        try:
            cand.mkdir(parents=True, exist_ok=True)
            if cand.is_dir():
                return cand.resolve()
        except OSError:
            continue
    return Path.home().resolve()


@router.get("/roots", response_model=list[FsRoot])
def list_fs_roots(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[FsRoot]:
    repo = SettingsRepository(db, default_dir=settings.effective_default_output_dir)
    app_settings = repo.get_all()

    roots: list[FsRoot] = [
        FsRoot(label="Output", path=app_settings.default_output_dir, kind="output"),
        FsRoot(label="Music", path=str(known_music_dir()), kind="known_folder"),
        FsRoot(label="Downloads", path=str(known_downloads_dir()), kind="known_folder"),
        FsRoot(label="Desktop", path=str(known_desktop_dir()), kind="known_folder"),
    ]

    seen = {r.path.lower() for r in roots}
    for part in psutil.disk_partitions(all=False):
        mount = part.mountpoint
        if mount and mount.lower() not in seen:
            seen.add(mount.lower())
            roots.append(FsRoot(label=mount, path=mount, kind="drive"))
    return roots


@router.get("/browse", response_model=FsBrowseResponse)
def browse_directory(
    path: str | None = Query(default=None),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> FsBrowseResponse:
    repo = SettingsRepository(db, default_dir=settings.effective_default_output_dir)
    app_settings = repo.get_all()

    if path is None or not path.strip():
        target = Path(app_settings.default_output_dir)
        try:
            target.mkdir(parents=True, exist_ok=True)
            resolved = target.resolve()
        except OSError:
            resolved = _fallback_browse_dir(settings)
    else:
        raw_str = path.strip()
        if ".." in Path(raw_str).parts:
            raise ValidationAppError(
                code="INVALID_PATH",
                message="Relative '..' segments are not allowed in browse path.",
            )
        candidate = Path(raw_str)
        if not candidate.is_absolute():
            raise ValidationAppError(
                code="INVALID_PATH",
                message="Browse path must be an absolute directory path.",
            )
        resolved = candidate.resolve()

    is_drive_root = len(resolved.parts) <= 1
    if not is_drive_root and is_forbidden_path(resolved, settings.project_root):
        raise ForbiddenError(
            code="FORBIDDEN_DIR",
            message="Browsing system or application code directories is not permitted.",
        )

    if not resolved.exists() or not resolved.is_dir():
        raise ValidationAppError(
            code="DIR_NOT_FOUND",
            message="Requested directory does not exist.",
        )

    entries: list[FsEntry] = []
    try:
        children = list(resolved.iterdir())
    except OSError as exc:
        raise ForbiddenError(
            code="DIR_NOT_READABLE",
            message=f"Could not read directory: {exc}",
        ) from exc

    for child in sorted(children, key=lambda p: p.name.lower()):
        try:
            if not child.is_dir():
                continue
            if _is_hidden_system_win_dir(child):
                continue
            if is_forbidden_path(child, settings.project_root):
                continue
            # Ensure directory is readable before listing it (O(1) via scandir)
            with os.scandir(child) as it:
                next(it, None)
            entries.append(FsEntry(name=child.name, path=str(child.resolve())))
        except OSError:
            continue

    parent = resolved.parent
    parent_path: str | None = None
    if parent != resolved:
        parent_is_root = len(parent.parts) <= 1
        if parent_is_root or not is_forbidden_path(parent, settings.project_root):
            parent_path = str(parent)

    return FsBrowseResponse(
        current_path=str(resolved),
        parent_path=parent_path,
        directories=entries,
    )


@router.post("/mkdir", response_model=FsBrowseResponse)
def create_directory(
    payload: CreateDirRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> FsBrowseResponse:
    raw_parent = payload.parent_path.strip()
    if ".." in Path(raw_parent).parts:
        raise ValidationAppError(
            code="INVALID_PATH",
            message="Relative '..' segments are not allowed.",
        )
    parent = Path(raw_parent)
    if not parent.is_absolute():
        raise ValidationAppError(
            code="INVALID_PATH",
            message="Parent directory must be an absolute path.",
        )
    resolved_parent = parent.resolve()
    if not resolved_parent.is_dir():
        raise ValidationAppError(
            code="DIR_NOT_FOUND",
            message="Parent directory does not exist.",
        )
    is_drive_root = len(resolved_parent.parts) <= 1
    if is_forbidden_path(resolved_parent, settings.project_root) and not (
        sys.platform == "win32" and is_drive_root
    ):
        raise ForbiddenError(
            code="FORBIDDEN_OUTPUT_DIR",
            message="Creating directories inside system or application code folders is forbidden.",
        )

    safe_name = sanitize_component(payload.name.strip(), max_utf16_units=100)
    if not safe_name or safe_name in (".", ".."):
        raise ValidationAppError(code="INVALID_PATH", message="Folder name is invalid.")

    target = (resolved_parent / safe_name).resolve()
    if not is_within(resolved_parent, target):
        raise ForbiddenError(code="FORBIDDEN_DIR", message="Path escapes parent directory.")

    validate_output_directory(
        str(target),
        settings.project_root,
        create_if_missing=True,
        probe_write=True,
    )
    return browse_directory(path=str(target), db=db, settings=settings)


@router.post("/allowed-dirs", response_model=list[str])
def add_allowed_directory(
    payload: AllowedDirRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[str]:
    resolved = validate_output_directory(payload.path, settings.project_root)
    repo = SettingsRepository(db, default_dir=settings.effective_default_output_dir)
    current = repo.get_all()
    allowed = list(current.allowed_output_dirs)
    resolved_str = str(resolved)
    if resolved_str not in allowed:
        allowed.append(resolved_str)
        updated = repo.update(AppSettingsPatch(allowed_output_dirs=allowed))
        return updated.allowed_output_dirs
    return allowed
