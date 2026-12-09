"""Mandatory real local AI model inference tests (Phase 4 — zero mocks).

Verifies real offline loading, inference, memory unloading, and cancellation against:
1. sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2
2. ads2009/turkish-ai-text-detector-berturk-v2
3. ertoluk/ai-metin-dedektor (XLM-RoBERTa)
4. Localhost Ollama qwen3.5:4b (think:false, JSON Schema, cancellation, keep_alive:0 unload)
"""

from __future__ import annotations

import sys
import threading
import time
from pathlib import Path

import pytest

WORKER_ROOT = Path(__file__).resolve().parents[1]
if str(WORKER_ROOT) not in sys.path:
    sys.path.insert(0, str(WORKER_ROOT))

from adapters.base import JobCancelledError  # noqa: E402
from adapters.ollama_adapter import (  # noqa: E402
    DEFAULT_OLLAMA_MODEL,
    generate_ollama_structured,
    probe_ollama_status,
    unload_ollama_model,
)
from memory_manager import ModelMemoryManager  # noqa: E402
from protocol import OllamaGeneratePayload  # noqa: E402
from worker import DEFAULT_QWEN_PROBE_SCHEMA, DEFAULT_TURKISH_PROBE_TEXT  # noqa: E402


@pytest.mark.real_inference
def test_real_minilm_offline_inference_and_unload() -> None:
    mgr = ModelMemoryManager(initial_profile="economic")
    try:
        adapter = mgr.get_adapter("minilm")
        status = adapter.status_snapshot()
        assert status.cached_locally, "MiniLM local HF cache must exist"

        result = adapter.probe(DEFAULT_TURKISH_PROBE_TEXT)
        assert result["offline"] is True
        assert result["trust_remote_code"] is False
        assert result["embedding_dim"] == 384
        assert -1.0 <= result["cosine_similarity_sample"] <= 1.0
        assert result["inference_ms"] >= 0

        unloaded = mgr.unload_model("minilm")
        assert unloaded["was_loaded"] is True
        assert not adapter.is_loaded
    finally:
        mgr.shutdown()


@pytest.mark.real_inference
def test_real_berturk_offline_inference_and_unload() -> None:
    mgr = ModelMemoryManager(initial_profile="economic")
    try:
        adapter = mgr.get_adapter("berturk")
        assert adapter.status_snapshot().cached_locally, "BERTurk v2 local HF cache must exist"

        result = adapter.probe(DEFAULT_TURKISH_PROBE_TEXT)
        assert result["offline"] is True
        assert result["trust_remote_code"] is False
        assert result["calibrated"] is False
        assert result["norm_v2_verified"] is False
        assert len(result["raw_logits"]) == 2
        assert result["token_count"] > 5

        unloaded = mgr.unload_model("berturk")
        assert unloaded["was_loaded"] is True
        assert not adapter.is_loaded
    finally:
        mgr.shutdown()


@pytest.mark.real_inference
def test_real_xlmr_offline_inference_and_unload() -> None:
    mgr = ModelMemoryManager(initial_profile="economic")
    try:
        adapter = mgr.get_adapter("xlmr")
        assert adapter.status_snapshot().cached_locally, "XLM-R local HF cache must exist"

        result = adapter.probe(DEFAULT_TURKISH_PROBE_TEXT)
        assert result["offline"] is True
        assert result["trust_remote_code"] is False
        assert result["calibrated"] is False
        assert len(result["raw_logits"]) == 2
        assert result["token_count"] > 5

        unloaded = mgr.unload_model("xlmr")
        assert unloaded["was_loaded"] is True
        assert not adapter.is_loaded
    finally:
        mgr.shutdown()


