from __future__ import annotations

import asyncio
import json
import re
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import FileResponse
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.core.errors import NotFoundError, ValidationAppError
from app.core.paths import get_storage_paths, is_within
from app.core.security import SessionManager, require_session, require_session_or_signed
from app.models.base import utc_now_iso
from app.models.history import DownloadHistory, SearchHistory
from app.models.media import MediaItem
from app.repositories.settings_repo import SettingsRepository
from app.schemas.search import (
    SearchHistoryOut,
    SearchSuggestResponse,
    SuggestItem,
    YouTubeSearchRequest,
    YouTubeSearchResponse,
    YouTubeSearchResultItem,
)
from app.services import downloader, youtube_search

router = APIRouter(prefix="/search", tags=["search"])

_VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
_MAX_HISTORY_ROWS = 100
_TR_FOLD_TRANS = str.maketrans("çğıöşü", "cgiosu")


def _fold_tr(value: str) -> str:
    lowered = (value or "").replace("İ", "i").replace("I", "ı").lower()
    return " ".join(lowered.translate(_TR_FOLD_TRANS).split()).strip()


@router.get(
    "/suggest",
    response_model=SearchSuggestResponse,
    dependencies=[Depends(require_session)],
)
async def suggest_queries(
    q: str = Query(default="", max_length=120),
    online: bool = Query(default=True),
    limit: int = Query(default=10, ge=1, le=20),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> SearchSuggestResponse:
    cleaned = " ".join((q or "").split()).strip()
    suggestions: list[SuggestItem] = []
    seen: set[str] = set()

    def _add(text: str, source: str) -> bool:
        norm = " ".join(text.split()).strip()
        if not norm:
            return False
        low = norm.lower()
        if low in seen or len(suggestions) >= limit:
            return False
        seen.add(low)
        suggestions.append(SuggestItem(text=norm, source=source))  # type: ignore[arg-type]
        return True

    # Gather local candidates from search history, media library, and download history
    raw_candidates: list[tuple[str, str, int, int]] = []
    hist_rows = db.scalars(
        select(SearchHistory).order_by(desc(SearchHistory.created_at)).limit(120)
    ).all()
    for idx, row in enumerate(hist_rows):
        if row.query:
            raw_candidates.append((row.query, "history", 3, idx))

    lib_rows = db.scalars(
        select(MediaItem).order_by(desc(MediaItem.created_at)).limit(120)
    ).all()
    for idx, item in enumerate(lib_rows):
        if item.title:
            raw_candidates.append((item.title, "library", 2, idx))
        if item.artist:
            raw_candidates.append((item.artist, "library", 2, idx))

    dl_rows = db.scalars(
        select(DownloadHistory).order_by(desc(DownloadHistory.created_at)).limit(100)
    ).all()
    for idx, dl in enumerate(dl_rows):
        if dl.title:
            raw_candidates.append((dl.title, "history", 1, idx))

    ranked_local: list[tuple[str, str]] = []
    if cleaned:
        folded_q = _fold_tr(cleaned)
        tokens = folded_q.split()
        scored: list[tuple[tuple[int, int, int, int], str, str]] = []
        for text, src, prio, recency in raw_candidates:
            folded_cand = _fold_tr(text)
            if not folded_cand or not all(tok in folded_cand for tok in tokens):
                continue
            starts_full = 1 if folded_cand.startswith(folded_q) else 0
            starts_tok = 1 if tokens and folded_cand.startswith(tokens[0]) else 0
            scored.append(((starts_full, starts_tok, prio, -recency), text, src))
        scored.sort(key=lambda item: item[0], reverse=True)
        ranked_local = [(text, src) for _, text, src in scored]
    else:
        ranked_local = [(text, src) for text, src, _, _ in raw_candidates]

    # When online predictions are active for a query, keep room for fresh YouTube predictions
    local_cap = max(2, limit // 3) if (online and cleaned) else limit
    overflow_local: list[tuple[str, str]] = []
    added_local = 0
    for text, src in ranked_local:
        if added_local < local_cap and _add(text, src):
            added_local += 1
        else:
            overflow_local.append((text, src))

    # Live YouTube autocomplete predictions when online=True and query >= 1 char
    online_used = False
    if online and cleaned:
        app_settings = SettingsRepository(
            db, default_dir=settings.effective_default_output_dir
        ).get_all()
        yt_preds = await asyncio.to_thread(
            youtube_search.fetch_youtube_suggestions,
            cleaned,
            lang=app_settings.language,
            limit=limit,
        )
        if yt_preds:
            online_used = True
            for pred in yt_preds:
                _add(pred, "youtube")

    # Backfill remaining slots from local matches if offline or YouTube returned fewer results
    for text, src in overflow_local:
        if len(suggestions) >= limit:
            break
        _add(text, src)

    return SearchSuggestResponse(
        query=cleaned,
        online_used=online_used,
        suggestions=suggestions[:limit],
    )


@router.post("", response_model=YouTubeSearchResponse, dependencies=[Depends(require_session)])
async def search_youtube_videos(
    payload: YouTubeSearchRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> YouTubeSearchResponse:
    raw_results = await asyncio.to_thread(youtube_search.search_youtube, payload, settings)

    # Record clean search history entry (deduplicate case-insensitively and cap table size)
    clean_q = " ".join(payload.query.split()).strip()
    filters_snapshot = {
        "content_type": payload.content_type,
        "sort_by": payload.sort_by,
        "upload_date": payload.upload_date,
        "duration": payload.duration,
        "hd_only": payload.hd_only,
        "subtitles_only": payload.subtitles_only,
        "creative_commons_only": payload.creative_commons_only,
    }
    if payload.save_history and clean_q:
        now = utc_now_iso()
        existing = db.scalars(
            select(SearchHistory).where(SearchHistory.query.ilike(clean_q))
        ).all()
        for old in existing:
            db.delete(old)
        db.add(
            SearchHistory(
                id=str(uuid.uuid4()),
                query=clean_q,
                filters_json=json.dumps(filters_snapshot),
                result_count=len(raw_results),
                created_at=now,
            )
        )
        db.flush()
        all_hist = db.scalars(
            select(SearchHistory).order_by(desc(SearchHistory.created_at))
        ).all()
        for stale in all_hist[_MAX_HISTORY_ROWS:]:
            db.delete(stale)
        db.commit()

    video_ids = [r.id for r in raw_results if r.kind == "video"]
    downloaded_map: dict[str, set[str]] = {}
    history_vids: set[str] = set()
    if video_ids:
        media_rows = db.scalars(
            select(MediaItem).where(MediaItem.video_id.in_(video_ids))
        ).all()
        for m in media_rows:
            if m.video_id and Path(m.file_path).is_file():
                downloaded_map.setdefault(m.video_id, set()).add(m.format.lower())
        hist_rows = db.scalars(
            select(DownloadHistory).where(
                DownloadHistory.video_id.in_(video_ids),
                DownloadHistory.status == "completed",
            )
        ).all()
        for h in hist_rows:
            if h.video_id:
                history_vids.add(h.video_id)

    session_mgr: SessionManager = request.app.state.session
    items: list[YouTubeSearchResultItem] = []
    for r in raw_results:
        proxy_url: str | None = None
        if r.proxy_video_id and _VIDEO_ID_RE.match(r.proxy_video_id):
            t_path = f"/api/v1/search/thumbnail/{r.proxy_video_id}"
            t_exp, t_sig = session_mgr.sign_media_url(t_path)
            proxy_url = f"{t_path}?exp={t_exp}&sig={t_sig}"

        fmts = sorted(downloaded_map.get(r.id, set()))
        already = bool(fmts) or (r.id in history_vids)
        items.append(
            YouTubeSearchResultItem(
                kind=r.kind,  # type: ignore[arg-type]
                id=r.id,
                title=r.title,
                channel=r.channel,
                duration_sec=r.duration_sec,
                view_count=r.view_count,
                upload_date=r.upload_date,
                canonical_url=r.canonical_url,
                thumbnail_url=r.thumbnail_url,
                thumbnail_proxy_url=proxy_url,
                already_downloaded=already,
                downloaded_formats=fmts,
            )
        )

    return YouTubeSearchResponse(
        query=clean_q,
        applied_filters=filters_snapshot,
        total=len(items),
        results=items,
    )


@router.get(
    "/history",
    response_model=list[SearchHistoryOut],
    dependencies=[Depends(require_session)],
)
def list_search_history(
    limit: int = Query(default=20, ge=1, le=50),
    db: Session = Depends(get_db),
) -> list[SearchHistoryOut]:
    rows = db.scalars(
        select(SearchHistory).order_by(desc(SearchHistory.created_at)).limit(limit)
    ).all()
    out: list[SearchHistoryOut] = []
    for r in rows:
        try:
            filters = json.loads(r.filters_json or "{}")
            if not isinstance(filters, dict):
                filters = {}
        except json.JSONDecodeError:
            filters = {}
        out.append(
            SearchHistoryOut(
                id=r.id,
                query=r.query,
                filters=filters,
                result_count=r.result_count,
                created_at=r.created_at,
            )
        )
    return out


@router.delete("/history", dependencies=[Depends(require_session)])
def clear_search_history(db: Session = Depends(get_db)) -> dict[str, int]:
    rows = db.scalars(select(SearchHistory)).all()
    count = len(rows)
    for r in rows:
        db.delete(r)
    db.commit()
    return {"deleted": count}


@router.delete("/history/{item_id}", dependencies=[Depends(require_session)])
def delete_search_history_item(item_id: str, db: Session = Depends(get_db)) -> dict[str, str]:
    row = db.get(SearchHistory, item_id)
    if row is None:
        raise NotFoundError(code="NOT_FOUND", message="Search history entry not found.")
    db.delete(row)
    db.commit()
    return {"deleted_id": item_id}


@router.get("/thumbnail/{video_id}", dependencies=[Depends(require_session_or_signed)])
async def get_search_thumbnail(
    video_id: str,
    settings: Settings = Depends(get_settings),
) -> FileResponse:
    if not _VIDEO_ID_RE.match(video_id):
        raise ValidationAppError(code="INVALID_VIDEO_ID", message="Invalid video ID.")
    storage = get_storage_paths(settings.resolved_storage_dir)
    thumb_path = (storage.thumbnails / f"{video_id}.jpg").resolve()
    if (
        is_within(storage.thumbnails, thumb_path)
        and thumb_path.is_file()
        and thumb_path.stat().st_size > 0
    ):
        return FileResponse(thumb_path, media_type="image/jpeg")

    for variant in ("hqdefault.jpg", "mqdefault.jpg", "default.jpg"):
        remote_url = f"https://i.ytimg.com/vi/{video_id}/{variant}"
        cached = await asyncio.to_thread(
            downloader.fetch_thumbnail,
            remote_url,
            video_id,
            storage.thumbnails,
            work_dir=storage.temp,
            settings=settings,
        )
        if cached is not None and cached.is_file():
            return FileResponse(cached, media_type="image/jpeg")

    raise NotFoundError(code="THUMBNAIL_NOT_FOUND", message="Thumbnail could not be loaded.")
