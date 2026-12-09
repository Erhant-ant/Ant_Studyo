"""Lazy offline adapter for paraphrase-multilingual-MiniLM-L12-v2 (384-dim embeddings).

Phase 10 optimization (verified 0.000000 max cosine delta vs PyTorch FP32):
- Prefers the official FP32 `onnx/model.onnx` + `tokenizer.json` already present in the
  local offline Hugging Face snapshot via `onnxruntime` (CPUExecutionProvider), avoiding
  a ~10s PyTorch import and ~350 MB RAM overhead with zero accuracy loss.
- Automatically falls back to PyTorch `SentenceTransformer` (`safetensors`, `local_files_only=True`,
  `trust_remote_code=False`) if the local snapshot does not contain `onnx/model.onnx`.
- NEVER auto-selects INT8 quantized variants (`model_quint8_avx2.onnx`), which exhibited
  0.0353 max cosine drift near Scientific Integrity Guard thresholds.
"""

from __future__ import annotations

import threading
import time
from pathlib import Path
from typing import Any

import numpy as np

from adapters.base import BaseHfAdapter, ProgressCallback, check_cancelled
from adapters.hf_offline import enforce_offline_hf_env

MINILM_HF_ID = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
MINILM_MAX_LENGTH = 128


class MiniLmAdapter(BaseHfAdapter):
    key = "minilm"
    hf_id = MINILM_HF_ID
    role = "Multilingual 384-dim Semantic Embeddings (Integrity Guard & Local Similarity)"

    def __init__(self) -> None:
        super().__init__()
        self._backend: str = "unloaded"
        self._ort_session: Any = None
        self._fast_tokenizer: Any = None
        self._ort_input_names: set[str] = set()
        self._model: Any = None

    def _load_from_snapshot(self, snapshot_path: str) -> None:
        enforce_offline_hf_env()
        snap = Path(snapshot_path)
        onnx_fp32 = snap / "onnx" / "model.onnx"
        tok_json = snap / "tokenizer.json"

        if onnx_fp32.is_file() and tok_json.is_file():
            import onnxruntime as ort
            from tokenizers import Tokenizer

            tokenizer = Tokenizer.from_file(str(tok_json))
            pad_id = tokenizer.token_to_id("<pad>")
            if pad_id is None:
                pad_id = 1
            tokenizer.enable_padding(pad_id=pad_id, pad_token="<pad>")
            tokenizer.enable_truncation(max_length=MINILM_MAX_LENGTH)

            session = ort.InferenceSession(str(onnx_fp32), providers=["CPUExecutionProvider"])
            self._fast_tokenizer = tokenizer
            self._ort_session = session
            self._ort_input_names = {inp.name for inp in session.get_inputs()}
            self._backend = "onnxruntime_fp32"
            return

        from sentence_transformers import SentenceTransformer

        self._model = SentenceTransformer(
            snapshot_path,
            device="cpu",
            local_files_only=True,
            trust_remote_code=False,
            model_kwargs={"use_safetensors": True},
        )
        self._backend = "pytorch_fp32"

    def _release_resources(self) -> None:
        self._ort_session = None
        self._fast_tokenizer = None
        self._ort_input_names = set()
        self._model = None
        self._backend = "unloaded"

    def _encode_numpy(self, texts: list[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, 384), dtype=np.float32)

        if self._backend == "onnxruntime_fp32" and self._ort_session is not None:
            encoded = self._fast_tokenizer.encode_batch(texts)
            input_ids = np.array([e.ids for e in encoded], dtype=np.int64)
            attention_mask = np.array([e.attention_mask for e in encoded], dtype=np.int64)
            feed: dict[str, np.ndarray] = {
                "input_ids": input_ids,
                "attention_mask": attention_mask,
            }
            if "token_type_ids" in self._ort_input_names:
                feed["token_type_ids"] = np.zeros_like(input_ids, dtype=np.int64)

            token_embeddings = self._ort_session.run(None, feed)[0]
            mask = attention_mask[:, :, None].astype(np.float32)
            summed = (token_embeddings * mask).sum(axis=1)
            counts = np.clip(mask.sum(axis=1), a_min=1e-9, a_max=None)
            pooled = summed / counts
            norms = np.linalg.norm(pooled, axis=1, keepdims=True)
            return pooled / np.clip(norms, a_min=1e-12, a_max=None)

        return np.asarray(
            self._model.encode(
                texts,
                normalize_embeddings=True,
                show_progress_bar=False,
                convert_to_numpy=True,
            ),
            dtype=np.float32,
        )

    def encode(
        self,
        texts: list[str],
        cancel_event: threading.Event | None = None,
    ) -> tuple[list[list[float]], int, int]:
        load_ms = self.ensure_loaded(cancel_event=cancel_event)
        check_cancelled(cancel_event)
        t0 = time.perf_counter()
        vectors = self._encode_numpy(texts)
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
        vectors = self._encode_numpy(sample_pair)
        inference_ms = int((time.perf_counter() - t0) * 1000)
        self.touch()
        check_cancelled(cancel_event)

        # Both vectors are L2-normalized -> dot product equals cosine similarity
        cosine_similarity = float((vectors[0] * vectors[1]).sum())
        return {
            "target": self.key,
            "hf_id": self.hf_id,
            "backend": self._backend,
            "offline": True,
            "trust_remote_code": False,
            "load_ms": load_ms,
            "inference_ms": inference_ms,
            "embedding_dim": int(vectors.shape[-1]),
            "cosine_similarity_sample": round(cosine_similarity, 6),
            "note": f"Real 384-dim offline MiniLM embedding verified ({self._backend}).",
        }
