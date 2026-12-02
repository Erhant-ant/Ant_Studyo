from __future__ import annotations

import hashlib
import os
import re
import shutil
import unicodedata
import uuid
from pathlib import Path

from app.core.errors import DiskFullError
from app.core.paths import StoragePaths, is_within
from app.schemas.settings import DuplicateBehavior, FilenameTemplate

_INVALID_WIN_CHARS_RE = re.compile(r'[<>:"/\\|?*\x00-\x1f\x7f]')
_RESERVED_DEVICE_NAMES = frozenset(
    {
        "CON",
        "PRN",
        "AUX",
        "NUL",
        *(f"COM{i}" for i in range(1, 10)),
        *(f"LPT{i}" for i in range(1, 10)),
        "COM¹",
        "COM²",
        "COM³",
        "LPT¹",
        "LPT²",
        "LPT³",
    }
)

_TRANSLITERATION_MAP = str.maketrans(
    {
        "ç": "c",
        "Ç": "C",
        "ğ": "g",
        "Ğ": "G",
        "ı": "i",
        "İ": "I",
        "ö": "o",
        "Ö": "O",
        "ş": "s",
        "Ş": "S",
        "ü": "u",
        "Ü": "U",
        "ê": "e",
        "Ê": "E",
        "î": "i",
        "Î": "I",
        "û": "u",
        "Û": "U",
        "ä": "a",
        "Ä": "A",
        "ë": "e",
        "Ë": "E",
        "ï": "i",
        "Ï": "I",
        "ñ": "n",
        "Ñ": "N",
    }
)


def transliterate_ascii(text: str) -> str:
    """Transliterate Turkish, Kurdish, and common accented characters to ASCII."""
    mapped = text.translate(_TRANSLITERATION_MAP)
    decomposed = unicodedata.normalize("NFKD", mapped)
    return decomposed.encode("ascii", "ignore").decode("ascii")


def _truncate_utf16(text: str, max_units: int) -> str:
    if len(text.encode("utf-16-le")) // 2 <= max_units:
        return text
    result: list[str] = []
    units = 0
    for ch in text:
        ch_units = len(ch.encode("utf-16-le")) // 2
        if units + ch_units > max_units:
            break
        result.append(ch)
        units += ch_units
    return "".join(result)


