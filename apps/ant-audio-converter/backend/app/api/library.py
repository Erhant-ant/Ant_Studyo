from __future__ import annotations

import asyncio
import base64
import binascii
import os
import shutil
import subprocess
import sys
import uuid
from pathlib import Path
from typing import Literal
from urllib.parse import quote

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.responses import FileResponse
from send2trash import send2trash
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationAppError
from app.core.paths import get_storage_paths, is_forbidden_path, is_within
from app.core.security import SessionManager, require_session, require_session_or_signed
from app.models.base import utc_now_iso
from app.models.media import MediaItem
from app.repositories.media_repo import MediaRepository
from app.repositories.settings_repo import SettingsRepository
from app.schemas.common import Page
from app.schemas.library import (
    BatchMetadataPatch,
    DeleteMediaResponse,
    LibraryFacetsOut,
    MediaItemOut,
    MediaMetadataPatch,
    MediaRenameRequest,
)
from app.services import file_manager, metadata

router = APIRouter(prefix="/library", tags=["library"])

_AUDIO_MIME_TYPES = {
    "mp3": "audio/mpeg",
    "wav": "audio/wav",
    "flac": "audio/flac",
    "m4a": "audio/mp4",
    "aac": "audio/aac",
    "ogg": "audio/ogg",
    "opus": "audio/opus",
    "mp4": "video/mp4",
    "mkv": "video/x-matroska",
    "webm": "video/webm",
}
_MAX_COVER_BYTES = 5 * 1024 * 1024


