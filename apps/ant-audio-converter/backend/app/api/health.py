from __future__ import annotations

from fastapi import APIRouter

from app.core.config import APP_VERSION
from app.schemas.system import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    return HealthResponse(status="ok", version=APP_VERSION)
