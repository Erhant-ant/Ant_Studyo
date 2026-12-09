"""Isolated NDJSON stdio AI worker for Ant Academic Studio (Phase 4).

Design invariants:
- Starts cleanly in <250 ms without eagerly importing torch/transformers.
- Enforces strict offline Hugging Face mode (`local_files_only=True`, `trust_remote_code=False`).
- Enforces strict loopback-only Ollama (`127.0.0.1:11434` / `localhost:11434`).
- Serializes heavy AI tasks on a single executor thread while keeping control commands
  (`health`, `cancel`, `set_profile`, `shutdown`) immediately responsive.
- Writes ONLY NDJSON lines to stdout; all diagnostic logs go to stderr.
"""

from __future__ import annotations

import json
import logging
import os
import queue
import sys
import threading
from pathlib import Path
from typing import Any

# Ensure sibling modules resolve cleanly regardless of caller cwd
WORKER_DIR = Path(__file__).resolve().parent
if str(WORKER_DIR) not in sys.path:
    sys.path.insert(0, str(WORKER_DIR))

from adapters.base import JobCancelledError  # noqa: E402
from adapters.hf_offline import enforce_offline_hf_env  # noqa: E402
from adapters.ollama_adapter import (  # noqa: E402
    DEFAULT_OLLAMA_MODEL,
    SecurityPolicyError,
    generate_ollama_structured,
    probe_ollama_status,
)
from memory_manager import ModelMemoryManager  # noqa: E402
from pipeline.detector import run_ai_detection_pipeline  # noqa: E402
from pipeline.doi_lookup import run_doi_lookup_pipeline  # noqa: E402
from pipeline.integrity_guard import run_verify_integrity_pipeline  # noqa: E402
from pipeline.similarity import run_local_similarity_pipeline  # noqa: E402
from pipeline.writing_assistant import (  # noqa: E402
    run_academic_review_pipeline,
    run_word_synonyms_pipeline,
)
from protocol import (  # noqa: E402
    AcademicReviewPayload,
    DetectAiPayload,
    HfModelKey,
    LocalSimilarityPayload,
    OllamaGeneratePayload,
    PerformanceProfile,
    VerifyDoiPayload,
    VerifyIntegrityPayload,
    WordSynonymsPayload,
    WorkerEvent,
    WorkerHealth,
    WorkerRequest,
)
from stdin_reader import iter_stdin_lines  # noqa: E402

# Configure logging strictly to stderr so stdout remains pure NDJSON
logging.basicConfig(
    level=logging.WARNING,
    stream=sys.stderr,
    format="[ant-ai-worker] %(levelname)s %(message)s",
)
logger = logging.getLogger("ant_ai_worker")

DEFAULT_TURKISH_PROBE_TEXT = (
    "İstanbul Üniversitesi eğitim fakültesinde yürütülen bu nicel araştırmada "
    "örneklem büyüklüğü n = 240 olarak belirlenmiş ve değişkenler arasındaki "
    "ilişki çoklu doğrusal regresyon analiziyle incelenmiştir (p < 0,01)."
)

DEFAULT_QWEN_PROBE_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "status": {"type": "string"},
        "language": {"type": "string"},
        "word_count_estimate": {"type": "integer"},
        "summary": {"type": "string"},
    },
    "required": ["status", "language", "word_count_estimate", "summary"],
}