def media_item_to_out(
    item: MediaItem,
    session_mgr: SessionManager,
    *,
    dup_hashes: set[str] | None = None,
    dup_videos: set[str] | None = None,
) -> MediaItemOut:
    stream_path = f"/api/v1/library/{item.id}/stream"
    s_exp, s_sig = session_mgr.sign_media_url(stream_path)
    dl_path = f"/api/v1/library/{item.id}/download"
    d_exp, d_sig = session_mgr.sign_media_url(dl_path)

    cover_url: str | None = None
    if item.has_cover or item.video_id:
        c_path = f"/api/v1/library/{item.id}/cover"
        c_exp, c_sig = session_mgr.sign_media_url(c_path)
        cover_url = f"{c_path}?exp={c_exp}&sig={c_sig}"

    is_dup = False
    if dup_hashes and item.sha256 and item.sha256 in dup_hashes:
        is_dup = True
    if dup_videos and item.video_id and item.video_id in dup_videos:
        is_dup = True

    return MediaItemOut(
        id=item.id,
        job_id=item.job_id,
        video_id=item.video_id,
        source_type=item.source_type,
        source_url=item.source_url,
        file_path=item.file_path,
        file_name=item.file_name,
        format=item.format,
        codec=item.codec,
        bitrate_kbps=item.bitrate_kbps,
        sample_rate=item.sample_rate,
        channels=item.channels,
        duration_sec=item.duration_sec,
        size_bytes=item.size_bytes,
        title=item.title,
        artist=item.artist,
        album=item.album,
        album_artist=item.album_artist,
        track_number=item.track_number,
        year=item.year,
        genre=item.genre,
        has_cover=bool(item.has_cover),
        is_favorite=bool(item.is_favorite),
        sha256=item.sha256,
        file_missing=bool(item.file_missing),
        is_duplicate=is_dup,
        stream_url=f"{stream_path}?exp={s_exp}&sig={s_sig}",
        download_url=f"{dl_path}?exp={d_exp}&sig={d_sig}",
        cover_url=cover_url,
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


def _require_existing_media_file(item: MediaItem, settings: Settings) -> Path:
    resolved = Path(item.file_path).resolve()
    if is_forbidden_path(resolved.parent, settings.project_root):
        raise ForbiddenError(
            code="FORBIDDEN_PATH",
            message="Access to media file in protected directory is forbidden.",
        )
    if not resolved.is_file():
        raise NotFoundError(
            code="FILE_NOT_FOUND",
            message="Audio file is no longer present on disk.",
            details={"file_path": item.file_path},
        )
    return resolved


@router.get("", response_model=Page[MediaItemOut], dependencies=[Depends(require_session)])
def list_library(
    request: Request,
    q: str | None = Query(default=None),
    artist: str | None = Query(default=None),
    album: str | None = Query(default=None),
    fmt: str | None = Query(default=None, alias="format"),
    min_bitrate: int | None = Query(default=None, ge=0),
    favorite: bool | None = Query(default=None),
    duplicates_only: bool = Query(default=False),
    sort_by: Literal["created_at", "title", "artist", "size_bytes", "bitrate_kbps"] = Query(
        default="created_at"
    ),
    sort_dir: Literal["asc", "desc"] = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> Page[MediaItemOut]:
    repo = MediaRepository(db)
    items, total, dup_hashes, dup_videos = repo.search_library(
        q=q,
        artist=artist,
        album=album,
        fmt=fmt,
        min_bitrate=min_bitrate,
        favorite=favorite,
        duplicates_only=duplicates_only,
        sort_by=sort_by,
        sort_dir=sort_dir,
        page=page,
        page_size=page_size,
    )
    session_mgr: SessionManager = request.app.state.session
    return Page(
        items=[
            media_item_to_out(i, session_mgr, dup_hashes=dup_hashes, dup_videos=dup_videos)
            for i in items
        ],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/facets", response_model=LibraryFacetsOut, dependencies=[Depends(require_session)])
def get_library_facets(db: Session = Depends(get_db)) -> LibraryFacetsOut:
    artists, albums, formats = MediaRepository(db).facets()
    return LibraryFacetsOut(artists=artists, albums=albums, formats=formats)


@router.post(
    "/batch-metadata",
    response_model=list[MediaItemOut],
    dependencies=[Depends(require_session)],
)
def update_batch_metadata(
    payload: BatchMetadataPatch,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[MediaItemOut]:
    repo = MediaRepository(db)
    items = repo.get_many(payload.media_ids)
    if not items:
        raise NotFoundError(code="MEDIA_NOT_FOUND", message="No matching media items found.")

    patch_fields = payload.model_dump(exclude_unset=True, exclude={"media_ids"})
    now = utc_now_iso()
    updated_items: list[MediaItem] = []

    for item in items:
        file_path = _require_existing_media_file(item, settings)
        if "artist" in patch_fields:
            item.artist = (patch_fields["artist"] or "").strip() or None
        if "album" in patch_fields:
            item.album = (patch_fields["album"] or "").strip() or None
        if "album_artist" in patch_fields:
            item.album_artist = (patch_fields["album_artist"] or "").strip() or None
        if "year" in patch_fields:
            item.year = patch_fields["year"]
        if "genre" in patch_fields:
            item.genre = (patch_fields["genre"] or "").strip() or None

        tags = metadata.Tags(
            title=item.title,
            artist=item.artist,
            album=item.album,
            album_artist=item.album_artist,
            track_number=item.track_number,
            year=item.year,
            genre=item.genre,
        )
        metadata.write_tags(file_path, item.format, tags)
        item.size_bytes = file_path.stat().st_size
        item.sha256 = file_manager.compute_sha256(file_path)
        item.updated_at = now
        updated_items.append(item)

    db.commit()
    session_mgr: SessionManager = request.app.state.session
    return [media_item_to_out(i, session_mgr) for i in updated_items]


@router.get("/{media_id}", response_model=MediaItemOut, dependencies=[Depends(require_session)])
def get_media_item(
    media_id: str,
    request: Request,
    db: Session = Depends(get_db),
) -> MediaItemOut:
    repo = MediaRepository(db)
    item = repo.get(media_id)
    if item is None:
        raise NotFoundError(code="MEDIA_NOT_FOUND", message="Media item not found.")

    exists = Path(item.file_path).is_file()
    desired = 0 if exists else 1
    if item.file_missing != desired:
        item.file_missing = desired
        item.updated_at = utc_now_iso()
        db.commit()

    dup_hashes, dup_videos = repo.duplicate_sets()
    session_mgr: SessionManager = request.app.state.session
    return media_item_to_out(item, session_mgr, dup_hashes=dup_hashes, dup_videos=dup_videos)


@router.get("/{media_id}/stream", dependencies=[Depends(require_session_or_signed)])
def stream_media_item(
    media_id: str,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> FileResponse:
    item = MediaRepository(db).get(media_id)
    if item is None:
        raise NotFoundError(code="MEDIA_NOT_FOUND", message="Media item not found.")
    file_path = _require_existing_media_file(item, settings)
    mime = _AUDIO_MIME_TYPES.get(item.format.lower(), "application/octet-stream")
    return FileResponse(path=file_path, media_type=mime)


@router.get("/{media_id}/download", dependencies=[Depends(require_session_or_signed)])
def download_media_item(
    media_id: str,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> FileResponse:
    item = MediaRepository(db).get(media_id)
    if item is None:
        raise NotFoundError(code="MEDIA_NOT_FOUND", message="Media item not found.")
    file_path = _require_existing_media_file(item, settings)
    mime = _AUDIO_MIME_TYPES.get(item.format.lower(), "application/octet-stream")
    encoded_name = quote(item.file_name)
    return FileResponse(
        path=file_path,
        media_type=mime,
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{encoded_name}",
        },
    )


@router.get("/{media_id}/cover", dependencies=[Depends(require_session_or_signed)])
def get_media_cover(
    media_id: str,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> Response:
    item = MediaRepository(db).get(media_id)
    if item is None:
        raise NotFoundError(code="MEDIA_NOT_FOUND", message="Media item not found.")

    file_path = Path(item.file_path).resolve()
    if file_path.is_file():
        cover = metadata.read_cover(file_path, item.format)
        if cover is not None:
            raw_bytes, mime = cover
            return Response(content=raw_bytes, media_type=mime)

    if item.video_id:
        storage = get_storage_paths(settings.resolved_storage_dir)
        cached = (storage.thumbnails / f"{item.video_id}.jpg").resolve()
        if is_within(storage.thumbnails, cached) and cached.is_file():
            return FileResponse(cached, media_type="image/jpeg")

    raise NotFoundError(code="COVER_NOT_FOUND", message="No cover image found for this track.")


@router.patch(
    "/{media_id}/metadata",
    response_model=MediaItemOut,
    dependencies=[Depends(require_session)],
)
def update_media_metadata(
    media_id: str,
    payload: MediaMetadataPatch,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MediaItemOut:
    repo = MediaRepository(db)
    item = repo.get(media_id)
    if item is None:
        raise NotFoundError(code="MEDIA_NOT_FOUND", message="Media item not found.")

    patch_fields = payload.model_dump(exclude_unset=True)
    # Allow favorite toggling even if only updating favorite flag
    only_favorite = set(patch_fields.keys()) <= {"is_favorite"}
    if payload.is_favorite is not None:
        item.is_favorite = 1 if payload.is_favorite else 0

    if not only_favorite:
        file_path = _require_existing_media_file(item, settings)
        if "title" in patch_fields and payload.title:
            item.title = payload.title.strip()
        if "artist" in patch_fields:
            item.artist = (payload.artist or "").strip() or None
        if "album" in patch_fields:
            item.album = (payload.album or "").strip() or None
        if "album_artist" in patch_fields:
            item.album_artist = (payload.album_artist or "").strip() or None
        if "track_number" in patch_fields:
            item.track_number = payload.track_number
        if "year" in patch_fields:
            item.year = payload.year
        if "genre" in patch_fields:
            item.genre = (payload.genre or "").strip() or None

        cover_jpeg: bytes | None = None
        if payload.cover_base64:
            raw_b64 = payload.cover_base64.split(",", 1)[-1].strip()
            try:
                decoded = base64.b64decode(raw_b64, validate=True)
            except (binascii.Error, ValueError) as exc:
                raise ValidationAppError(
                    code="INVALID_COVER_IMAGE",
                    message="Cover image base64 payload is invalid.",
                ) from exc
            if len(decoded) == 0 or len(decoded) > _MAX_COVER_BYTES:
                raise ValidationAppError(
                    code="INVALID_COVER_IMAGE",
                    message="Cover image must be between 1 byte and 5 MB.",
                )
            storage = get_storage_paths(settings.resolved_storage_dir)
            work_dir = storage.temp / f"cover_{uuid.uuid4().hex}"
            work_dir.mkdir(parents=True, exist_ok=True)
            try:
                raw_img = work_dir / "upload_cover"
                raw_img.write_bytes(decoded)
                cover_jpeg = metadata.prepare_cover(
                    raw_img, work_dir, max_px=1000, square_crop=False, settings=settings
                )
            except ValueError as exc:
                raise ValidationAppError(
                    code="INVALID_COVER_IMAGE",
                    message="Provided file is not a valid image.",
                ) from exc
            finally:
                shutil.rmtree(work_dir, ignore_errors=True)

        tags = metadata.Tags(
            title=item.title,
            artist=item.artist,
            album=item.album,
            album_artist=item.album_artist,
            track_number=item.track_number,
            year=item.year,
            genre=item.genre,
        )
        metadata.write_tags(
            file_path,
            item.format,
            tags,
            cover_jpeg=cover_jpeg,
            remove_cover=payload.remove_cover,
        )
        if payload.remove_cover:
            item.has_cover = 0
        elif cover_jpeg is not None:
            item.has_cover = 1

        item.size_bytes = file_path.stat().st_size
        item.sha256 = file_manager.compute_sha256(file_path)

    item.updated_at = utc_now_iso()
    db.commit()
    db.refresh(item)
    session_mgr: SessionManager = request.app.state.session
    return media_item_to_out(item, session_mgr)


@router.patch(
    "/{media_id}/rename",
    response_model=MediaItemOut,
    dependencies=[Depends(require_session)],
)
def rename_media_file(
    media_id: str,
    payload: MediaRenameRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MediaItemOut:
    item = MediaRepository(db).get(media_id)
    if item is None:
        raise NotFoundError(code="MEDIA_NOT_FOUND", message="Media item not found.")

    src = _require_existing_media_file(item, settings)
    safe_stem = file_manager.sanitize_component(Path(payload.new_name).stem)
    dest = (src.parent / f"{safe_stem}{src.suffix}").resolve()
    if not is_within(src.parent, dest):
        raise ValidationAppError(code="INVALID_FILENAME", message="Invalid target filename.")
    if dest != src and dest.exists():
        raise ConflictError(
            code="FILE_ALREADY_EXISTS",
            message=f"A file named '{dest.name}' already exists in this folder.",
        )

    if dest != src:
        os.replace(src, dest)
        item.file_path = str(dest)
        item.file_name = dest.name
        item.updated_at = utc_now_iso()
        db.commit()
        db.refresh(item)

    session_mgr: SessionManager = request.app.state.session
    return media_item_to_out(item, session_mgr)


@router.post("/{media_id}/open-folder", dependencies=[Depends(require_session)])
def open_media_folder(
    media_id: str,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict[str, str]:
    item = MediaRepository(db).get(media_id)
    if item is None:
        raise NotFoundError(code="MEDIA_NOT_FOUND", message="Media item not found.")
    file_path = _require_existing_media_file(item, settings)

    app_settings = SettingsRepository(
        db, default_dir=settings.effective_default_output_dir
    ).get_all()
    allowed_roots = [Path(p).resolve() for p in app_settings.allowed_output_dirs]
    allowed_roots.append(Path(app_settings.default_output_dir).resolve())
    allowed_roots.append(get_storage_paths(settings.resolved_storage_dir).downloads.resolve())
    if not any(is_within(root, file_path) for root in allowed_roots):
        raise ForbiddenError(
            code="OUTPUT_DIR_NOT_ALLOWED",
            message="File is outside allowed media directories.",
        )

    if sys.platform == "win32":
        import os

        win_dir = Path(os.environ.get("SystemRoot", r"C:\Windows"))
        explorer_exe = (win_dir / "explorer.exe").resolve()
        explorer_bin = str(explorer_exe) if explorer_exe.is_file() else "explorer.exe"
        subprocess.Popen([explorer_bin, f"/select,{file_path}"], shell=False)
    return {"status": "opened", "path": str(file_path.parent)}


@router.delete(
    "/{media_id}",
    response_model=DeleteMediaResponse,
    dependencies=[Depends(require_session)],
)
async def delete_media_item(
    media_id: str,
    mode: Literal["trash", "permanent", "record_only"] = Query(default="trash"),
    confirm: bool = Query(default=False),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> DeleteMediaResponse:
    repo = MediaRepository(db)
    item = repo.get(media_id)
    if item is None:
        raise NotFoundError(code="MEDIA_NOT_FOUND", message="Media item not found.")

    if mode == "permanent" and not confirm:
        raise ValidationAppError(
            code="CONFIRM_REQUIRED",
            message="Permanent deletion requires explicit confirmation (confirm=true).",
        )

    file_path = Path(item.file_path).resolve()
    if mode in ("trash", "permanent") and file_path.is_file():
        if is_forbidden_path(file_path.parent, settings.project_root):
            raise ForbiddenError(
                code="FORBIDDEN_PATH",
                message="Cannot delete files inside protected directories.",
            )
        if mode == "trash":
            await asyncio.to_thread(send2trash, str(file_path))
        else:
            file_path.unlink(missing_ok=True)

    repo.delete_record(item)
    return DeleteMediaResponse(deleted_id=media_id, mode=mode)
