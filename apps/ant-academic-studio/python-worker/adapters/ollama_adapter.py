"""Strict loopback-only Ollama adapter (qwen3.5:4b default, heretic models blocked)."""

from __future__ import annotations

import json
import threading
import time
from typing import Any

import httpx

from adapters.base import ProgressCallback, check_cancelled
from protocol import OllamaGeneratePayload, OllamaStatus

ALLOWED_OLLAMA_ENDPOINTS = frozenset(
    {
        "http://127.0.0.1:11434",
        "http://localhost:11434",
    }
)

DEFAULT_OLLAMA_MODEL = "qwen3.5:4b"

BLOCKED_MODEL_SUBSTRINGS = (
    "deepseek-v4-pro-9b-heretic",
    "heretic",
    "uncensored",
)


class SecurityPolicyError(ValueError):
    """Raised when an Ollama URL or model violates Ant Academic Studio security/ethics policy."""


def validate_loopback_ollama_url(raw_url: str) -> str:
    """Allows strictly localhost/127.0.0.1 on port 11434 (zero external endpoints)."""
    cleaned = raw_url.strip().rstrip("/")
    if cleaned not in ALLOWED_OLLAMA_ENDPOINTS:
        raise SecurityPolicyError(
            "Ollama endpoint must be strictly http://127.0.0.1:11434 or http://localhost:11434."
        )
    return cleaned


def is_blocked_ollama_model(model_name: str) -> bool:
    lowered = model_name.strip().lower()
    return any(token in lowered for token in BLOCKED_MODEL_SUBSTRINGS)


def validate_ollama_model(model_name: str) -> str:
    cleaned = model_name.strip()
    if not cleaned:
        raise SecurityPolicyError("Ollama model name cannot be empty.")
    if is_blocked_ollama_model(cleaned):
        raise SecurityPolicyError(
            f"Model '{cleaned}' is blocked by Ant Academic Studio scientific integrity policy "
            "(documented hallucinated citations and instruction drift)."
        )
    return cleaned


def probe_ollama_status(endpoint: str = "http://127.0.0.1:11434") -> OllamaStatus:
    safe_endpoint = validate_loopback_ollama_url(endpoint)
    try:
        with httpx.Client(timeout=httpx.Timeout(2.5, connect=1.5), trust_env=False) as client:
            resp = client.get(f"{safe_endpoint}/api/tags")
            resp.raise_for_status()
            payload = resp.json()
    except Exception as exc:
        return OllamaStatus(
            endpoint=safe_endpoint,
            reachable=False,
            default_model=DEFAULT_OLLAMA_MODEL,
            default_model_available=False,
            installed_models=[],
            blocked_models=[],
            error=str(exc),
        )

    models_raw = payload.get("models", []) if isinstance(payload, dict) else []
    all_names = [
        str(item.get("name", "")).strip()
        for item in models_raw
        if isinstance(item, dict) and item.get("name")
    ]
    blocked = [name for name in all_names if is_blocked_ollama_model(name)]
    allowed = [name for name in all_names if not is_blocked_ollama_model(name)]

    return OllamaStatus(
        endpoint=safe_endpoint,
        reachable=True,
        default_model=DEFAULT_OLLAMA_MODEL,
        default_model_available=DEFAULT_OLLAMA_MODEL in allowed,
        installed_models=allowed,
        blocked_models=blocked,
        error=None,
    )


def unload_ollama_model(
    model: str = DEFAULT_OLLAMA_MODEL,
    endpoint: str = "http://127.0.0.1:11434",
) -> bool:
    """Requests immediate VRAM release (`keep_alive: 0`) on local Ollama."""
    safe_endpoint = validate_loopback_ollama_url(endpoint)
    safe_model = validate_ollama_model(model)
    try:
        with httpx.Client(timeout=httpx.Timeout(10.0, connect=2.0), trust_env=False) as client:
            resp = client.post(
                f"{safe_endpoint}/api/generate",
                json={
                    "model": safe_model,
                    "prompt": "",
                    "stream": False,
                    "keep_alive": 0,
                },
            )
            return resp.status_code == 200
    except Exception:
        return False


def generate_ollama_structured(
    request: OllamaGeneratePayload,
    default_keep_alive: str = "2m",
    cancel_event: threading.Event | None = None,
    on_progress: ProgressCallback | None = None,
) -> dict[str, Any]:
    """Runs streaming localhost Ollama inference with think:false, JSON Schema, and cancellation."""
    safe_endpoint = validate_loopback_ollama_url(request.endpoint)
    safe_model = validate_ollama_model(request.model)
    check_cancelled(cancel_event)

    keep_alive = request.keep_alive if request.keep_alive is not None else default_keep_alive

    body: dict[str, Any] = {
        "model": safe_model,
        "prompt": request.prompt,
        "think": False,
        "stream": True,
        "keep_alive": keep_alive,
        "options": {
            "temperature": request.temperature,
            "num_ctx": request.num_ctx,
            "num_predict": request.num_predict,
        },
    }
    if request.system:
        body["system"] = request.system
    if request.json_schema is not None:
        body["format"] = request.json_schema

    if on_progress:
        on_progress(f"Contacting localhost Ollama ({safe_model})...", 20)

    chunks: list[str] = []
    eval_count = 0
    eval_duration_ns = 0
    prompt_eval_count = 0
    load_duration_ns = 0

    t0 = time.perf_counter()
    timeout = httpx.Timeout(connect=5.0, read=90.0, write=15.0, pool=5.0)
    with (
        httpx.Client(timeout=timeout, trust_env=False) as client,
        client.stream("POST", f"{safe_endpoint}/api/generate", json=body) as resp,
    ):
        resp.raise_for_status()
        token_ticks = 0
        for raw_line in resp.iter_lines():
            check_cancelled(cancel_event)
            if not raw_line:
                continue
            frame = json.loads(raw_line)
            piece = frame.get("response")
            if isinstance(piece, str) and piece:
                chunks.append(piece)
                token_ticks += 1
                if on_progress and token_ticks % 12 == 0:
                    pct = min(90, 25 + int((token_ticks / max(1, request.num_predict)) * 65))
                    on_progress(f"Generating locally ({token_ticks} chunks)...", pct)
            if frame.get("done"):
                eval_count = int(frame.get("eval_count") or 0)
                eval_duration_ns = int(frame.get("eval_duration") or 0)
                prompt_eval_count = int(frame.get("prompt_eval_count") or 0)
                load_duration_ns = int(frame.get("load_duration") or 0)
                break

    check_cancelled(cancel_event)
    total_ms = int((time.perf_counter() - t0) * 1000)
    full_text = "".join(chunks).strip()
    parsed_json: Any = None
    json_valid = False
    if request.json_schema is not None:
        try:
            parsed_json = json.loads(full_text)
            json_valid = True
        except json.JSONDecodeError:
            json_valid = False

    tokens_per_sec: float | None = None
    if eval_count > 0 and eval_duration_ns > 0:
        tokens_per_sec = round(eval_count / (eval_duration_ns / 1_000_000_000), 2)

    return {
        "target": "ollama_qwen",
        "endpoint": safe_endpoint,
        "model": safe_model,
        "think": False,
        "temperature": request.temperature,
        "num_ctx": request.num_ctx,
        "keep_alive": keep_alive,
        "load_ms": int(load_duration_ns / 1_000_000),
        "inference_ms": total_ms,
        "prompt_eval_count": prompt_eval_count,
        "eval_count": eval_count,
        "tokens_per_sec": tokens_per_sec,
        "json_valid": json_valid,
        "parsed_json": parsed_json,
        "raw_response": full_text,
    }
