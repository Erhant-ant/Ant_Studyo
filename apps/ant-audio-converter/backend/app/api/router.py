from __future__ import annotations

from fastapi import APIRouter

from app.api import (
    fs,
    health,
    history,
    jobs,
    library,
    media,
    playlists,
    profiles,
    search,
    session,
    settings,
    stats,
    system,
    usb,
    ws,
)

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health.router)
api_router.include_router(session.router)
api_router.include_router(system.router)
api_router.include_router(stats.router)
api_router.include_router(settings.router)
api_router.include_router(profiles.router)
api_router.include_router(history.router)
api_router.include_router(fs.router)
api_router.include_router(search.router)
api_router.include_router(media.router)
api_router.include_router(jobs.router)
api_router.include_router(library.router)
api_router.include_router(playlists.router)
api_router.include_router(usb.router)
api_router.include_router(ws.router)
