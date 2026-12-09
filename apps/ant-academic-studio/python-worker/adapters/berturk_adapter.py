"""Lazy offline adapter for ads2009/turkish-ai-text-detector-berturk-v2."""

from __future__ import annotations

import threading
import time
from typing import Any

from adapters.base import BaseHfAdapter, ProgressCallback, check_cancelled
from adapters.hf_offline import enforce_offline_hf_env

BERTURK_HF_ID = "ads2009/turkish-ai-text-detector-berturk-v2"


class BerturkAdapter(BaseHfAdapter):
    key = "berturk"
    hf_id = BERTURK_HF_ID
    role = "Turkish AI Signal Detector #1 (Binary — Phase 5 norm_v2 pending)"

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

    def probe(
        self,
        text: str,
        cancel_event: threading.Event | None = None,
        on_progress: ProgressCallback | None = None,
    ) -> dict[str, Any]:
        load_ms = self.ensure_loaded(cancel_event=cancel_event, on_progress=on_progress)
        check_cancelled(cancel_event)
        if on_progress:
            on_progress("Running local BERTurk forward pass...", 75)

        import torch

        t0 = time.perf_counter()
        encoded = self._tokenizer(
            text,
            truncation=True,
            max_length=256,
            return_tensors="pt",
        )
        token_count = int(encoded["input_ids"].shape[-1])
        with torch.no_grad():
            outputs = self._model(**encoded)
            logits = outputs.logits[0].detach().cpu().tolist()
            probs = torch.softmax(outputs.logits[0], dim=-1).detach().cpu().tolist()

        inference_ms = int((time.perf_counter() - t0) * 1000)
        self.touch()
        check_cancelled(cancel_event)

        id2label = getattr(self._model.config, "id2label", {0: "HUMAN", 1: "AI"})
        raw_scores = {
            str(id2label.get(idx, idx)): round(float(val), 6) for idx, val in enumerate(probs)
        }

        return {
            "target": self.key,
            "hf_id": self.hf_id,
            "offline": True,
            "trust_remote_code": False,
            "load_ms": load_ms,
            "inference_ms": inference_ms,
            "token_count": token_count,
            "raw_logits": [round(float(x), 6) for x in logits],
            "raw_softmax_uncalibrated": raw_scores,
            "calibrated": False,
            "norm_v2_verified": False,
            "note": (
                "Phase 4 runtime diagnostic only: uncalibrated binary softmax without "
                "Phase 5 norm_v2 verification or calibration."
            ),
        }
