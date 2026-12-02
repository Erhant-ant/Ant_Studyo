from __future__ import annotations

import ctypes
import hashlib
import os
import shutil
import sys
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from app.core.errors import DiskFullError, NotFoundError, ValidationAppError
from app.core.paths import is_within
from app.models.base import utc_now_iso
from app.models.history import UsbTransferHistory
from app.models.media import MediaItem
from app.schemas.usb import UsbTransferFileResult, UsbTransferRequest, UsbTransferResponse
from app.services import file_manager, metadata
from app.services.events import EventBus

_DRIVE_REMOVABLE = 2
_FAT32_MAX_FILE_BYTES = (4 * 1024 * 1024 * 1024) - 1
_CHUNK_SIZE = 1024 * 1024


@dataclass(frozen=True)
class UsbDriveInfo:
    drive_letter: str
    label: str
    total_bytes: int
    used_bytes: int
    free_bytes: int
    filesystem: str
    accessible: bool
    root_path: Path

    @property
    def is_fat32(self) -> bool:
        return self.filesystem.upper() in ("FAT32", "FAT")


def detect_removable_drives() -> list[UsbDriveInfo]:
    """Detect Windows removable USB drives via Win32 ctypes without formatting or modifying."""
    if sys.platform != "win32":
        return []

    kernel32 = ctypes.windll.kernel32
    buf_len = kernel32.GetLogicalDriveStringsW(0, None)
    if buf_len <= 0:
        return []

    buf = ctypes.create_unicode_buffer(buf_len + 1)
    if kernel32.GetLogicalDriveStringsW(buf_len, buf) <= 0:
        return []

    raw = ctypes.wstring_at(buf, buf_len)
    drives = [d for d in raw.split("\x00") if d]
    found: list[UsbDriveInfo] = []

    for drive in drives:
        if kernel32.GetDriveTypeW(drive) != _DRIVE_REMOVABLE:
            continue

        vol_name = ctypes.create_unicode_buffer(261)
        fs_name = ctypes.create_unicode_buffer(261)
        ok_vol = kernel32.GetVolumeInformationW(
            drive,
            vol_name,
            len(vol_name),
            None,
            None,
            None,
            fs_name,
            len(fs_name),
        )
        label = vol_name.value if ok_vol and vol_name.value else "USB Drive"
        filesystem = fs_name.value if ok_vol and fs_name.value else "UNKNOWN"

        try:
            usage = shutil.disk_usage(drive)
            total_b = int(usage.total)
            used_b = int(usage.used)
            free_b = int(usage.free)
            accessible = bool(ok_vol)
        except OSError:
            total_b, used_b, free_b = 0, 0, 0
            accessible = False

        found.append(
            UsbDriveInfo(
                drive_letter=drive.rstrip("\\"),
                label=label,
                total_bytes=total_b,
                used_bytes=used_b,
                free_bytes=free_b,
                filesystem=filesystem,
                accessible=accessible,
                root_path=Path(drive).resolve(),
            )
        )
    return found


def _build_target_subpath(
    item: MediaItem,
    index: int,
    req: UsbTransferRequest,
) -> Path:
    ascii_mode = req.ascii_filenames
    artist = file_manager.sanitize_component(item.artist or "Unknown Artist", ascii_mode=ascii_mode)
    album = file_manager.sanitize_component(item.album or "Unknown Album", ascii_mode=ascii_mode)

    orig_path = Path(item.file_path)
    base_stem = Path(item.file_name).stem or item.title or "Track"
    if req.number_tracks:
        base_stem = f"{index:03d} - {base_stem}"
    safe_stem = file_manager.sanitize_component(base_stem, ascii_mode=ascii_mode)
    safe_file = f"{safe_stem}{orig_path.suffix.lower()}"

    if req.folder_mode == "artist":
        return Path(artist) / safe_file
    if req.folder_mode == "album":
        return Path(artist) / album / safe_file
    if req.folder_mode == "custom":
        folder_name = file_manager.sanitize_component(
            req.custom_folder or "Ant Audio", ascii_mode=ascii_mode
        )
        return Path(folder_name) / safe_file
    return Path(safe_file)


