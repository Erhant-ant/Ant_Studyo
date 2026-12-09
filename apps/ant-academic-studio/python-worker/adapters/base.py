"""Common interface and cancellation primitives for local AI adapters."""

from __future__ import annotations

import gc
import threading
import time
from abc import ABC, abstractmethod
from collections.abc import Callable
from typing import Any

from adapters.hf_offline import resolve_local_hf_snapshot
from protocol import HfModelKey, ModelSlotStatus

ProgressCallback = Callable[[str, int], None]


class JobCancelledError(RuntimeError):
    """Raised when a running AI job observes its cooperative cancel event."""


def check_cancelled(cancel_event: threading.Event | None) -> None:
    if cancel_event is not None and cancel_event.is_set():
        raise JobCancelledError("AI job cancelled by user request.")


class BaseHfAdapter(ABC):
    """Base contract for lazily-loaded offline Hugging Face model adapters."""

    key: HfModelKey
    hf_id: str
    role: str

    def __init__(self) -> None:
        self._loaded: bool = False
        self._last_load_ms: int | None = None
        self._last_used_epoch: float | None = None
        self._snapshot_dir: str | None = None

    @property
    def is_loaded(self) -> bool:
        return self._loaded

    @property
    def last_used_epoch(self) -> float | None:
        return self._last_used_epoch

    def touch(self) -> None:
        self._last_used_epoch = time.time()

    def status_snapshot(self) -> ModelSlotStatus:
        snap = resolve_local_hf_snapshot(self.hf_id)
        return ModelSlotStatus(
            key=self.key,
            hf_id=self.hf_id,
            role=self.role,
            cached_locally=snap is not None,
            loaded=self._loaded,
            snapshot_dir=snap.name if snap is not None else None,
            last_load_ms=self._last_load_ms,
            last_used_epoch=self._last_used_epoch,
        )

    def ensure_loaded(
        self,
        cancel_event: threading.Event | None = None,
        on_progress: ProgressCallback | None = None,
    ) -> int:
        check_cancelled(cancel_event)
        if self._loaded:
            self.touch()
            return 0
        snap = resolve_local_hf_snapshot(self.hf_id)
        if snap is None:
            raise FileNotFoundError(
                f"Offline model cache missing for '{self.hf_id}'. "
                "Automatic downloads are disabled by local-first policy."
            )
        if on_progress:
            on_progress(f"Loading local weights ({self.key})...", 20)
        t0 = time.perf_counter()
        self._load_from_snapshot(str(snap))
        load_ms = int((time.perf_counter() - t0) * 1000)
        self._loaded = True
        self._snapshot_dir = snap.name
        self._last_load_ms = load_ms
        self.touch()
        check_cancelled(cancel_event)
        if on_progress:
            on_progress(f"Model ready ({self.key})", 60)
        return load_ms

    def unload(self) -> bool:
        was_loaded = self._loaded
        self._release_resources()
        self._loaded = False
        gc.collect()
        return was_loaded

    @abstractmethod
    def _load_from_snapshot(self, snapshot_path: str) -> None:
        """Loads model strictly from a verified local snapshot path."""

    @abstractmethod
    def _release_resources(self) -> None:
        """Drops all references to tokenizer/model objects."""

    @abstractmethod
    def probe(
        self,
        text: str,
        cancel_event: threading.Event | None = None,
        on_progress: ProgressCallback | None = None,
    ) -> dict[str, Any]:
        """Executes a real, transparent local diagnostic inference pass."""
