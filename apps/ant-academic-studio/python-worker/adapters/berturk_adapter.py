"""Lazy offline adapter for ads2009/turkish-ai-text-detector-berturk-v2."""

from __future__ import annotations

import threading
import time
from typing import Any

from adapters.base import BaseHfAdapter, ProgressCallback, check_cancelled
from adapters.hf_offline import enforce_offline_hf_env
from pipeline.calibration import norm_v2_turkish_compat

BERTURK_HF_ID = "ads2009/turkish-ai-text-detector-berturk-v2"


class BerturkAdapter(BaseHfAdapter):
    key = "berturk"
    hf_id = BERTURK_HF_ID
    role = "Turkish AI Signal Detector #1 (Binary — norm_v2 canonical compat)"

    def __init__(self) -> None:
        super().__init__()
        self._tokenizer: Any = None
        self._model: Any = None

    def _load_from_snapshot(self, snapshot_path: str) -> None:
        enforce_offline_hf_env()
        from transformers import AutoModelForSequenceClassification, AutoTokenizer

        self._tokenizer = AutoTokenizer.from_pretrained(
            snapshot_path,
            local_files_only=True,
            trust_remote_code=False,
        )
        self._model = AutoModelForSequenceClassification.from_pretrained(
            snapshot_path,
            local_files_only=True,
            trust_remote_code=False,
            use_safetensors=True,
        )
        self._model.eval()

    def _release_resources(self) -> None:
        self._model = None
        self._tokenizer = None

    def score_texts(
        self,
        texts: list[str],
        batch_size: int = 4,
        apply_norm_v2: bool = True,
        cancel_event: threading.Event | None = None,
        on_progress: ProgressCallback | None = None,
    ) -> tuple[list[dict[str, Any]], int, int]:
        """Runs offline batched inference returning raw logits + softmax per text."""
        load_ms = self.ensure_loaded(cancel_event=cancel_event, on_progress=on_progress)
        check_cancelled(cancel_event)
        if not texts:
            return [], load_ms, 0

        import torch

        prepared = [norm_v2_turkish_compat(t) if apply_norm_v2 else t for t in texts]
        results: list[dict[str, Any]] = []
        t0 = time.perf_counter()
        total = len(prepared)

        for start in range(0, total, max(1, batch_size)):
            check_cancelled(cancel_event)
            batch = prepared[start : start + batch_size]
            encoded = self._tokenizer(
                batch,
                padding=True,
                truncation=True,
                max_length=256,
                return_tensors="pt",
            )
            attn_mask = encoded.get("attention_mask")
            with torch.no_grad():
                outputs = self._model(**encoded)
                logits_batch = outputs.logits.detach().cpu().tolist()
                probs_batch = torch.softmax(outputs.logits, dim=-1).detach().cpu().tolist()

            for idx, (lg, pr) in enumerate(zip(logits_batch, probs_batch, strict=True)):
                tok_len = (
                    int(attn_mask[idx].sum().item())
                    if attn_mask is not None
                    else int(encoded["input_ids"][idx].shape[-1])
                )
                results.append(
                    {
                        "raw_logits": [round(float(lg[0]), 6), round(float(lg[1]), 6)],
                        "raw_human_prob": round(float(pr[0]), 6),
                        "raw_ai_prob": round(float(pr[1]), 6),
                        "token_count": tok_len,
                    }
                )

        inference_ms = int((time.perf_counter() - t0) * 1000)
        self.touch()
        check_cancelled(cancel_event)
        return results, load_ms, inference_ms

    def probe(
        self,
        text: str,
        cancel_event: threading.Event | None = None,
        on_progress: ProgressCallback | None = None,
    ) -> dict[str, Any]:
        scored, load_ms, inference_ms = self.score_texts(
            [text],
            batch_size=1,
            apply_norm_v2=True,
            cancel_event=cancel_event,
            on_progress=on_progress,
        )
        item = scored[0]
        id2label = getattr(self._model.config, "id2label", {0: "HUMAN", 1: "AI"})
        raw_scores = {
            str(id2label.get(0, "HUMAN")): item["raw_human_prob"],
            str(id2label.get(1, "AI")): item["raw_ai_prob"],
        }

        return {
            "target": self.key,
            "hf_id": self.hf_id,
            "offline": True,
            "trust_remote_code": False,
            "load_ms": load_ms,
            "inference_ms": inference_ms,
            "token_count": item["token_count"],
            "raw_logits": item["raw_logits"],
            "raw_softmax_uncalibrated": raw_scores,
            "calibrated": False,
            "norm_v2_mode": "canonical_turkish_unicode_compat",
            "norm_v2_verified": False,
            "note": (
                "Uncalibrated binary softmax with canonical Turkish norm_v2 compat "
                "(upstream tr_v2_norm_1 source code is not published in local snapshot)."
            ),
        }