def _copy_file_verified(
    src: Path,
    dest: Path,
    *,
    verify_checksum: bool,
    on_chunk: Callable[[int], None] | None = None,
) -> tuple[int, str | None, bool]:
    dest.parent.mkdir(parents=True, exist_ok=True)
    staged = dest.parent / f".aac_usb_{uuid.uuid4().hex}{dest.suffix}"
    src_hasher = hashlib.sha256() if verify_checksum else None
    copied = 0
    try:
        with src.open("rb") as rfh, staged.open("wb") as wfh:
            while chunk := rfh.read(_CHUNK_SIZE):
                wfh.write(chunk)
                copied += len(chunk)
                if src_hasher is not None:
                    src_hasher.update(chunk)
                if on_chunk is not None:
                    on_chunk(len(chunk))
            wfh.flush()
            os.fsync(wfh.fileno())
        os.replace(staged, dest)

        dest_size = dest.stat().st_size
        if dest_size != src.stat().st_size:
            return copied, None, False

        if verify_checksum and src_hasher is not None:
            dst_hash = file_manager.compute_sha256(dest)
            expected = src_hasher.hexdigest()
            return copied, dst_hash, dst_hash == expected
        return copied, None, True
    except Exception:
        staged.unlink(missing_ok=True)
        raise


