from __future__ import annotations

import asyncio
import contextlib

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, status

from app.api.jobs import job_to_out
from app.core.config import Settings
from app.core.database import DatabaseManager
from app.core.security import SessionManager, allowed_origins, is_origin_allowed
from app.repositories.job_repo import JobRepository
from app.services.events import EventBus

router = APIRouter(tags=["websocket"])


@router.websocket("/ws/jobs")
async def jobs_websocket(websocket: WebSocket) -> None:
    settings: Settings = websocket.app.state.settings
    session_mgr: SessionManager = websocket.app.state.session
    db_mgr: DatabaseManager = websocket.app.state.db
    event_bus: EventBus = websocket.app.state.events

    origin = websocket.headers.get("origin")
    if origin is not None and not is_origin_allowed(origin, allowed_origins(settings)):
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    token = websocket.query_params.get("token")
    if not session_mgr.verify_token(token):
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    await websocket.accept()

    with db_mgr.session_factory() as db:
        rows, _ = JobRepository(db).list_jobs(page=1, page_size=100)
        snapshot = [job_to_out(r).model_dump() for r in rows]

    await websocket.send_json({"type": "snapshot", "jobs": snapshot})

    async with event_bus.subscribe() as queue:
        async def _reader() -> None:
            while True:
                msg = await websocket.receive_text()
                if msg.strip().lower() == "ping":
                    await websocket.send_json({"type": "pong"})

        reader_task = asyncio.create_task(_reader())
        try:
            while True:
                get_task = asyncio.create_task(queue.get())
                done, _ = await asyncio.wait(
                    {reader_task, get_task},
                    timeout=25.0,
                    return_when=asyncio.FIRST_COMPLETED,
                )
                if reader_task in done:
                    get_task.cancel()
                    with contextlib.suppress(asyncio.CancelledError):
                        await get_task
                    # Propagate disconnect or exception
                    reader_task.result()
                    break
                if get_task in done:
                    event = get_task.result()
                    await websocket.send_json(event)
                else:
                    get_task.cancel()
                    with contextlib.suppress(asyncio.CancelledError):
                        await get_task
                    await websocket.send_json({"type": "heartbeat"})
        except WebSocketDisconnect:
            pass
        finally:
            reader_task.cancel()
            with contextlib.suppress(asyncio.CancelledError, WebSocketDisconnect, Exception):
                await reader_task
