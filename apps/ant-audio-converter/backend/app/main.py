from __future__ import annotations

import mimetypes
from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.api.router import api_router
from app.core.config import APP_NAME, APP_VERSION, Settings, get_settings, set_settings_override
from app.core.database import DatabaseManager
from app.core.errors import NotFoundError, register_exception_handlers
from app.core.logging import configure_logging
from app.core.migrations import run_migrations, seed_defaults
from app.core.paths import ensure_storage_dirs, is_within
from app.core.security import (
    OriginGuardMiddleware,
    SecurityHeadersMiddleware,
    SessionManager,
    allowed_origins,
)
from app.services.events import EventBus
from app.services.queue_manager import QueueManager

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/javascript", ".mjs")
mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("font/ttf", ".ttf")
mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("application/json", ".json")


def create_app(settings: Settings | None = None) -> FastAPI:
    active_settings = settings or get_settings()
    if settings is not None:
        set_settings_override(settings)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        storage = ensure_storage_dirs(active_settings.resolved_storage_dir)
        configure_logging(storage.logs, active_settings.log_level)

        run_migrations(storage.db_file)
        db_mgr = DatabaseManager(storage.db_file)
        with db_mgr.session_factory() as session:
            seed_defaults(session, default_dir=active_settings.effective_default_output_dir)

        event_bus = EventBus()
        queue_mgr = QueueManager(db_mgr, storage, active_settings, event_bus)

        app.state.settings = active_settings
        app.state.storage = storage
        app.state.db = db_mgr
        app.state.session = SessionManager()
        app.state.events = event_bus
        app.state.queue = queue_mgr

        await queue_mgr.startup()
        try:
            yield
        finally:
            await queue_mgr.shutdown()
            db_mgr.dispose()

    app = FastAPI(
        title=APP_NAME,
        version=APP_VERSION,
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        redoc_url=None,
        lifespan=lifespan,
    )

    # Security middlewares (outermost executes first)
    app.add_middleware(SecurityHeadersMiddleware, port=active_settings.port)
    origin_set = allowed_origins(active_settings)
    app.add_middleware(OriginGuardMiddleware, allowed_origin_set=origin_set)
    if active_settings.dev_mode:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=sorted(origin_set),
            allow_credentials=False,
            allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
            allow_headers=["X-AAC-Token", "Content-Type", "X-Filename"],
        )
    app.add_middleware(
        TrustedHostMiddleware,
        allowed_hosts=["127.0.0.1", "localhost", "[::1]"],
    )

    register_exception_handlers(app)
    app.include_router(api_router)

    # Optional production SPA static file serving
    web_dir = active_settings.frontend_build_dir
    if web_dir.is_dir() and (web_dir / "index.html").is_file():
        @app.get("/{full_path:path}", include_in_schema=False)
        async def serve_spa(full_path: str) -> FileResponse:
            if full_path.startswith("api/"):
                raise NotFoundError(code="NOT_FOUND", message="API endpoint not found.")
            candidate = (web_dir / full_path).resolve()
            if full_path and is_within(web_dir, candidate) and candidate.is_file():
                return FileResponse(candidate)
            return FileResponse(web_dir / "index.html")

    return app


def run() -> None:
    settings = get_settings()
    app = create_app(settings)
    uvicorn.run(
        app,
        host=settings.host,
        port=settings.port,
        log_config=None,
        access_log=False,
    )


if __name__ == "__main__":
    run()
