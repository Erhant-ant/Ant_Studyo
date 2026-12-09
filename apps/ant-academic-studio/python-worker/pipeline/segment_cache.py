"""Bounded LRU SHA-256 incremental score cache for AI detector passes (Phase 10).

Design & privacy invariants (PERFORMANCE.md §3.4 & SECURITY.md):
- Keys are strictly `(model_key, variant, sha256(text))` — NEVER stores raw user prose.
- Bounded to `max_entries` (default 512) with O(1) LRU eviction so RAM stays < 1 MB.
- Cleared automatically on `ModelMemoryManager.unload_all()` and `shutdown()`.
"""

from __future__ import annotations

import hashlib
import threading
from collections import OrderedDict
from typing import Any


class SegmentScoreCache:
    """Thread-safe bounded LRU cache for raw detector logits keyed by SHA-256 digest."""

    def __init__(self, max_entries: int = 512) -> None:
        self._max_entries = max(16, max_entries)
        self._lock = threading.Lock()
        self._entries: OrderedDict[tuple[str, str, str], dict[str, Any]] = OrderedDict()

    @staticmethod
    def make_key(model_key: str, variant: str, text: str) -> tuple[str, str, str]:
        digest = hashlib.sha256(text.encode("utf-8", errors="replace")).hexdigest()
        return (model_key, variant, digest)

    def get(self, model_key: str, variant: str, text: str) -> dict[str, Any] | None:
        key = self.make_key(model_key, variant, text)
        with self._lock:
            val = self._entries.get(key)
            if val is None:
                return None
            self._entries.move_to_end(key)
            return dict(val)

    def put(self, model_key: str, variant: str, text: str, score: dict[str, Any]) -> None:
        key = self.make_key(model_key, variant, text)
        # Store strictly numeric logits/prob — zero raw text
        clean_val = {
            "raw_logits": [float(score["raw_logits"][0]), float(score["raw_logits"][1])],
            "raw_ai_prob": float(score["raw_ai_prob"]),
        }
        with self._lock:
            self._entries[key] = clean_val
            self._entries.move_to_end(key)
            while len(self._entries) > self._max_entries:
                self._entries.popitem(last=False)

    def clear(self) -> int:
        with self._lock:
            count = len(self._entries)
            self._entries.clear()
            return count

    def size(self) -> int:
        with self._lock:
            return len(self._entries)