def execute_usb_transfer(
    req: UsbTransferRequest,
    media_items: list[MediaItem],
    drives: list[UsbDriveInfo],
    *,
    event_bus: EventBus | None = None,
) -> tuple[UsbTransferResponse, list[UsbTransferHistory]]:
    """Copy verified library tracks to an attached removable USB drive."""
    if req.duplicate_behavior == "overwrite" and not req.confirm_overwrite:
        raise ValidationAppError(
            code="CONFIRM_REQUIRED",
            message="Overwriting existing files on USB requires explicit user confirmation.",
        )

    norm_letter = req.drive_letter.strip().rstrip("\\").upper()
    drive = next(
        (d for d in drives if d.drive_letter.strip().rstrip("\\").upper() == norm_letter),
        None,
    )
    if drive is None:
        raise NotFoundError(
            code="USB_DRIVE_NOT_FOUND",
            message=f"Removable USB drive '{req.drive_letter}' was not found.",
        )
    if not drive.accessible:
        raise ValidationAppError(
            code="USB_NOT_ACCESSIBLE",
            message=f"USB drive '{drive.drive_letter}' is not accessible.",
        )

    valid_pairs: list[tuple[MediaItem, Path]] = []
    for item in media_items:
        p = Path(item.file_path).resolve()
        if not p.is_file():
            raise NotFoundError(
                code="FILE_NOT_FOUND",
                message=f"Source audio file is missing on disk: {item.file_name}",
            )
        if drive.is_fat32 and p.stat().st_size > _FAT32_MAX_FILE_BYTES:
            raise ValidationAppError(
                code="FAT32_FILE_TOO_LARGE",
                message=f"File '{item.file_name}' exceeds the 4 GiB FAT32 file size limit.",
            )
        valid_pairs.append((item, p))

    total_planned_bytes = sum(p.stat().st_size for _, p in valid_pairs)
    required_bytes = total_planned_bytes + (4 * 1024 * 1024)
    if drive.free_bytes < required_bytes:
        raise DiskFullError(
            code="USB_DISK_FULL",
            message=(
                f"Insufficient space on {drive.drive_letter}: needed "
                f"{required_bytes // (1024 * 1024)} MB, "
                f"free {drive.free_bytes // (1024 * 1024)} MB."
            ),
            details={"required_bytes": required_bytes, "free_bytes": drive.free_bytes},
        )

    transfer_id = str(uuid.uuid4())
    root = drive.root_path.resolve()
    results: list[UsbTransferFileResult] = []
    history_rows: list[UsbTransferHistory] = []
    copied_entries_for_m3u: list[tuple[MediaItem, Path]] = []

    bytes_done_total = 0
    copied_count = 0
    skipped_count = 0
    failed_count = 0
    disconnected = False
    now = utc_now_iso()

    for idx, (item, src_path) in enumerate(valid_pairs, start=1):
        if disconnected:
            failed_count += 1
            results.append(
                UsbTransferFileResult(
                    media_item_id=item.id,
                    source_name=item.file_name,
                    status="failed",
                    error_code="USB_DISCONNECTED",
                    error_message="USB drive was disconnected during transfer.",
                )
            )
            history_rows.append(
                UsbTransferHistory(
                    id=str(uuid.uuid4()),
                    transfer_id=transfer_id,
                    media_item_id=item.id,
                    drive_letter=drive.drive_letter,
                    drive_label=drive.label,
                    target_path="",
                    file_size_bytes=0,
                    checksum=None,
                    verified=0,
                    status="failed",
                    error_message="USB_DISCONNECTED",
                    created_at=now,
                )
            )
            continue

        rel_subpath = _build_target_subpath(item, idx, req)
        candidate = (root / rel_subpath).resolve()
        if not is_within(root, candidate):
            failed_count += 1
            results.append(
                UsbTransferFileResult(
                    media_item_id=item.id,
                    source_name=item.file_name,
                    status="failed",
                    error_code="INVALID_TARGET_PATH",
                    error_message="Target path escaped USB drive root.",
                )
            )
            continue

        if drive.is_fat32 and len(str(candidate)) > 255:
            excess = len(str(candidate)) - 255
            new_stem = candidate.stem[: max(8, len(candidate.stem) - excess - 2)].rstrip(". ")
            candidate = (candidate.parent / f"{new_stem}{candidate.suffix}").resolve()

        try:
            final_dest, should_skip = file_manager.resolve_collision(
                candidate, req.duplicate_behavior
            )
        except OSError as exc:
            disconnected = True
            failed_count += 1
            results.append(
                UsbTransferFileResult(
                    media_item_id=item.id,
                    source_name=item.file_name,
                    status="failed",
                    error_code="USB_DISCONNECTED",
                    error_message=f"USB drive disconnected or unreadable: {exc}",
                )
            )
            continue

        if should_skip:
            skipped_count += 1
            copied_entries_for_m3u.append((item, final_dest))
            results.append(
                UsbTransferFileResult(
                    media_item_id=item.id,
                    source_name=item.file_name,
                    target_path=str(final_dest),
                    status="skipped",
                )
            )
            history_rows.append(
                UsbTransferHistory(
                    id=str(uuid.uuid4()),
                    transfer_id=transfer_id,
                    media_item_id=item.id,
                    drive_letter=drive.drive_letter,
                    drive_label=drive.label,
                    target_path=str(final_dest),
                    file_size_bytes=0,
                    checksum=None,
                    verified=1,
                    status="skipped",
                    created_at=now,
                )
            )
            continue

        def _on_chunk(delta: int, current_name: str = item.file_name) -> None:
            nonlocal bytes_done_total
            bytes_done_total += delta
            if event_bus is not None and total_planned_bytes > 0:
                pct = min(100.0, (bytes_done_total / total_planned_bytes) * 100.0)
                event_bus.publish_threadsafe(
                    {
                        "type": "usb_transfer_progress",
                        "transfer_id": transfer_id,
                        "copied_bytes": bytes_done_total,
                        "total_bytes": total_planned_bytes,
                        "percent": round(pct, 2),
                        "current_file": current_name,
                    }
                )

        try:
            copied_b, checksum, verified = _copy_file_verified(
                src_path,
                final_dest,
                verify_checksum=req.verify_checksum,
                on_chunk=_on_chunk,
            )
            if req.strip_cover and final_dest.is_file():
                # Strip cover ONLY on the USB copy; original library file is never modified
                metadata.write_tags(
                    final_dest,
                    item.format,
                    metadata.Tags(
                        title=item.title,
                        artist=item.artist,
                        album=item.album,
                        album_artist=item.album_artist,
                        track_number=item.track_number,
                        year=item.year,
                        genre=item.genre,
                    ),
                    remove_cover=True,
                )
                if req.verify_checksum:
                    checksum = file_manager.compute_sha256(final_dest)
                copied_b = final_dest.stat().st_size

            copied_count += 1
            copied_entries_for_m3u.append((item, final_dest))
            results.append(
                UsbTransferFileResult(
                    media_item_id=item.id,
                    source_name=item.file_name,
                    target_path=str(final_dest),
                    status="copied",
                    bytes_copied=copied_b,
                    checksum=checksum,
                    verified=verified,
                )
            )
            history_rows.append(
                UsbTransferHistory(
                    id=str(uuid.uuid4()),
                    transfer_id=transfer_id,
                    media_item_id=item.id,
                    drive_letter=drive.drive_letter,
                    drive_label=drive.label,
                    target_path=str(final_dest),
                    file_size_bytes=copied_b,
                    checksum=checksum,
                    verified=1 if verified else 0,
                    status="completed",
                    created_at=now,
                )
            )
        except OSError as exc:
            disconnected = True
            failed_count += 1
            results.append(
                UsbTransferFileResult(
                    media_item_id=item.id,
                    source_name=item.file_name,
                    target_path=str(final_dest),
                    status="failed",
                    error_code="USB_DISCONNECTED",
                    error_message=f"USB write interrupted: {exc}",
                )
            )
            history_rows.append(
                UsbTransferHistory(
                    id=str(uuid.uuid4()),
                    transfer_id=transfer_id,
                    media_item_id=item.id,
                    drive_letter=drive.drive_letter,
                    drive_label=drive.label,
                    target_path=str(final_dest),
                    file_size_bytes=0,
                    checksum=None,
                    verified=0,
                    status="failed",
                    error_message=str(exc),
                    created_at=now,
                )
            )

    m3u_path_str: str | None = None
    if req.create_m3u and copied_entries_for_m3u and not disconnected:
        try:
            m3u_folder = file_manager.sanitize_component(
                req.custom_folder or "Ant Audio", ascii_mode=req.ascii_filenames
            )
            m3u_base = root / m3u_folder if req.folder_mode == "custom" else root
            m3u_file = (m3u_base / "AntAudio.m3u8").resolve()
            if is_within(root, m3u_file):
                lines = ["#EXTM3U", "#PLAYLIST:Ant Audio Converter"]
                for item, dest_p in copied_entries_for_m3u:
                    dur = int(round(item.duration_sec)) if item.duration_sec else -1
                    safe_artist = file_manager.sanitize_m3u_field(item.artist)
                    safe_title = file_manager.sanitize_m3u_field(item.title) or "Untitled"
                    label = f"{safe_artist} - {safe_title}" if safe_artist else safe_title
                    rel = file_manager.sanitize_m3u_path_line(
                        dest_p.relative_to(m3u_base).as_posix()
                    )
                    lines.append(f"#EXTINF:{dur},{label}")
                    lines.append(rel)
                m3u_file.write_text("\n".join(lines) + "\n", encoding="utf-8")
                m3u_path_str = str(m3u_file)
        except OSError:
            pass

    return (
        UsbTransferResponse(
            transfer_id=transfer_id,
            drive_letter=drive.drive_letter,
            total_files=len(valid_pairs),
            copied_count=copied_count,
            skipped_count=skipped_count,
            failed_count=failed_count,
            total_bytes_copied=bytes_done_total,
            m3u_path=m3u_path_str,
            results=results,
        ),
        history_rows,
    )
