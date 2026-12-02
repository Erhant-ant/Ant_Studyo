from __future__ import annotations

import ctypes
import os
import shutil
import sys
import uuid
from dataclasses import dataclass
from pathlib import Path

from app.core.errors import ForbiddenError, ValidationAppError


@dataclass(frozen=True)
class StoragePaths:
    root: Path
    downloads: Path
    temp: Path
    temp_jobs: Path
    temp_uploads: Path
    temp_exports: Path
    cache: Path
    thumbnails: Path
    database: Path
    backups: Path
    logs: Path

    @property
    def db_file(self) -> Path:
        return self.database / "ant_audio.db"


def get_storage_paths(storage_root: Path) -> StoragePaths:
    root = storage_root.resolve()
    temp = root / "temp"
    cache = root / "cache"
    database = root / "database"
    return StoragePaths(
        root=root,
        downloads=root / "downloads",
        temp=temp,
        temp_jobs=temp / "jobs",
        temp_uploads=temp / "uploads",
        temp_exports=temp / "exports",
        cache=cache,
        thumbnails=cache / "thumbnails",
        database=database,
        backups=database / "backups",
        logs=root / "logs",
    )


def ensure_storage_dirs(storage_root: Path) -> StoragePaths:
    paths = get_storage_paths(storage_root)
    for directory in (
        paths.root,
        paths.downloads,
        paths.temp,
        paths.temp_jobs,
        paths.temp_uploads,
        paths.temp_exports,
        paths.cache,
        paths.thumbnails,
        paths.database,
        paths.backups,
        paths.logs,
    ):
        directory.mkdir(parents=True, exist_ok=True)
    return paths


# Windows Known Folder GUIDs
_FOLDERID_MUSIC = uuid.UUID("4BD8D571-6D19-48D3-BE97-422220080E43")
_FOLDERID_DESKTOP = uuid.UUID("B4BFCC3A-DB2C-424C-B029-7FE99A87C641")
_FOLDERID_DOWNLOADS = uuid.UUID("374DE290-123F-4565-9164-39C4925E467B")


class _GUID(ctypes.Structure):
    _fields_ = [
        ("Data1", ctypes.c_uint32),
        ("Data2", ctypes.c_uint16),
        ("Data3", ctypes.c_uint16),
        ("Data4", ctypes.c_ubyte * 8),
    ]

    @classmethod
    def from_uuid(cls, value: uuid.UUID) -> _GUID:
        data4 = (ctypes.c_ubyte * 8)(*value.bytes[8:])
        return cls(
            value.time_low,
            value.time_mid,
            value.time_hi_version,
            data4,
        )


def _win_known_folder(folder_id: uuid.UUID) -> Path | None:
    if sys.platform != "win32":
        return None
    try:
        shell32 = ctypes.windll.shell32
        ole32 = ctypes.windll.ole32
        p_path = ctypes.c_wchar_p()
        guid = _GUID.from_uuid(folder_id)
        hr = shell32.SHGetKnownFolderPath(ctypes.byref(guid), 0, None, ctypes.byref(p_path))
        if hr == 0 and p_path.value:
            result = Path(p_path.value)
            ole32.CoTaskMemFree(p_path)
            return result
    except Exception:
        return None
    return None


def known_music_dir() -> Path:
    return (_win_known_folder(_FOLDERID_MUSIC) or (Path.home() / "Music")).resolve()


def known_desktop_dir() -> Path:
    return (_win_known_folder(_FOLDERID_DESKTOP) or (Path.home() / "Desktop")).resolve()


def known_downloads_dir() -> Path:
    return (_win_known_folder(_FOLDERID_DOWNLOADS) or (Path.home() / "Downloads")).resolve()


def default_output_dir() -> Path:
    return (known_music_dir() / "Ant Audio Converter").resolve()


def is_within(root: Path, target: Path) -> bool:
    try:
        target.resolve().relative_to(root.resolve())
        return True
    except ValueError:
        return False


