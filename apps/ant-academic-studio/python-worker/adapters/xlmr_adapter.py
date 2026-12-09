"""Lazy offline adapter for ertoluk/ai-metin-dedektor (XLM-RoBERTa)."""

from __future__ import annotations

import json
import threading
import time
from pathlib import Path
from typing import Any

from adapters.base import BaseHfAdapter, ProgressCallback, check_cancelled
from adapters.hf_offline import enforce_offline_hf_env

XLMR_HF_ID = "ertoluk/ai-metin-dedektor"


class XlmrAdapter(BaseHfAdapter):
    key = "xlmr"
    hf_id = XLMR_HF_ID
    role = "Multilingual (TR+EN) AI Signal Detector #2 (Binary — >=60 words required)"

    def __init__(self) -> None:
        super().__init__()
        self._tokenizer: Any = None
        self._model: Any = None
        self.published_thresholds: dict[str, float] = {"ALT": 0.48, "UST": 0.95}

    def _load_from_snapshot(self, snapshot_path: str) -> None:
        enforce_offline_hf_env()
        esikler_path = Path(snapshot_path) / "esikler.json"
        if esikler_path.is_file():
            try:
                meta = json.loads(esikler_path.read_text(encoding="utf-8"))
                self.published_thresholds = {
                    "ALT": float(meta.get("ALT", 0.48)),
                    "UST": float(meta.get("UST", 0.95)),
                }
            except Exception:
                pass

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
        cancel_event: threading.Event | None = None,
        on_progress: ProgressCallback | None = None,
    ) -> tuple[list[dict[str, Any]], int, int]:
        """Runs offline batched inference returning raw logits + softmax per text."""
        load_ms = self.ensure_loaded(cancel_event=cancel_event, on_progress=on_progress)
        check_cancelled(cancel_event)
        if not texts:
            return [], load_ms, 0

        import torch

        results: list[dict[str, Any]] = []
        t0 = time.perf_counter()
        total = len(texts)

        for start in range(0, total, max(1, batch_size)):
            check_cancelled(cancel_event)
            batch = texts[start : start + batch_size]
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
            cancel_event=cancel_event,
            on_progress=on_progress,
        )
        item = scored[0]
        id2label = getattr(self._model.config, "id2label", {0: "insan", 1: "AI"})
        raw_scores = {
            str(id2label.get(0, "insan")): item["raw_human_prob"],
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
            "published_thresholds": self.published_thresholds,
            "calibrated": False,
            "note": (
                "Uncalibrated binary softmax. Published esikler.json 3-band thresholds "
                "(<0.48 human, 0.48-0.95 uncertain, >0.95 AI) require >=60 words."
            ),
        }
