from __future__ import annotations

from fastapi import APIRouter, Request

from app.core.errors import ForbiddenError
from app.core.security import SESSION_HEADER_NAME, SessionManager
from app.schemas.system import SessionResponse

router = APIRouter(tags=["session"])


@router.get("/session", response_model=SessionResponse)
def get_session_token(request: Request) -> SessionResponse:
    fetch_site = request.headers.get("sec-fetch-site", "").strip().lower()
    if fetch_site == "cross-site":
        raise ForbiddenError(
            code="CROSS_SITE_FORBIDDEN",
            message="Cross-site session bootstrap is not allowed.",
        )
    session_mgr: SessionManager = request.app.state.session
    return SessionResponse(token=session_mgr.token, header_name=SESSION_HEADER_NAME)
