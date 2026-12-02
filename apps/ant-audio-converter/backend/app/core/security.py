from __future__ import annotations

import hashlib
import hmac
import secrets
import time
from collections.abc import Iterable

from fastapi import Request, status
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.responses import Response

from app.core.config import Settings
from app.core.errors import ForbiddenError, UnauthorizedError, error_envelope

SESSION_HEADER_NAME = "X-AAC-Token"
MAX_SIGNED_TTL_SECONDS = 6 * 3600  # 6 hours


class SessionManager:
    """Per-process local session token and HMAC media URL signer."""

    def __init__(self) -> None:
        self.token: str = secrets.token_urlsafe(32)
        self._hmac_key: bytes = secrets.token_bytes(32)

    def verify_token(self, candidate: str | None) -> bool:
        if not candidate or not isinstance(candidate, str):
            return False
        return hmac.compare_digest(self.token.encode("utf-8"), candidate.encode("utf-8"))

    def sign_media_url(self, path: str, ttl_seconds: int = 3600) -> tuple[int, str]:
        ttl = max(1, min(int(ttl_seconds), MAX_SIGNED_TTL_SECONDS))
        exp = int(time.time()) + ttl
        sig = self._compute_sig(path, exp)
        return exp, sig

    def verify_signature(self, path: str, exp: int, sig: str) -> bool:
        if not sig or exp < int(time.time()):
            return False
        expected = self._compute_sig(path, exp)
        return hmac.compare_digest(expected, sig)

    def _compute_sig(self, path: str, exp: int) -> str:
        payload = f"{path}|{exp}".encode()
        return hmac.new(self._hmac_key, payload, hashlib.sha256).hexdigest()


def allowed_origins(settings: Settings) -> set[str]:
    origins = {
        f"http://127.0.0.1:{settings.port}",
        f"http://localhost:{settings.port}",
    }
    if settings.dev_mode:
        for origin in settings.dev_origins:
            cleaned = origin.strip().rstrip("/")
            if cleaned:
                origins.add(cleaned)
    return origins


def is_origin_allowed(origin: str | None, allowed: Iterable[str]) -> bool:
    if origin is None:
        return True
    normalized = origin.strip().rstrip("/")
    return normalized in set(allowed)


def require_session(request: Request) -> str:
    """Dependency enforcing valid X-AAC-Token header on protected API routes."""
    session_mgr: SessionManager = request.app.state.session
    provided = request.headers.get(SESSION_HEADER_NAME)
    if not session_mgr.verify_token(provided):
        raise UnauthorizedError()
    return provided  # type: ignore[return-value]


def require_session_or_signed(request: Request) -> str:
    """Allow either valid X-AAC-Token header or valid HMAC signed exp/sig query parameters."""
    session_mgr: SessionManager = request.app.state.session
    provided = request.headers.get(SESSION_HEADER_NAME)
    if provided and session_mgr.verify_token(provided):
        return provided

    exp_raw = request.query_params.get("exp")
    sig = request.query_params.get("sig")
    if exp_raw is not None or sig is not None:
        try:
            exp = int(exp_raw or "0")
        except ValueError as exc:
            raise ForbiddenError(
                code="INVALID_SIGNATURE",
                message="Signed media URL parameters are invalid or expired.",
            ) from exc
        if not sig or not session_mgr.verify_signature(request.url.path, exp, sig):
            raise ForbiddenError(
                code="INVALID_SIGNATURE",
                message="Signed media URL parameters are invalid or expired.",
            )
        return "signed"

    raise UnauthorizedError()


class OriginGuardMiddleware(BaseHTTPMiddleware):
    """Rejects requests carrying an Origin header outside the local allowlist."""

    def __init__(self, app: object, allowed_origin_set: set[str]) -> None:
        super().__init__(app)  # type: ignore[arg-type]
        self.allowed_origins = allowed_origin_set

    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        origin = request.headers.get("origin")
        if origin is not None and not is_origin_allowed(origin, self.allowed_origins):
            return JSONResponse(
                status_code=status.HTTP_403_FORBIDDEN,
                content=error_envelope(
                    code="ORIGIN_FORBIDDEN",
                    message="Request origin is not permitted.",
                ),
            )
        return await call_next(request)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Attaches strict local security headers (CSP, nosniff, COOP, no-referrer)."""

    def __init__(self, app: object, port: int) -> None:
        super().__init__(app)  # type: ignore[arg-type]
        self.csp = (
            "default-src 'self'; "
            "script-src 'self' 'wasm-unsafe-eval'; "
            "style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data: blob:; "
            "media-src 'self' blob:; "
            f"connect-src 'self' ws://127.0.0.1:{port} ws://localhost:{port}; "
            "font-src 'self' data:; "
            "worker-src 'self' blob:; "
            "object-src 'none'; "
            "base-uri 'self'; "
            "form-action 'self'; "
            "frame-ancestors 'none'"
        )

    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        response = await call_next(request)
        # Allow Swagger UI inline/CDN only on /api/docs if needed, otherwise strict CSP
        if not request.url.path.startswith("/api/docs"):
            response.headers.setdefault("Content-Security-Policy", self.csp)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        response.headers.setdefault("Cross-Origin-Opener-Policy", "same-origin")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault(
            "Permissions-Policy",
            "camera=(), microphone=(), geolocation=(), payment=()",
        )
        response.headers.setdefault("X-Permitted-Cross-Domain-Policies", "none")
        if request.url.path == "/api/v1/session":
            response.headers.setdefault("Cache-Control", "no-store")
        return response
