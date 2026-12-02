from __future__ import annotations

import time

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.security import SessionManager
from app.main import create_app


def test_bad_host_rejected(test_settings: Settings) -> None:
    app = create_app(test_settings)
    with TestClient(app, base_url="http://127.0.0.1:8765") as tc:
        resp = tc.get("/api/v1/health", headers={"Host": "evil.com"})
        assert resp.status_code == 400


def test_foreign_origin_rejected(test_settings: Settings) -> None:
    app = create_app(test_settings)
    with TestClient(app, base_url="http://127.0.0.1:8765") as tc:
        resp = tc.get("/api/v1/health", headers={"Origin": "https://evil.com"})
        assert resp.status_code == 403
        assert resp.json()["error"]["code"] == "ORIGIN_FORBIDDEN"


def test_missing_and_wrong_session_token_rejected(test_settings: Settings) -> None:
    app = create_app(test_settings)
    with TestClient(app, base_url="http://127.0.0.1:8765") as tc:
        r_missing = tc.get("/api/v1/settings")
        assert r_missing.status_code == 401
        assert r_missing.json()["error"]["code"] == "UNAUTHORIZED"

        r_wrong = tc.get("/api/v1/settings", headers={"X-AAC-Token": "wrong-token"})
        assert r_wrong.status_code == 401


def test_cross_site_session_bootstrap_rejected(test_settings: Settings) -> None:
    app = create_app(test_settings)
    with TestClient(app, base_url="http://127.0.0.1:8765") as tc:
        resp = tc.get("/api/v1/session", headers={"Sec-Fetch-Site": "cross-site"})
        assert resp.status_code == 403
        assert resp.json()["error"]["code"] == "CROSS_SITE_FORBIDDEN"


def test_signed_url_tamper_and_expiry() -> None:
    mgr = SessionManager()
    exp, sig = mgr.sign_media_url("/api/v1/library/abc/stream", ttl_seconds=60)
    assert mgr.verify_signature("/api/v1/library/abc/stream", exp, sig) is True
    assert mgr.verify_signature("/api/v1/library/other/stream", exp, sig) is False
    assert mgr.verify_signature("/api/v1/library/abc/stream", exp + 1, sig) is False
    assert mgr.verify_signature("/api/v1/library/abc/stream", exp, "0" * 64) is False
    assert mgr.verify_signature("/api/v1/library/abc/stream", int(time.time()) - 5, sig) is False


def test_security_headers_and_no_cors_in_prod(client: TestClient) -> None:
    resp = client.get("/api/v1/health", headers={"Origin": "http://127.0.0.1:8765"})
    assert resp.status_code == 200
    assert "Content-Security-Policy" in resp.headers
    assert resp.headers["X-Content-Type-Options"] == "nosniff"
    assert resp.headers["Referrer-Policy"] == "no-referrer"
    assert resp.headers["Cross-Origin-Opener-Policy"] == "same-origin"
    assert "access-control-allow-origin" not in {k.lower() for k in resp.headers}


def test_non_loopback_host_rejected_by_settings() -> None:
    import pytest
    from pydantic import ValidationError

    with pytest.raises(ValidationError):
        Settings(host="0.0.0.0")
