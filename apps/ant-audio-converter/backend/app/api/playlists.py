from __future__ import annotations

from urllib.parse import quote

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.orm import Session

from app.api.library import media_item_to_out
from app.core.database import get_db
from app.core.errors import ConflictError, NotFoundError
from app.core.security import SessionManager, require_session
from app.repositories.media_repo import MediaRepository
from app.repositories.playlist_repo import PlaylistRepository
from app.schemas.playlists import (
    PlaylistCreate,
    PlaylistDetailOut,
    PlaylistItemsRequest,
    PlaylistOut,
    PlaylistUpdate,
)

router = APIRouter(prefix="/playlists", tags=["playlists"], dependencies=[Depends(require_session)])


@router.get("", response_model=list[PlaylistOut])
def list_playlists(db: Session = Depends(get_db)) -> list[PlaylistOut]:
    rows = PlaylistRepository(db).list_with_counts()
    return [
        PlaylistOut(
            id=pl.id,
            name=pl.name,
            description=pl.description,
            source_url=pl.source_url,
            is_system=bool(pl.is_system),
            item_count=count,
            created_at=pl.created_at,
            updated_at=pl.updated_at,
        )
        for pl, count in rows
    ]


@router.post("", response_model=PlaylistOut, status_code=status.HTTP_201_CREATED)
def create_playlist(payload: PlaylistCreate, db: Session = Depends(get_db)) -> PlaylistOut:
    repo = PlaylistRepository(db)
    if repo.get_by_name(payload.name.strip()) is not None:
        raise ConflictError(
            code="PLAYLIST_EXISTS",
            message="A playlist with this name already exists.",
        )
    pl = repo.create(
        name=payload.name,
        description=payload.description,
        source_url=payload.source_url,
    )
    return PlaylistOut(
        id=pl.id,
        name=pl.name,
        description=pl.description,
        source_url=pl.source_url,
        is_system=bool(pl.is_system),
        item_count=0,
        created_at=pl.created_at,
        updated_at=pl.updated_at,
    )


@router.get("/{playlist_id}", response_model=PlaylistDetailOut)
def get_playlist(
    playlist_id: str,
    request: Request,
    db: Session = Depends(get_db),
) -> PlaylistDetailOut:
    repo = PlaylistRepository(db)
    pl = repo.get(playlist_id)
    if pl is None:
        raise NotFoundError(code="PLAYLIST_NOT_FOUND", message="Playlist not found.")
    media_items = repo.list_media_items(playlist_id)
    dup_hashes, dup_videos = MediaRepository(db).duplicate_sets()
    session_mgr: SessionManager = request.app.state.session
    return PlaylistDetailOut(
        id=pl.id,
        name=pl.name,
        description=pl.description,
        source_url=pl.source_url,
        is_system=bool(pl.is_system),
        item_count=len(media_items),
        created_at=pl.created_at,
        updated_at=pl.updated_at,
        items=[
            media_item_to_out(m, session_mgr, dup_hashes=dup_hashes, dup_videos=dup_videos)
            for m in media_items
        ],
    )


@router.patch("/{playlist_id}", response_model=PlaylistOut)
def update_playlist(
    playlist_id: str,
    payload: PlaylistUpdate,
    db: Session = Depends(get_db),
) -> PlaylistOut:
    repo = PlaylistRepository(db)
    pl = repo.get(playlist_id)
    if pl is None:
        raise NotFoundError(code="PLAYLIST_NOT_FOUND", message="Playlist not found.")
    if payload.name is not None:
        existing = repo.get_by_name(payload.name.strip())
        if existing is not None and existing.id != pl.id:
            raise ConflictError(
                code="PLAYLIST_EXISTS",
                message="Another playlist with this name already exists.",
            )
    updated = repo.update(pl, name=payload.name, description=payload.description)
    count = len(repo.list_media_items(playlist_id))
    return PlaylistOut(
        id=updated.id,
        name=updated.name,
        description=updated.description,
        source_url=updated.source_url,
        is_system=bool(updated.is_system),
        item_count=count,
        created_at=updated.created_at,
        updated_at=updated.updated_at,
    )


