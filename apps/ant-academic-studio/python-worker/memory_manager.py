"""Memory budget, LRU eviction, and idle-unload manager for local AI models."""

from __future__ import annotations

import gc
import threading
import time
from typing import Any

import psutil

from adapters.base import BaseHfAdapter, ProgressCallback
from adapters.berturk_adapter import BerturkAdapter
from adapters.minilm_adapter import MiniLmAdapter
from adapters.ollama_adapter import DEFAULT_OLLAMA_MODEL, unload_ollama_model
from adapters.xlmr_adapter import XlmrAdapter
from pipeline.segment_cache import SegmentScoreCache
from protocol import PROFILE_POLICIES, HfModelKey, ModelSlotStatus, PerformanceProfile


class ModelMemoryManager:
    """Enforces 16 GB RAM / 4 GB VRAM discipline across performance profiles."""

    def __init__(self, initial_profile: PerformanceProfile = "balanced") -> None:
        self._lock = threading.RLock()
        self._profile: PerformanceProfile = initial_profile
        self._adapters: dict[HfModelKey, BaseHfAdapter] = {
            "berturk": BerturkAdapter(),
            "xlmr": XlmrAdapter(),
            "minilm": MiniLmAdapter(),
        }
        self._process = psutil.Process()
        self.segment_cache = SegmentScoreCache(max_entries=512)
        self._stop_reaper = threading.Event()
        self._reaper_thread = threading.Thread(
            target=self._idle_reaper_loop,
            name="ant-idle-unload-reaper",
            daemon=True,
        )
        self._reaper_thread.start()

    @property
    def profile(self) -> PerformanceProfile:
        with self._lock:
            return self._profile

    def policy(self) -> dict[str, Any]:
        with self._lock:
            return dict(PROFILE_POLICIES[self._profile])

    def set_profile(self, profile: PerformanceProfile) -> dict[str, Any]:
        with self._lock:
            self._profile = profile
            policy = dict(PROFILE_POLICIES[profile])
            self._enforce_capacity_locked(exclude_key=None)
            return {"profile": profile, "policy": policy, "ram_rss_mb": self.current_rss_mb()}

    def current_rss_mb(self) -> float:
        return round(self._process.memory_info().rss / (1024 * 1024), 2)

    def get_adapter(self, key: HfModelKey) -> BaseHfAdapter:
        return self._adapters[key]

    def list_model_statuses(self) -> list[ModelSlotStatus]:
        with self._lock:
            return [adapter.status_snapshot() for adapter in self._adapters.values()]

    def prepare_for_model(self, key: HfModelKey) -> list[str]:
        """Evicts LRU loaded models if loading `key` would exceed the active profile cap."""
        with self._lock:
            return self._enforce_capacity_locked(exclude_key=key)

    def post_job_cleanup(self, used_key: HfModelKey | None) -> list[str]:
        """Unloads immediately after job in Economic mode so Dokuz Tas / other apps stay free."""
        with self._lock:
            policy = PROFILE_POLICIES[self._profile]
            unloaded: list[str] = []
            if (
                policy["unload_after_job"]
                and used_key is not None
                and self._adapters[used_key].unload()
            ):
                unloaded.append(used_key)
            return unloaded

    def load_model(
        self,
        key: HfModelKey,
        cancel_event: threading.Event | None = None,
        on_progress: ProgressCallback | None = None,
    ) -> dict[str, Any]:
        evicted = self.prepare_for_model(key)
        ram_before = self.current_rss_mb()
        load_ms = self._adapters[key].ensure_loaded(
            cancel_event=cancel_event,
            on_progress=on_progress,
        )
        ram_after = self.current_rss_mb()
        return {
            "key": key,
            "load_ms": load_ms,
            "evicted_models": evicted,
            "ram_before_mb": ram_before,
            "ram_after_mb": ram_after,
            "ram_delta_mb": round(ram_after - ram_before, 2),
        }

    def unload_model(self, key: HfModelKey) -> dict[str, Any]:
        ram_before = self.current_rss_mb()
        with self._lock:
            was_loaded = self._adapters[key].unload()
        ram_after = self.current_rss_mb()
        return {
            "key": key,
            "was_loaded": was_loaded,
            "ram_before_mb": ram_before,
            "ram_after_mb": ram_after,
            "ram_freed_mb": round(max(0.0, ram_before - ram_after), 2),
        }

    def unload_all(self, include_ollama: bool = True) -> dict[str, Any]:
        ram_before = self.current_rss_mb()
        unloaded_hf: list[str] = []
        with self._lock:
            for key, adapter in self._adapters.items():
                if adapter.unload():
                    unloaded_hf.append(key)
        self.segment_cache.clear()
        gc.collect()
        ollama_unloaded = False
        if include_ollama:
            ollama_unloaded = unload_ollama_model(DEFAULT_OLLAMA_MODEL)
        ram_after = self.current_rss_mb()
        return {
            "unloaded_hf_models": unloaded_hf,
            "ollama_unloaded": ollama_unloaded,
            "ram_before_mb": ram_before,
            "ram_after_mb": ram_after,
            "ram_freed_mb": round(max(0.0, ram_before - ram_after), 2),
        }

    def evict_idle_once(self, now_epoch: float | None = None) -> list[str]:
        now = now_epoch if now_epoch is not None else time.time()
        evicted: list[str] = []
        with self._lock:
            timeout_s = float(PROFILE_POLICIES[self._profile]["idle_unload_seconds"])
            for key, adapter in self._adapters.items():
                if not adapter.is_loaded or adapter.last_used_epoch is None:
                    continue
                if now - adapter.last_used_epoch >= timeout_s and adapter.unload():
                    evicted.append(key)
        return evicted

    def shutdown(self) -> None:
        self._stop_reaper.set()
        self.unload_all(include_ollama=False)

    def _enforce_capacity_locked(self, exclude_key: HfModelKey | None) -> list[str]:
        max_loaded = int(PROFILE_POLICIES[self._profile]["max_loaded_hf_models"])
        loaded_others = [
            (key, adapter)
            for key, adapter in self._adapters.items()
            if adapter.is_loaded and key != exclude_key
        ]
        # Reserve 1 slot if we are about to load `exclude_key` and it isn't loaded yet
        slots_allowed_for_others = max_loaded
        if exclude_key is not None and not self._adapters[exclude_key].is_loaded:
            slots_allowed_for_others = max(0, max_loaded - 1)

        evicted: list[str] = []
        if len(loaded_others) > slots_allowed_for_others:
            loaded_others.sort(key=lambda item: item[1].last_used_epoch or 0.0)
            to_evict = len(loaded_others) - slots_allowed_for_others
            for key, adapter in loaded_others[:to_evict]:
                if adapter.unload():
                    evicted.append(key)
        return evicted

    def _idle_reaper_loop(self) -> None:
        while not self._stop_reaper.wait(timeout=5.0):
            with self._lock:
                any_loaded = any(adapter.is_loaded for adapter in self._adapters.values())
            if any_loaded:
                self.evict_idle_once()