class NdjsonWorkerServer:
    """Line-delimited JSON server over stdin/stdout with single heavy-job serialization.

    Threading architecture (Windows OpenBLAS / PyTorch DLL safety):
    - Lightweight reader thread reads NDJSON lines from stdin (lock-free
      `PeekNamedPipe` polling on Windows, see `stdin_reader.py`) and handles control
      commands (`health`, `set_profile`, `cancel`, `shutdown`) immediately.
    - Main thread runs the serialized heavy AI executor loop so C-extension DLLs
      (`numpy`/OpenBLAS, `torch`, `transformers`, `safetensors`) ALWAYS initialize
      on the main thread without Windows loader-lock deadlocks.
    """

    def __init__(self) -> None:
        enforce_offline_hf_env()
        self.memory = ModelMemoryManager(initial_profile="balanced")
        self._stdout_lock = threading.Lock()
        self._job_lock = threading.Lock()
        self._job_queue: queue.Queue[WorkerRequest | None] = queue.Queue()
        self._active_job_id: str | None = None
        self._cancel_events: dict[str, threading.Event] = {}
        self._shutdown_event = threading.Event()

    def emit(self, event: WorkerEvent) -> None:
        line = event.model_dump_json()
        with self._stdout_lock:
            sys.stdout.write(line + "\n")
            sys.stdout.flush()

    def emit_progress(self, job_id: str, message: str, percent: int) -> None:
        self.emit(
            WorkerEvent(
                id=job_id,
                event="progress",
                data={"message": message, "percent": max(0, min(100, percent))},
            )
        )

    def _build_health(self, endpoint: str = "http://127.0.0.1:11434") -> dict[str, Any]:
        with self._job_lock:
            active_job = self._active_job_id
        health = WorkerHealth(
            pid=os.getpid(),
            python_version=sys.version.split()[0],
            profile=self.memory.profile,
            ram_rss_mb=self.memory.current_rss_mb(),
            active_job_id=active_job,
            offline_enforced=True,
            trust_remote_code=False,
            models=self.memory.list_model_statuses(),
            ollama=probe_ollama_status(endpoint=endpoint),
        )
        return health.model_dump()

    def handle_request(self, req: WorkerRequest) -> bool:
        """Handles control requests immediately and enqueues heavy inference requests.

        Returns False when the worker should terminate cleanly.
        """
        action = req.action

        if action == "health":
            endpoint = str(req.payload.get("ollama_endpoint", "http://127.0.0.1:11434"))
            try:
                data = self._build_health(endpoint=endpoint)
                self.emit(WorkerEvent(id=req.id, event="result", data=data))
            except SecurityPolicyError as exc:
                self.emit(
                    WorkerEvent(
                        id=req.id,
                        event="error",
                        data={"code": "SECURITY_ERROR", "message": str(exc)},
                    )
                )
            return True

        if action == "set_profile":
            raw_profile = str(req.payload.get("profile", ""))
            if raw_profile not in ("economic", "balanced", "high_performance"):
                self.emit(
                    WorkerEvent(
                        id=req.id,
                        event="error",
                        data={
                            "code": "VALIDATION_ERROR",
                            "message": f"Unsupported performance profile: {raw_profile}",
                        },
                    )
                )
                return True
            profile: PerformanceProfile = raw_profile  # type: ignore[assignment]
            data = self.memory.set_profile(profile)
            self.emit(WorkerEvent(id=req.id, event="result", data=data))
            return True

        if action == "cancel":
            target_job_id = str(req.payload.get("job_id", "")).strip()
            cancelled = False
            with self._job_lock:
                if target_job_id:
                    ev = self._cancel_events.get(target_job_id)
                    if ev is not None:
                        ev.set()
                        cancelled = True
                elif self._active_job_id:
                    ev = self._cancel_events.get(self._active_job_id)
                    if ev is not None:
                        ev.set()
                        cancelled = True
            self.emit(
                WorkerEvent(
                    id=req.id,
                    event="result",
                    data={"cancelled": cancelled, "target_job_id": target_job_id or None},
                )
            )
            return True

        if action == "shutdown":
            with self._job_lock:
                for ev in self._cancel_events.values():
                    ev.set()
            self._shutdown_event.set()
            self._job_queue.put(None)
            self.memory.shutdown()
            self.emit(WorkerEvent(id=req.id, event="result", data={"shutdown": True}))
            return False

        # Heavy or memory-mutating tasks go onto the single serialized executor queue
        with self._job_lock:
            self._cancel_events[req.id] = threading.Event()
        self._job_queue.put(req)
        return True

    def _heavy_worker_loop(self) -> None:
        while not self._shutdown_event.is_set():
            req = self._job_queue.get()
            if req is None:
                break
            with self._job_lock:
                self._active_job_id = req.id
                cancel_event = self._cancel_events.get(req.id) or threading.Event()

            try:
                if cancel_event.is_set():
                    raise JobCancelledError("Job cancelled while queued.")
                result = self._execute_heavy_request(req, cancel_event)
                self.emit(WorkerEvent(id=req.id, event="result", data=result))
            except JobCancelledError as exc:
                self.emit(
                    WorkerEvent(
                        id=req.id,
                        event="cancelled",
                        data={"message": str(exc)},
                    )
                )
            except SecurityPolicyError as exc:
                self.emit(
                    WorkerEvent(
                        id=req.id,
                        event="error",
                        data={"code": "SECURITY_ERROR", "message": str(exc)},
                    )
                )
            except Exception as exc:
                logger.exception("Unhandled error during heavy worker request %s", req.action)
                self.emit(
                    WorkerEvent(
                        id=req.id,
                        event="error",
                        data={"code": "WORKER_EXECUTION_ERROR", "message": str(exc)},
                    )
                )
            finally:
                with self._job_lock:
                    if self._active_job_id == req.id:
                        self._active_job_id = None
                    self._cancel_events.pop(req.id, None)

    def _execute_heavy_request(
        self,
        req: WorkerRequest,
        cancel_event: threading.Event,
    ) -> dict[str, Any]:
        action = req.action

        def on_progress(message: str, percent: int) -> None:
            self.emit_progress(req.id, message, percent)

        if action == "load_model":
            key = self._parse_hf_key(req.payload.get("model"))
            on_progress(f"Preparing memory slot for {key}...", 10)
            result = self.memory.load_model(key, cancel_event=cancel_event, on_progress=on_progress)
            on_progress(f"Loaded {key}", 100)
            return result

        if action == "unload_model":
            key = self._parse_hf_key(req.payload.get("model"))
            return self.memory.unload_model(key)

        if action == "unload_all":
            include_ollama = bool(req.payload.get("include_ollama", True))
            return self.memory.unload_all(include_ollama=include_ollama)

        if action == "probe_model":
            target = str(req.payload.get("target", "")).strip()
            sample_text = str(req.payload.get("text") or DEFAULT_TURKISH_PROBE_TEXT)
            if target in ("berturk", "xlmr", "minilm"):
                hf_key: HfModelKey = target  # type: ignore[assignment]
                evicted = self.memory.prepare_for_model(hf_key)
                adapter = self.memory.get_adapter(hf_key)
                result = adapter.probe(
                    text=sample_text,
                    cancel_event=cancel_event,
                    on_progress=on_progress,
                )
                post_unloaded = self.memory.post_job_cleanup(hf_key)
                result["evicted_before"] = evicted
                result["unloaded_after"] = post_unloaded
                result["ram_rss_mb"] = self.memory.current_rss_mb()
                on_progress("Probe complete", 100)
                return result

            if target == "ollama_qwen":
                policy = self.memory.policy()
                payload = OllamaGeneratePayload(
                    model=str(req.payload.get("model") or DEFAULT_OLLAMA_MODEL),
                    endpoint=str(req.payload.get("endpoint") or "http://127.0.0.1:11434"),
                    system=(
                        "Sen akademik yazım yardımcısısın. Yalnızca geçerli JSON üret. "
                        "Ek açıklama veya Markdown kod bloğu ekleme."
                    ),
                    prompt=(
                        "Aşağıdaki Türkçe akademik cümleyi değiştirme; yalnız dilini, yaklaşık "
                        "kelime sayısını ve tek cümlelik nesnel özetini JSON olarak bildir:\n\n"
                        f"{sample_text}"
                    ),
                    temperature=0.1,
                    num_ctx=4096,
                    num_predict=160,
                    json_schema=DEFAULT_QWEN_PROBE_SCHEMA,
                    keep_alive=policy["ollama_keep_alive"],
                )
                result = generate_ollama_structured(
                    payload,
                    default_keep_alive=policy["ollama_keep_alive"],
                    cancel_event=cancel_event,
                    on_progress=on_progress,
                )
                result["ram_rss_mb"] = self.memory.current_rss_mb()
                on_progress("Ollama probe complete", 100)
                return result

            raise ValueError(f"Unsupported probe target: '{target}'")

        if action == "detect_ai":
            payload = DetectAiPayload.model_validate(req.payload)
            return run_ai_detection_pipeline(
                text=payload.text,
                memory=self.memory,
                language_hint=payload.language,
                include_sentences=payload.include_sentences,
                cancel_event=cancel_event,
                on_progress=on_progress,
            )

        if action == "academic_review":
            payload = AcademicReviewPayload.model_validate(req.payload)
            return run_academic_review_pipeline(
                text=payload.text,
                language=payload.language,
                profile=payload.profile,
                memory=self.memory,
                max_suggestions=payload.max_suggestions,
                endpoint=payload.endpoint,
                model=payload.model,
                cancel_event=cancel_event,
                on_progress=on_progress,
            )

        if action == "word_synonyms":
            payload = WordSynonymsPayload.model_validate(req.payload)
            return run_word_synonyms_pipeline(
                word=payload.word,
                sentence=payload.sentence,
                language=payload.language,
                profile=payload.profile,
                memory=self.memory,
                endpoint=payload.endpoint,
                model=payload.model,
                cancel_event=cancel_event,
                on_progress=on_progress,
            )

        if action == "verify_integrity":
            payload = VerifyIntegrityPayload.model_validate(req.payload)
            return run_verify_integrity_pipeline(
                original=payload.original,
                suggested=payload.suggested,
                language=payload.language,
                memory=self.memory,
                source_text=payload.source_text,
                use_minilm=payload.use_minilm,
                cancel_event=cancel_event,
                on_progress=on_progress,
            )

        if action == "local_similarity":
            payload = LocalSimilarityPayload.model_validate(req.payload)
            return run_local_similarity_pipeline(
                active_text=payload.active_text,
                active_title=payload.active_title,
                corpus_documents=[doc.model_dump() for doc in payload.corpus_documents],
                memory=self.memory,
                use_minilm=payload.use_minilm,
                cancel_event=cancel_event,
                on_progress=on_progress,
            )

        if action == "verify_doi":
            payload = VerifyDoiPayload.model_validate(req.payload)
            return run_doi_lookup_pipeline(
                doi=payload.doi,
                explicit_user_consent=payload.explicit_user_consent,
                provider=payload.provider,
                cancel_event=cancel_event,
                on_progress=on_progress,
            )

        if action == "ollama_generate":
            policy = self.memory.policy()
            payload = OllamaGeneratePayload.model_validate(req.payload)
            result = generate_ollama_structured(
                payload,
                default_keep_alive=policy["ollama_keep_alive"],
                cancel_event=cancel_event,
                on_progress=on_progress,
            )
            result["ram_rss_mb"] = self.memory.current_rss_mb()
            on_progress("Generation complete", 100)
            return result

        raise ValueError(f"Unsupported action: {action}")

    @staticmethod
    def _parse_hf_key(raw: Any) -> HfModelKey:
        key = str(raw or "").strip()
        if key not in ("berturk", "xlmr", "minilm"):
            raise ValueError(f"Unsupported Hugging Face model key: '{key}'")
        return key  # type: ignore[return-value]

    def _stdin_reader_loop(self) -> None:
        for raw_line in iter_stdin_lines(self._shutdown_event):
            stripped = raw_line.strip()
            if not stripped:
                continue
            req_id = "unknown"
            try:
                parsed = json.loads(stripped)
                if isinstance(parsed, dict) and isinstance(parsed.get("id"), str):
                    req_id = parsed["id"]
                req = WorkerRequest.model_validate(parsed)
            except Exception as exc:
                self.emit(
                    WorkerEvent(
                        id=req_id,
                        event="error",
                        data={"code": "PROTOCOL_ERROR", "message": str(exc)},
                    )
                )
                continue

            should_continue = self.handle_request(req)
            if not should_continue:
                break

        self._shutdown_event.set()
        self._job_queue.put(None)

    def run_stdio_loop(self) -> None:
        if hasattr(sys.stdout, "reconfigure"):
            sys.stdout.reconfigure(encoding="utf-8")

        reader_thread = threading.Thread(
            target=self._stdin_reader_loop,
            name="ant-ndjson-stdin-reader",
            daemon=True,
        )
        reader_thread.start()

        try:
            self._heavy_worker_loop()
        finally:
            self._shutdown_event.set()
            self.memory.shutdown()


def main() -> None:
    server = NdjsonWorkerServer()
    server.run_stdio_loop()


if __name__ == "__main__":
    main()