@pytest.mark.real_inference
def test_real_ndjson_subprocess_loads_model_without_windows_stdin_deadlock() -> None:
    """Regression: a blocking stdin reader thread deadlocked numpy DLL init on Windows.

    Spawns the real worker, keeps stdin OPEN (exactly like the Rust supervisor), and
    requires a real MiniLM probe + clean unload/shutdown within strict timeouts.
    """
    import json
    import os
    import queue as _queue
    import subprocess

    env = os.environ.copy()
    env["PYTHONUTF8"] = "1"
    env["PYTHONIOENCODING"] = "utf-8"
    proc = subprocess.Popen(
        [sys.executable, "-u", str(WORKER_ROOT / "worker.py")],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
        encoding="utf-8",
        env=env,
    )
    lines: _queue.Queue[str] = _queue.Queue()

    def pump() -> None:
        assert proc.stdout is not None
        for line in proc.stdout:
            lines.put(line)

    threading.Thread(target=pump, daemon=True).start()

    def send(req: dict) -> None:
        assert proc.stdin is not None
        proc.stdin.write(json.dumps(req, ensure_ascii=False) + "\n")
        proc.stdin.flush()

    def wait_final(req_id: str, timeout_s: float) -> dict:
        deadline = time.monotonic() + timeout_s
        while True:
            remaining = deadline - time.monotonic()
            assert remaining > 0, f"Timed out waiting for '{req_id}' (deadlock regression)"
            ev = json.loads(lines.get(timeout=remaining))
            if ev["id"] == req_id and ev["event"] != "progress":
                return ev

    try:
        send({"id": "probe", "action": "probe_model", "payload": {"target": "minilm"}})
        ev = wait_final("probe", 90)
        assert ev["event"] == "result", ev
        assert ev["data"]["embedding_dim"] == 384

        send({"id": "unload", "action": "unload_all", "payload": {"include_ollama": False}})
        ev_unload = wait_final("unload", 30)
        assert ev_unload["event"] == "result"
        assert "minilm" in ev_unload["data"]["unloaded_hf_models"]

        send({"id": "bye", "action": "shutdown", "payload": {}})
        assert wait_final("bye", 15)["data"]["shutdown"] is True
        assert proc.wait(timeout=10) == 0
    finally:
        if proc.poll() is None:
            proc.kill()
            proc.wait(timeout=5)


@pytest.mark.real_inference
def test_real_ollama_qwen35_structured_json_cancel_and_vram_unload() -> None:
    status = probe_ollama_status()
    assert status.reachable, f"Localhost Ollama must be running: {status.error}"
    assert status.default_model_available, f"{DEFAULT_OLLAMA_MODEL} must be installed locally"
    assert "deepseek-v4-pro-9b-heretic:latest" not in status.installed_models

    # 1. Real structured JSON generation with think:false
    req = OllamaGeneratePayload(
        model=DEFAULT_OLLAMA_MODEL,
        system="Sen akademik yardımcısın. Yalnızca geçerli JSON döndür.",
        prompt=(
            "Aşağıdaki Türkçe akademik cümleyi değiştirme; dilini, yaklaşık kelime sayısını "
            "ve tek cümlelik özetini JSON olarak ver:\n\n"
            f"{DEFAULT_TURKISH_PROBE_TEXT}"
        ),
        temperature=0.1,
        num_ctx=4096,
        num_predict=160,
        json_schema=DEFAULT_QWEN_PROBE_SCHEMA,
        keep_alive="1m",
    )
    res = generate_ollama_structured(req)
    assert res["think"] is False
    assert res["json_valid"] is True
    assert isinstance(res["parsed_json"], dict)
    for key in ("status", "language", "word_count_estimate", "summary"):
        assert key in res["parsed_json"]
    assert res["eval_count"] > 0

    # 2. Real cooperative streaming cancellation mid-generation
    cancel_ev = threading.Event()
    long_req = OllamaGeneratePayload(
        model=DEFAULT_OLLAMA_MODEL,
        prompt="Akademik araştırma yöntemlerini 20 maddede çok ayrıntılı olarak açıkla.",
        temperature=0.1,
        num_ctx=4096,
        num_predict=512,
        keep_alive="0s",
    )

    def cancel_soon() -> None:
        time.sleep(0.4)
        cancel_ev.set()

    timer = threading.Thread(target=cancel_soon, daemon=True)
    timer.start()
    with pytest.raises(JobCancelledError):
        generate_ollama_structured(long_req, cancel_event=cancel_ev)
    timer.join(timeout=2)

    # 3. Real VRAM release via keep_alive=0
    assert unload_ollama_model(DEFAULT_OLLAMA_MODEL) is True
