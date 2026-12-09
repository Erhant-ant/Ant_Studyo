"""Lazy offline adapter for paraphrase-multilingual-MiniLM-L12-v2 (384-dim embeddings)."""

from __future__ import annotations

import threading
import time
from typing import Any

from adapters.base import BaseHfAdapter, ProgressCallback, check_cancelled
from adapters.hf_offline import enforce_offline_hf_env

MINILM_HF_ID = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"


class MiniLmAdapter(BaseHfAdapter):
    key = "minilm"
    hf_id = MINILM_HF_ID
    role = "Multilingual 384-dim Semantic Embeddings (Integrity Guard & Local Similarity)"

    def __init__(self) -> None:
        super().__init__()
        self._model: Any = None

    def _load_from_snapshot(self, snapshot_path: str) -> None:
        enforce_offline_hf_env()
        from sentence_transformers import SentenceTransformer

        self._model = SentenceTransformer(
            snapshot_path,
            device="cpu",
            local_files_only=True,
            trust_remote_code=False,
            model_kwargs={"use_safetensors": True},
        )

    def _release_resources(self) -> None:
        self._model = None

    def encode(
        self,
        texts: list[str],
        cancel_event: threading.Event | None = None,
    ) -> tuple[list[list[float]], int, int]:
        load_ms = self.ensure_loaded(cancel_event=cancel_event)
        check_cancelled(cancel_event)
        t0 = time.perf_counter()
        vectors = self._model.encode(
            texts,
            normalize_embeddings=True,
            show_progress_bar=False,
            convert_to_numpy=True,
        )
        inference_ms = int((time.perf_counter() - t0) * 1000)
        self.touch()
        check_cancelled(cancel_event)
        return vectors.tolist(), load_ms, inference_ms

    def probe(
        self,
        text: str,
        cancel_event: threading.Event | None = None,
        on_progress: ProgressCallback | None = None,
    ) -> dict[str, Any]:
        load_ms = self.ensure_loaded(cancel_event=cancel_event, on_progress=on_progress)
        check_cancelled(cancel_event)
        if on_progress:
            on_progress("Computing local MiniLM 384-dim embeddings...", 75)

        t0 = time.perf_counter()
        sample_pair = [
            text,
            "İki değişken arasında istatistiksel olarak anlamlı bir ilişki saptanmıştır.",
        ]
        vectors = self._model.encode(
            sample_pair,
            normalize_embeddings=True,
            show_progress_bar=False,
            convert_to_numpy=True,
        )
        inference_ms = int((time.perf_counter() - t0) * 1000)
        self.touch()
        check_cancelled(cancel_event)

        # Both vectors are L2-normalized -> dot product equals cosine similarity
        cosine_similarity = float((vectors[0] * vectors[1]).sum())
        return {
            "target": self.key,
            "hf_id": self.hf_id,
            "offline": True,
            "trust_remote_code": False,
            "load_ms": load_ms,
            "inference_ms": inference_ms,
            "embedding_dim": int(vectors.shape[-1]),
            "cosine_similarity_sample": round(cosine_similarity, 6),
            "note": "Real 384-dim offline MiniLM embedding verified.",
        }