def sanitize_component(
    name: str,
    *,
    ascii_mode: bool = False,
    preserve_extension: bool = False,
    max_utf16_units: int = 150,
) -> str:
    """Sanitize a single path component safely for Windows NTFS/FAT32 filesystems."""
    normalized = unicodedata.normalize("NFC", name or "")
    if ascii_mode:
        normalized = transliterate_ascii(normalized)

    cleaned = _INVALID_WIN_CHARS_RE.sub(" ", normalized)
    cleaned = " ".join(cleaned.split()).rstrip(". ")

    if preserve_extension and "." in cleaned:
        stem, dot, ext = cleaned.rpartition(".")
        stem = stem.rstrip(". ")
        ext_clean = ext.strip()
        if not stem and ext_clean:
            stem = "Untitled"
        if stem.upper() in _RESERVED_DEVICE_NAMES:
            stem = f"_{stem}"
        ext_part = f"{dot}{ext_clean}" if ext_clean else ""
        avail = max(16, max_utf16_units - len(ext_part.encode("utf-16-le")) // 2)
        stem = _truncate_utf16(stem, avail).rstrip(". ") or "Untitled"
        candidate = f"{stem}{ext_part}"
    else:
        if cleaned.upper() in _RESERVED_DEVICE_NAMES:
            cleaned = f"_{cleaned}"
        candidate = _truncate_utf16(cleaned, max_utf16_units).rstrip(". ")

    if not candidate or candidate in (".", ".."):
        return "Untitled"

    # Guard against reserved names with extension (e.g. CON.mp3 -> _CON.mp3)
    stem_check = candidate.split(".", 1)[0].upper()
    if stem_check in _RESERVED_DEVICE_NAMES:
        candidate = f"_{candidate}"
    return candidate


_M3U_CONTROL_RE = re.compile(r"[\x00-\x1f\x7f\u2028\u2029]+")


def sanitize_m3u_field(value: str | None) -> str:
    """Strip newlines and control characters from M3U metadata fields."""
    cleaned = _M3U_CONTROL_RE.sub(" ", value or "")
    return " ".join(cleaned.split())


def sanitize_m3u_path_line(value: str) -> str:
    """Ensure an M3U track path entry stays on a single line and cannot act as a #EXT directive."""
    cleaned = _M3U_CONTROL_RE.sub(" ", value or "").strip()
    if not cleaned:
        return "track.mp3"
    if cleaned.startswith("#"):
        return f"./{cleaned}"
    return cleaned


def render_template(
    template: FilenameTemplate,
    *,
    title: str | None,
    artist: str | None = None,
    album: str | None = None,
    index: int = 1,
    ascii_mode: bool = False,
) -> list[str]:
    """Render relative sanitized path segments (directory parts + file stem without extension)."""
    safe_title = sanitize_component(title or "Untitled", ascii_mode=ascii_mode)
    safe_artist = sanitize_component(artist, ascii_mode=ascii_mode) if artist else None
    safe_album = sanitize_component(album, ascii_mode=ascii_mode) if album else None

    if template == "title":
        return [safe_title]
    if template == "artist_title":
        if safe_artist:
            return [sanitize_component(f"{safe_artist} - {safe_title}", ascii_mode=ascii_mode)]
        return [safe_title]
    if template == "index_artist_title":
        prefix = f"{max(1, index):03d}"
        if safe_artist:
            return [
                sanitize_component(
                    f"{prefix} - {safe_artist} - {safe_title}", ascii_mode=ascii_mode
                )
            ]
        return [sanitize_component(f"{prefix} - {safe_title}", ascii_mode=ascii_mode)]
    if template == "artist_album_title":
        return [
            safe_artist or "Unknown Artist",
            safe_album or "Unknown Album",
            safe_title,
        ]
    return [safe_title]


def build_destination_path(
    output_dir: Path,
    relative_parts: list[str],
    ext: str,
    *,
    ascii_mode: bool = False,
) -> Path:
    """Build a safe destination file path constrained inside output_dir and <= 250 chars."""
    root = output_dir.resolve()
    clean_ext = ext.lstrip(".").lower()
    dirs = [sanitize_component(part, ascii_mode=ascii_mode) for part in relative_parts[:-1]]
    stem = sanitize_component(
        relative_parts[-1] if relative_parts else "Untitled", ascii_mode=ascii_mode
    )

    target_dir = root.joinpath(*dirs) if dirs else root
    candidate = (target_dir / f"{stem}.{clean_ext}").resolve()

    # Enforce Windows legacy MAX_PATH headroom (<= 250 chars)
    if len(str(candidate)) > 250:
        excess = len(str(candidate)) - 250
        new_stem_len = max(8, len(stem) - excess - 2)
        short_stem = stem[:new_stem_len].rstrip(". ") or "Track"
        candidate = (target_dir / f"{short_stem}.{clean_ext}").resolve()

    if not is_within(root, candidate):
        raise ValueError("Rendered output path escaped output directory.")
    return candidate


def resolve_collision(
    target_path: Path, behavior: DuplicateBehavior
) -> tuple[Path, bool]:
    """Resolve output filename collision. Returns (final_path, should_skip)."""
    if not target_path.exists():
        return target_path, False

    if behavior == "skip":
        return target_path, True
    if behavior == "overwrite":
        return target_path, False

    # Rename strategy: name (2).ext, name (3).ext, ...
    stem = target_path.stem
    suffix = target_path.suffix
    parent = target_path.parent
    counter = 2
    while True:
        candidate = parent / f"{stem} ({counter}){suffix}"
        if not candidate.exists():
            return candidate, False
        counter += 1


def check_free_space(target_dir: Path, estimated_bytes: int) -> None:
    """Verify target directory drive has enough space (estimate * 1.2 + 50 MB buffer)."""
    probe = target_dir.resolve()
    while not probe.exists() and probe.parent != probe:
        probe = probe.parent
    usage = shutil.disk_usage(probe)
    required = max(0, int(estimated_bytes * 1.2)) + (50 * 1024 * 1024)
    if usage.free < required:
        raise DiskFullError(
            code="DISK_FULL",
            message=(
                f"Insufficient disk space: required ~{required // (1024 * 1024)} MB, "
                f"available {usage.free // (1024 * 1024)} MB."
            ),
            details={"required_bytes": required, "free_bytes": int(usage.free)},
        )


def create_job_dir(storage: StoragePaths, job_id: str) -> Path:
    job_dir = (storage.temp_jobs / job_id).resolve()
    if not is_within(storage.temp_jobs, job_dir):
        raise ValueError("Invalid job temporary directory path.")
    job_dir.mkdir(parents=True, exist_ok=True)
    return job_dir


def cleanup_job_dir(storage: StoragePaths, job_id: str) -> None:
    job_dir = (storage.temp_jobs / job_id).resolve()
    if not is_within(storage.temp_jobs, job_dir) or job_dir == storage.temp_jobs.resolve():
        return
    shutil.rmtree(job_dir, ignore_errors=True)


def atomic_move_to_destination(
    src_file: Path,
    dest_path: Path,
    behavior: DuplicateBehavior,
) -> tuple[Path, bool]:
    """Move completed output into destination folder atomically without silent overwrite."""
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    final_path, should_skip = resolve_collision(dest_path, behavior)
    if should_skip:
        return final_path, True

    staged = dest_path.parent / f".aac_stage_{uuid.uuid4().hex}{final_path.suffix}"
    try:
        shutil.copyfile(src_file, staged)
        # Re-check collision right before replace if rename mode
        if behavior == "rename" and final_path.exists():
            final_path, _ = resolve_collision(dest_path, "rename")
        os.replace(staged, final_path)
    except Exception:
        staged.unlink(missing_ok=True)
        raise
    return final_path, False


def compute_sha256(file_path: Path) -> str:
    digest = hashlib.sha256()
    with file_path.open("rb") as fh:
        while chunk := fh.read(1024 * 1024):
            digest.update(chunk)
    return digest.hexdigest()
