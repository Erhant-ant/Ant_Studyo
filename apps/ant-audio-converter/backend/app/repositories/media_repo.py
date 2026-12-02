from __future__ import annotations

from pathlib import Path

from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.orm import Session

from app.models.base import utc_now_iso
from app.models.media import MediaItem


class MediaRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def create(self, item: MediaItem) -> MediaItem:
        self.session.add(item)
        self.session.commit()
        self.session.refresh(item)
        return item

    def get(self, media_id: str) -> MediaItem | None:
        return self.session.get(MediaItem, media_id)

    def get_many(self, media_ids: list[str]) -> list[MediaItem]:
        if not media_ids:
            return []
        items = list(
            self.session.scalars(select(MediaItem).where(MediaItem.id.in_(media_ids))).all()
        )
        by_id = {m.id: m for m in items}
        return [by_id[mid] for mid in media_ids if mid in by_id]

    def get_by_file_path(self, file_path: str) -> MediaItem | None:
        stmt = select(MediaItem).where(MediaItem.file_path == file_path)
        return self.session.scalar(stmt)

    def find_by_video_id(self, video_id: str) -> list[MediaItem]:
        stmt = (
            select(MediaItem)
            .where(MediaItem.video_id == video_id)
            .order_by(MediaItem.created_at.desc())
        )
        return list(self.session.scalars(stmt).all())

    def stats(self) -> tuple[int, int]:
        stmt = select(
            func.count(MediaItem.id),
            func.coalesce(func.sum(MediaItem.size_bytes), 0),
        ).where(MediaItem.file_missing == 0)
        row = self.session.execute(stmt).one()
        return int(row[0] or 0), int(row[1] or 0)

    def duplicate_sets(self) -> tuple[set[str], set[str]]:
        dup_hashes = {
            row[0]
            for row in self.session.execute(
                select(MediaItem.sha256)
                .where(MediaItem.sha256.is_not(None))
                .group_by(MediaItem.sha256)
                .having(func.count(MediaItem.id) > 1)
            ).all()
            if row[0]
        }
        dup_videos = {
            row[0]
            for row in self.session.execute(
                select(MediaItem.video_id)
                .where(MediaItem.video_id.is_not(None))
                .group_by(MediaItem.video_id)
                .having(func.count(MediaItem.id) > 1)
            ).all()
            if row[0]
        }
        return dup_hashes, dup_videos

    def search_library(
        self,
        *,
        q: str | None = None,
        artist: str | None = None,
        album: str | None = None,
        fmt: str | None = None,
        min_bitrate: int | None = None,
        favorite: bool | None = None,
        duplicates_only: bool = False,
        sort_by: str = "created_at",
        sort_dir: str = "desc",
        page: int = 1,
        page_size: int = 50,
    ) -> tuple[list[MediaItem], int, set[str], set[str]]:
        stmt = select(MediaItem)
        count_stmt = select(func.count(MediaItem.id))

        filters = []
        if q and q.strip():
            term = f"%{q.strip()}%"
            filters.append(
                or_(
                    MediaItem.title.ilike(term),
                    MediaItem.artist.ilike(term),
                    MediaItem.album.ilike(term),
                    MediaItem.file_name.ilike(term),
                )
            )
        if artist and artist.strip():
            filters.append(MediaItem.artist == artist.strip())
        if album and album.strip():
            filters.append(MediaItem.album == album.strip())
        if fmt and fmt.strip():
            filters.append(MediaItem.format == fmt.strip().lower())
        if min_bitrate is not None:
            filters.append(MediaItem.bitrate_kbps >= min_bitrate)
        if favorite is True:
            filters.append(MediaItem.is_favorite == 1)
        elif favorite is False:
            filters.append(MediaItem.is_favorite == 0)

        dup_hashes, dup_videos = self.duplicate_sets()
        if duplicates_only:
            dup_clauses = []
            if dup_hashes:
                dup_clauses.append(MediaItem.sha256.in_(dup_hashes))
            if dup_videos:
                dup_clauses.append(MediaItem.video_id.in_(dup_videos))
            if not dup_clauses:
                return [], 0, dup_hashes, dup_videos
            filters.append(or_(*dup_clauses))

        if filters:
            stmt = stmt.where(*filters)
            count_stmt = count_stmt.where(*filters)

        sort_columns = {
            "created_at": MediaItem.created_at,
            "title": MediaItem.title,
            "artist": MediaItem.artist,
            "size_bytes": MediaItem.size_bytes,
            "bitrate_kbps": MediaItem.bitrate_kbps,
        }
        col = sort_columns.get(sort_by, MediaItem.created_at)
        order_expr = asc(col) if sort_dir.lower() == "asc" else desc(col)

        total = int(self.session.scalar(count_stmt) or 0)
        offset = max(0, (page - 1) * page_size)
        items = list(
            self.session.scalars(stmt.order_by(order_expr).offset(offset).limit(page_size)).all()
        )

        # Refresh file_missing flag on disk without ever auto-deleting DB records
        changed = False
        now = utc_now_iso()
        for item in items:
            exists = Path(item.file_path).is_file()
            desired_missing = 0 if exists else 1
            if item.file_missing != desired_missing:
                item.file_missing = desired_missing
                item.updated_at = now
                changed = True
        if changed:
            self.session.commit()

        return items, total, dup_hashes, dup_videos

    def facets(self) -> tuple[list[str], list[str], list[str]]:
        artists = [
            row[0]
            for row in self.session.execute(
                select(MediaItem.artist)
                .where(MediaItem.artist.is_not(None))
                .where(MediaItem.artist != "")
                .distinct()
                .order_by(MediaItem.artist.asc())
            ).all()
            if row[0]
        ]
        albums = [
            row[0]
            for row in self.session.execute(
                select(MediaItem.album)
                .where(MediaItem.album.is_not(None))
                .where(MediaItem.album != "")
                .distinct()
                .order_by(MediaItem.album.asc())
            ).all()
            if row[0]
        ]
        formats = [
            row[0]
            for row in self.session.execute(
                select(MediaItem.format).distinct().order_by(MediaItem.format.asc())
            ).all()
            if row[0]
        ]
        return artists, albums, formats

    def delete_record(self, item: MediaItem) -> None:
        self.session.delete(item)
        self.session.commit()
