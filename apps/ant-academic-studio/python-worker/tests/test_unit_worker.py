"""Fast unit, security, memory-manager, and NDJSON stdio protocol tests for python-worker."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import threading
import time
from pathlib import Path

import pytest

WORKER_ROOT = Path(__file__).resolve().parents[1]
if str(WORKER_ROOT) not in sys.path:
    sys.path.insert(0, str(WORKER_ROOT))

from adapters.base import BaseHfAdapter, JobCancelledError, check_cancelled  # noqa: E402
from adapters.hf_offline import REQUIRED_OFFLINE_ENV, enforce_offline_hf_env  # noqa: E402
from adapters.ollama_adapter import (  # noqa: E402
    DEFAULT_OLLAMA_MODEL,
    SecurityPolicyError,
    is_blocked_ollama_model,
    validate_loopback_ollama_url,
    validate_ollama_model,
)
from memory_manager import ModelMemoryManager  # noqa: E402


class _DummyAdapter(BaseHfAdapter):
    def __init__(self, key: str) -> None:
        super().__init__()
        self.key = key  # type: ignore[assignment]
        self.hf_id = f"dummy/{key}"
        self.role = "Dummy test adapter"
        self.load_calls = 0
        self.unload_calls = 0

    def _load_from_snapshot(self, snapshot_path: str) -> None:
        self.load_calls += 1

    def _release_resources(self) -> None:
        self.unload_calls += 1

    def probe(self, text: str, cancel_event=None, on_progress=None):
        return {"ok": True, "text": text}


def test_loopback_ollama_url_policy() -> None:
    assert validate_loopback_ollama_url("http://127.0.0.1:11434/") == "http://127.0.0.1:11434"
    assert validate_loopback_ollama_url("http://localhost:11434") == "http://localhost:11434"

    for bad_url in (
        "https://api.openai.com",
        "http://192.168.1.50:11434",
        "http://127.0.0.1:11434@evil.test",
        "http://127.0.0.1:8080",
        "https://127.0.0.1:11434",
    ):
        with pytest.raises(SecurityPolicyError):
            validate_loopback_ollama_url(bad_url)


def test_blocked_ollama_models_policy() -> None:
    assert validate_ollama_model(DEFAULT_OLLAMA_MODEL) == "qwen3.5:4b"
    assert is_blocked_ollama_model("deepseek-v4-pro-9b-heretic:latest") is True
    assert is_blocked_ollama_model("custom-uncensored:7b") is True

    with pytest.raises(SecurityPolicyError):
        validate_ollama_model("deepseek-v4-pro-9b-heretic:latest")

    with pytest.raises(SecurityPolicyError):
        validate_ollama_model("")


def test_offline_hf_env_enforced() -> None:
    enforce_offline_hf_env()
    for key, expected in REQUIRED_OFFLINE_ENV.items():
        assert os.environ.get(key) == expected


def test_cooperative_cancellation_raises() -> None:
    ev = threading.Event()
    check_cancelled(ev)
    ev.set()
    with pytest.raises(JobCancelledError):
        check_cancelled(ev)


def test_memory_manager_profile_eviction_and_idle_unload() -> None:
    mgr = ModelMemoryManager(initial_profile="balanced")
    try:
        d1 = _DummyAdapter("berturk")
        d2 = _DummyAdapter("xlmr")
        d3 = _DummyAdapter("minilm")
        mgr._adapters = {"berturk": d1, "xlmr": d2, "minilm": d3}

        # Simulate loaded berturk at t=100
        d1._loaded = True
        d1._last_used_epoch = 100.0

        # Balanced profile cap = 1 -> preparing for xlmr must evict berturk
        evicted = mgr.prepare_for_model("xlmr")
        assert evicted == ["berturk"]
        assert not d1.is_loaded

        # Economic mode immediately unloads after job
        mgr.set_profile("economic")
        d2._loaded = True
        d2._last_used_epoch = 200.0
        unloaded_after = mgr.post_job_cleanup("xlmr")
        assert unloaded_after == ["xlmr"]
        assert not d2.is_loaded

        # Idle reaper unloads after timeout
        mgr.set_profile("high_performance")
        d3._loaded = True
        d3._last_used_epoch = 1000.0
        assert mgr.evict_idle_once(now_epoch=1100.0) == []
        assert mgr.evict_idle_once(now_epoch=1350.0) == ["minilm"]
        assert not d3.is_loaded
    finally:
        mgr.shutdown()


def test_ndjson_stdio_worker_lifecycle_and_turkish_utf8() -> None:
    """Spawns real worker.py and validates fast startup, health, profile, and clean shutdown."""
    worker_py = WORKER_ROOT / "worker.py"
    env = os.environ.copy()
    env["PYTHONUTF8"] = "1"
    env["PYTHONIOENCODING"] = "utf-8"

    t0 = time.perf_counter()
    proc = subprocess.Popen(
        [sys.executable, str(worker_py)],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        env=env,
    )
    try:
        assert proc.stdin is not None and proc.stdout is not None

        def rpc(req: dict) -> dict:
            proc.stdin.write(json.dumps(req, ensure_ascii=False) + "\n")
            proc.stdin.flush()
            line = proc.stdout.readline()
            assert line, f"Worker closed stdout unexpectedly. stderr={proc.stderr.read()}"
            return json.loads(line)

        health_resp = rpc({"id": "h-1", "action": "health", "payload": {}})
        startup_ms = int((time.perf_counter() - t0) * 1000)
        assert health_resp["event"] == "result"
        assert health_resp["data"]["offline_enforced"] is True
        assert health_resp["data"]["trust_remote_code"] is False
        assert health_resp["data"]["profile"] == "balanced"
        assert len(health_resp["data"]["models"]) == 3
        # Worker must start cleanly without importing PyTorch eagerly (< 5s even on cold disk)
        assert startup_ms < 5000

        # Switch to economic profile
        prof_resp = rpc(
            {"id": "p-1", "action": "set_profile", "payload": {"profile": "economic"}}
        )
        assert prof_resp["event"] == "result"
        assert prof_resp["data"]["profile"] == "economic"

        # Reject non-loopback endpoint in health check
        bad_resp = rpc(
            {
                "id": "bad-1",
                "action": "health",
                "payload": {"ollama_endpoint": "https://evil.example.com"},
            }
        )
        assert bad_resp["event"] == "error"
        assert bad_resp["data"]["code"] == "SECURITY_ERROR"

        # Reject blocked model via ollama_generate
        blocked_resp = rpc(
            {
                "id": "blk-1",
                "action": "ollama_generate",
                "payload": {
                    "model": "deepseek-v4-pro-9b-heretic:latest",
                    "prompt": "İstanbul testi",
                },
            }
        )
        assert blocked_resp["event"] == "error"
        assert blocked_resp["data"]["code"] == "SECURITY_ERROR"

        # Clean shutdown
        shut_resp = rpc({"id": "s-1", "action": "shutdown", "payload": {}})
        assert shut_resp["event"] == "result"
        assert shut_resp["data"]["shutdown"] is True
        assert proc.wait(timeout=5) == 0
    finally:
        if proc.poll() is None:
            proc.kill()
            proc.wait(timeout=5)
