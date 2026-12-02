from __future__ import annotations

import uuid

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.models.base import utc_now_iso
from app.models.media import MediaItem
from app.models.playlist import Playlist, PlaylistItem


class PlaylistRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def list_with_counts(self) -> list[tuple[Playlist, int]]:
        stmt = (
            select(Playlist, func.count(PlaylistItem.id))
            .outerjoin(PlaylistItem, PlaylistItem.playlist_id == Playlist.id)
            .group_by(Playlist.id)
            .order_by(Playlist.created_at.desc())
        )
        return [(row[0], int(row[1] or 0)) for row in self.session.execute(stmt).all()]

    def get(self, playlist_id: str) -> Playlist | None:
        return self.session.get(Playlist, playlist_id)

    def get_by_name(self, name: str) -> Playlist | None:
        return self.session.scalar(select(Playlist).where(Playlist.name == name))

    def create(
        self,
        *,
        name: str,
        description: str | None = None,
        source_url: str | None = None,
    ) -> Playlist:
        now = utc_now_iso()
        playlist = Playlist(
            id=str(uuid.uuid4()),
            name=name.strip(),
            description=description.strip() if description else None,
            source_url=source_url,
            is_system=0,
            created_at=now,
            updated_at=now,
        )
        self.session.add(playlist)
        self.session.commit()
        self.session.refresh(playlist)
        return playlist

    def update(
        self, playlist: Playlist, *, name: str | None = None, description: str | None = None
    ) -> Playlist:
        if name is not None:
            playlist.name = name.strip()
        if description is not None:
            playlist.description = description.strip() or None
        playlist.updated_at = utc_now_iso()
        self.session.commit()
        self.session.refresh(playlist)
        return playlist

    def delete(self, playlist: Playlist) -> None:
        self.session.delete(playlist)
        self.session.commit()

    def list_media_items(self, playlist_id: str) -> list[MediaItem]:
        stmt = (
            select(MediaItem)
            .join(PlaylistItem, PlaylistItem.media_item_id == MediaItem.id)
            .where(PlaylistItem.playlist_id == playlist_id)
            .order_by(PlaylistItem.position.asc(), PlaylistItem.added_at.asc())
        )
        return list(self.session.scalars(stmt).all())

    def add_items(self, playlist_id: str, media_ids: list[str]) -> int:
        existing_ids = {
            row[0]
            for row in self.session.execute(
                select(PlaylistItem.media_item_id).where(PlaylistItem.playlist_id == playlist_id)
            ).all()
        }
        max_pos = self.session.scalar(
            select(func.max(PlaylistItem.position)).where(PlaylistItem.playlist_id == playlist_id)
        )
        pos = int(max_pos or 0) + 1
        now = utc_now_iso()

        added = 0
        for mid in media_ids:
            if mid in existing_ids:
                continue
            if self.session.get(MediaItem, mid) is None:
                continue
            self.session.add(
                PlaylistItem(
                    id=str(uuid.uuid4()),
                    playlist_id=playlist_id,
                    media_item_id=mid,
                    position=pos,
                    added_at=now,
                )
            )
            existing_ids.add(mid)
            pos += 1
            added += 1

        if added:
            pl = self.get(playlist_id)
            if pl:
                pl.updated_at = now
            self.session.commit()
        return added

    def remove_item(self, playlist_id: str, media_item_id: str) -> bool:
        stmt = delete(PlaylistItem).where(
            PlaylistItem.playlist_id == playlist_id,
            PlaylistItem.media_item_id == media_item_id,
        )
        res = self.session.execute(stmt)
        if res.rowcount:
            pl = self.get(playlist_id)
            if pl:
                pl.updated_at = utc_now_iso()
            self.session.commit()
            return True
        return False

    def reorder_items(self, playlist_id: str, ordered_media_ids: list[str]) -> list[MediaItem]:
        rows = list(
            self.session.scalars(
                select(PlaylistItem)
                .where(PlaylistItem.playlist_id == playlist_id)
                .order_by(PlaylistItem.position.asc())
            ).all()
        )
        by_media = {r.media_item_id: r for r in rows}
        new_order: list[PlaylistItem] = []
        seen: set[str] = set()
        for mid in ordered_media_ids:
            if mid in by_media and mid not in seen:
                new_order.append(by_media[mid])
                seen.add(mid)
        for r in rows:
            if r.media_item_id not in seen:
                new_order.append(r)
                seen.add(r.media_item_id)

        for idx, row in enumerate(new_order, start=1):
            row.position = idx
        pl = self.get(playlist_id)
        if pl:
            pl.updated_at = utc_now_iso()
        self.session.commit()
        return self.list_media_items(playlist_id)
