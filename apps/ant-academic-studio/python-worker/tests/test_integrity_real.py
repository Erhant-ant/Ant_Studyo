"""Real offline MiniLM-L12-v2 + Qwen3.5 Scientific Integrity Guard tests (Phase 8)."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

WORKER_ROOT = Path(__file__).resolve().parents[1]
if str(WORKER_ROOT) not in sys.path:
    sys.path.insert(0, str(WORKER_ROOT))

from adapters.ollama_adapter import probe_ollama_status  # noqa: E402
from memory_manager import ModelMemoryManager  # noqa: E402
from pipeline.integrity_guard import (  # noqa: E402
    SEMANTIC_BLOCK_THRESHOLD,
    run_verify_integrity_pipeline,
)
from pipeline.writing_assistant import run_academic_review_pipeline  # noqa: E402


def test_real_offline_minilm_integrity_guard_and_negation_trap() -> None:
    memory = ModelMemoryManager(initial_profile="balanced")
    try:
        # 1. Valid meaning-preserving Turkish academic paraphrase -> PASS with high cosine
        ok_res = run_verify_integrity_pipeline(
            original=(
                "Bu araştırmada örnekleme 240 lisans öğrencisi dahil edilmiştir "
                "(p < 0,05)."
            ),
            suggested=(
                "Bu çalışmada örnekleme 240 lisans öğrencisi alınmıştır "
                "(p < 0,05)."
            ),
            language="tr-TR",
            memory=memory,
            use_minilm=True,
        )
        assert ok_res["minilm_used"] is True
        assert ok_res["semantic_not_standalone_proof"] is True
        assert ok_res["semantic_similarity"] is not None
        assert ok_res["semantic_similarity"] >= 0.78
        assert ok_res["status"] == "pass"

        # 2. Numeric/p-value trap: MiniLM stays above semantic block threshold (>=0.65)
        #    YET deterministic Scientific Integrity Guard hard-blocks it!
        num_trap = run_verify_integrity_pipeline(
            original="Bu araştırmada örnekleme 240 lisans öğrencisi dahil edilmiştir (p < 0,05).",
            suggested="Bu araştırmada örnekleme 120 lisans öğrencisi dahil edilmiştir (p < 0,01).",
            language="tr-TR",
            memory=memory,
            use_minilm=True,
        )
        assert num_trap["minilm_used"] is True
        assert num_trap["semantic_similarity"] is not None
        assert num_trap["semantic_similarity"] >= SEMANTIC_BLOCK_THRESHOLD
        assert num_trap["status"] == "blocked"
        assert any(v["code"] == "number_or_percentage_altered" for v in num_trap["violations"])
        assert any(v["code"] == "statistic_or_sample_altered" for v in num_trap["violations"])

        # 3. Negation polarity flip -> hard-blocked with explicit negation_flipped invariant
        neg_res = run_verify_integrity_pipeline(
            original="İki değişken arasında anlamlı bir ilişki bulunmaktadır.",
            suggested="İki değişken arasında anlamlı bir ilişki bulunmamaktadır.",
            language="tr-TR",
            memory=memory,
            use_minilm=True,
        )
        assert neg_res["minilm_used"] is True
        assert neg_res["status"] == "blocked"
        assert any(v["code"] == "negation_flipped" for v in neg_res["violations"])

        # 3. Correlation -> Causation hard-blocked even when MiniLM runs
        cause_res = run_verify_integrity_pipeline(
            original="İki değişken arasında ilişki bulunmaktadır.",
            suggested="Birinci değişken ikinci değişkeni etkilemektedir.",
            language="tr-TR",
            memory=memory,
            use_minilm=True,
        )
        assert cause_res["status"] == "blocked"
        assert any(v["code"] == "causality_shift" for v in cause_res["violations"])

        # 4. Severe semantic drift caught by real offline MiniLM (< 0.65)
        drift_res = run_verify_integrity_pipeline(
            original="Katılımcıların okuma alışkanlıkları anket aracılığıyla değerlendirilmiştir.",
            suggested="Kuzey Atlantik akıntıları kıyı sıcaklıklarını belirlemektedir.",
            language="tr-TR",
            memory=memory,
            use_minilm=True,
        )
        assert drift_res["minilm_used"] is True
        assert drift_res["semantic_similarity"] is not None
        assert drift_res["semantic_similarity"] < 0.65
        assert drift_res["status"] == "blocked"
        assert any(v["code"] == "semantic_drift_severe" for v in drift_res["violations"])
    finally:
        memory.unload_all(include_ollama=False)


def test_real_end_to_end_qwen_review_guarded_by_offline_minilm() -> None:
    status = probe_ollama_status()
    if not status.reachable or not status.default_model_available:
        pytest.skip("Local Ollama 127.0.0.1:11434 or qwen3.5:4b not reachable")

    memory = ModelMemoryManager(initial_profile="economic")
    source_text = (
        "This study investigates how peer review routines relate to graduate writing quality "
        "across cohorts (r = 0.39, p < 0.05, n = 145). The results were pretty much very good "
        "and show a lot of practical things for faculty mentors."
    )

    try:
        res = run_academic_review_pipeline(
            text=source_text,
            language="en-US",
            profile="article",
            memory=memory,
            max_suggestions=3,
        )
        assert res["json_valid"] is True
        all_items = list(res["suggestions"]) + list(res["blocked_suggestions"])
        assert len(all_items) >= 1
        assert res["minilm_duration_ms"] is not None
        for item in all_items:
            assert item["integrity"]["minilm_used"] is True
            assert item["integrity"]["semantic_not_standalone_proof"] is True
            assert item["integrity"]["semantic_similarity"] is not None
    finally:
        memory.unload_all(include_ollama=True)
