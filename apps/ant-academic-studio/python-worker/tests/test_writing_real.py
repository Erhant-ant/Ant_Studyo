"""Real local Ollama qwen3.5:4b inference tests for Phase 7 writing assistant & word recommender."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

WORKER_ROOT = Path(__file__).resolve().parents[1]
if str(WORKER_ROOT) not in sys.path:
    sys.path.insert(0, str(WORKER_ROOT))

from adapters.ollama_adapter import probe_ollama_status  # noqa: E402
from memory_manager import ModelMemoryManager  # noqa: E402
from pipeline.writing_assistant import (  # noqa: E402
    run_academic_review_pipeline,
    run_word_synonyms_pipeline,
)


def _require_local_qwen() -> None:
    status = probe_ollama_status()
    if not status.reachable or not status.default_model_available:
        pytest.skip("Local Ollama 127.0.0.1:11434 or qwen3.5:4b not reachable")


def test_real_qwen_turkish_academic_review_produces_verified_substrings() -> None:
    _require_local_qwen()
    memory = ModelMemoryManager(initial_profile="economic")
    source_text = (
        "Bu çalışmada eğitim teknolojilerinin öğrencilerin akademik başarısı ile "
        "ilişkisi incelenmiştir. Bulgular bayağı iyi çıkmış ve iki değişken arasında "
        "anlamlı bir ilişki bulunmuştur (r = 0,44; p < 0,05; n = 160). "
        "Ayrıca bu durum öğretmen adayları için de çok iyi bir gelişme olarak görülmektedir."
    )

    try:
        res = run_academic_review_pipeline(
            text=source_text,
            language="tr-TR",
            profile="article",
            memory=memory,
            max_suggestions=4,
        )
        assert res["engine"] == "ant-writing-assistant-v1"
        assert res["model"] == "qwen3.5:4b"
        assert res["json_valid"] is True
        assert res["duration_ms"] > 0
        assert res["tokens_per_sec"] is not None and res["tokens_per_sec"] > 0

        # Every verified suggestion MUST map verbatim onto source_text
        for item in res["suggestions"]:
            s, e = item["start_char"], item["end_char"]
            assert source_text[s:e] == item["original"]
            assert item["original"] != item["suggested"]
            assert len(item["explanation"]) > 0
    finally:
        memory.unload_all(include_ollama=True)


def test_real_qwen_turkish_and_english_contextual_word_recommender() -> None:
    _require_local_qwen()
    memory = ModelMemoryManager(initial_profile="balanced")
    try:
        tr_res = run_word_synonyms_pipeline(
            word="etkili",
            sentence=(
                "Uygulanan karma öğretim modeli lisans öğrencilerinin kavramsal "
                "öğrenme düzeyini artırmada etkili bulunmuştur."
            ),
            language="tr-TR",
            profile="thesis",
            memory=memory,
        )
        assert tr_res["json_valid"] is True
        assert tr_res["model"] == "qwen3.5:4b"
        assert len(tr_res["recommendations"]) >= 2
        for rec in tr_res["recommendations"]:
            assert rec["term"].strip().lower() != "etkili"
            assert rec["group"] in ("academic", "simpler", "contextual")
            assert len(rec["cross_lingual_equivalent"]) > 0
            assert len(rec["nuance_note"]) > 0
            assert len(rec["usage_example"]) > 0

        en_res = run_word_synonyms_pipeline(
            word="important",
            sentence=(
                "Controlling for socioeconomic background is important when estimating "
                "longitudinal literacy gains."
            ),
            language="en-US",
            profile="article",
            memory=memory,
        )
        assert en_res["json_valid"] is True
        assert len(en_res["recommendations"]) >= 2
        for rec in en_res["recommendations"]:
            assert rec["term"].strip().lower() != "important"
            assert len(rec["cross_lingual_equivalent"]) > 0
    finally:
        memory.unload_all(include_ollama=True)