@router.delete("/{playlist_id}", response_model=dict[str, str])
def delete_playlist(playlist_id: str, db: Session = Depends(get_db)) -> dict[str, str]:
    repo = PlaylistRepository(db)
    pl = repo.get(playlist_id)
    if pl is None:
        raise NotFoundError(code="PLAYLIST_NOT_FOUND", message="Playlist not found.")
    repo.delete(pl)
    return {"deleted_id": playlist_id}


@router.post("/{playlist_id}/items", response_model=dict[str, int])
def add_playlist_items(
    playlist_id: str,
    payload: PlaylistItemsRequest,
    db: Session = Depends(get_db),
) -> dict[str, int]:
    repo = PlaylistRepository(db)
    if repo.get(playlist_id) is None:
        raise NotFoundError(code="PLAYLIST_NOT_FOUND", message="Playlist not found.")
    added = repo.add_items(playlist_id, payload.media_ids)
    return {"added": added}


@router.delete("/{playlist_id}/items/{media_id}", response_model=dict[str, bool])
def remove_playlist_item(
    playlist_id: str,
    media_id: str,
    db: Session = Depends(get_db),
) -> dict[str, bool]:
    repo = PlaylistRepository(db)
    if repo.get(playlist_id) is None:
        raise NotFoundError(code="PLAYLIST_NOT_FOUND", message="Playlist not found.")
    removed = repo.remove_item(playlist_id, media_id)
    return {"removed": removed}


@router.post("/{playlist_id}/reorder", response_model=PlaylistDetailOut)
def reorder_playlist_items(
    playlist_id: str,
    payload: PlaylistItemsRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> PlaylistDetailOut:
    repo = PlaylistRepository(db)
    pl = repo.get(playlist_id)
    if pl is None:
        raise NotFoundError(code="PLAYLIST_NOT_FOUND", message="Playlist not found.")
    items = repo.reorder_items(playlist_id, payload.media_ids)
    session_mgr: SessionManager = request.app.state.session
    return PlaylistDetailOut(
        id=pl.id,
        name=pl.name,
        description=pl.description,
        source_url=pl.source_url,
        is_system=bool(pl.is_system),
        item_count=len(items),
        created_at=pl.created_at,
        updated_at=pl.updated_at,
        items=[media_item_to_out(m, session_mgr) for m in items],
    )


@router.get("/{playlist_id}/m3u")
def export_playlist_m3u(playlist_id: str, db: Session = Depends(get_db)) -> Response:
    from app.services.file_manager import (
        sanitize_component,
        sanitize_m3u_field,
        sanitize_m3u_path_line,
    )

    repo = PlaylistRepository(db)
    pl = repo.get(playlist_id)
    if pl is None:
        raise NotFoundError(code="PLAYLIST_NOT_FOUND", message="Playlist not found.")
    items = repo.list_media_items(playlist_id)
    safe_playlist_name = sanitize_m3u_field(pl.name) or "Playlist"
    lines = ["#EXTM3U", f"#PLAYLIST:{safe_playlist_name}"]
    for item in items:
        dur = int(round(item.duration_sec)) if item.duration_sec else -1
        safe_artist = sanitize_m3u_field(item.artist)
        safe_title = sanitize_m3u_field(item.title) or "Untitled"
        label = f"{safe_artist} - {safe_title}" if safe_artist else safe_title
        lines.append(f"#EXTINF:{dur},{label}")
        lines.append(sanitize_m3u_path_line(item.file_name))
    content = "\n".join(lines) + "\n"
    safe_filename = sanitize_component(pl.name, ascii_mode=False)
    ascii_fallback = sanitize_component(pl.name, ascii_mode=True)
    encoded = quote(f"{safe_filename}.m3u8")
    return Response(
        content=content.encode("utf-8"),
        media_type="audio/x-mpegurl; charset=utf-8",
        headers={
            "Content-Disposition": (
                f'attachment; filename="{ascii_fallback}.m3u8"; filename*=UTF-8\'\'{encoded}'
            )
        },
    )