def forbidden_dirs(project_root: Path) -> list[Path]:
    """Return resolved directories where writing output files is prohibited."""
    candidates: list[Path] = []
    for env_var in ("SystemRoot", "WINDIR", "ProgramFiles", "ProgramFiles(x86)", "ProgramData"):
        val = os.environ.get(env_var)
        if val:
            candidates.append(Path(val))

    if sys.platform == "win32":
        sys_drive = os.environ.get("SystemDrive", "C:")
        if sys_drive:
            candidates.append(Path(f"{sys_drive}\\Windows"))
            candidates.append(Path(f"{sys_drive}\\Program Files"))
            candidates.append(Path(f"{sys_drive}\\Program Files (x86)"))
            candidates.append(Path(f"{sys_drive}\\ProgramData"))

    resolved_root = project_root.resolve()
    candidates.extend(
        [
            resolved_root / "backend",
            resolved_root / "frontend",
            resolved_root / "scripts",
            resolved_root / "tools",
            resolved_root / "docs",
        ]
    )

    unique: list[Path] = []
    seen: set[str] = set()
    for path in candidates:
        try:
            r = path.resolve()
        except OSError:
            continue
        key = str(r).lower()
        if key not in seen:
            seen.add(key)
            unique.append(r)
    return unique


def is_forbidden_path(path: Path, project_root: Path) -> bool:
    """Check whether path is a system drive root, system directory, or code directory."""
    resolved = path.resolve()
    # Root directory check: forbid '/' on POSIX and SystemDrive root (e.g. 'C:\') on Windows
    if sys.platform == "win32":
        sys_drive = os.environ.get("SystemDrive", "C:").rstrip("\\").lower()
        if (
            len(resolved.parts) <= 1
            and resolved.drive.rstrip("\\").lower() == sys_drive
        ):
            return True
    elif len(resolved.parts) <= 1 or resolved == resolved.anchor:
        return True

    # Project root itself (though storage/ inside it is allowed explicitly when checked)
    if resolved == project_root.resolve():
        return True

    for forbidden in forbidden_dirs(project_root):
        if is_within(forbidden, resolved):
            return True
    return False


def validate_output_directory(
    raw_path: str,
    project_root: Path,
    *,
    create_if_missing: bool = True,
    probe_write: bool = True,
) -> Path:
    """Validate an output directory path, ensure it is not forbidden, and verify writability."""
    if not raw_path or not raw_path.strip():
        raise ValidationAppError(
            code="INVALID_OUTPUT_DIR",
            message="Output directory path cannot be empty.",
        )
    candidate = Path(raw_path.strip())
    if not candidate.is_absolute():
        raise ValidationAppError(
            code="INVALID_OUTPUT_DIR",
            message="Output directory must be an absolute path.",
        )

    try:
        resolved = candidate.resolve()
    except OSError as exc:
        raise ValidationAppError(
            code="INVALID_OUTPUT_DIR",
            message="Output directory path is invalid.",
        ) from exc

    if is_forbidden_path(resolved, project_root):
        raise ForbiddenError(
            code="FORBIDDEN_OUTPUT_DIR",
            message="Writing to system or application source directories is not permitted.",
            details={"path": str(resolved)},
        )

    try:
        if create_if_missing:
            resolved.mkdir(parents=True, exist_ok=True)
        if not resolved.is_dir():
            raise ValidationAppError(
                code="INVALID_OUTPUT_DIR",
                message="Selected output path is not a directory.",
            )
    except OSError as exc:
        raise ForbiddenError(
            code="DIR_NOT_WRITABLE",
            message=f"Could not access or create directory: {exc}",
        ) from exc

    if probe_write:
        probe_file = resolved / f".aac_write_probe_{uuid.uuid4().hex}.tmp"
        try:
            probe_file.write_bytes(b"1")
            probe_file.unlink(missing_ok=True)
        except OSError as exc:
            raise ForbiddenError(
                code="DIR_NOT_WRITABLE",
                message=f"Directory is not writable: {exc}",
            ) from exc

    return resolved


def safe_disk_usage(path: Path) -> tuple[int, int, int]:
    """Return (total, used, free) bytes for path or its nearest existing ancestor."""
    probe = path.resolve()
    while not probe.exists() and probe.parent != probe:
        probe = probe.parent
    try:
        usage = shutil.disk_usage(probe)
        return int(usage.total), int(usage.used), int(usage.free)
    except OSError:
        return 0, 0, 0
