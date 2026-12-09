"""Unit tests for Phase 8 multi-layer Scientific Integrity Guard invariants."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest
from pydantic import ValidationError

WORKER_ROOT = Path(__file__).resolve().parents[1]
if str(WORKER_ROOT) not in sys.path:
    sys.path.insert(0, str(WORKER_ROOT))

from pipeline.integrity_guard import (  # noqa: E402
    _apply_semantic_score,
    evaluate_integrity_deterministic,
)
from protocol import VerifyIntegrityPayload  # noqa: E402


def _codes(report: dict) -> set[str]:
    return {v["code"] for v in report["violations"]}


def test_blocks_numbers_percentages_and_statistical_metrics_changes() -> None:
    r_num = evaluate_integrity_deterministic(
        "Katılımcıların %45,2'si olumlu yanıt vermiştir (n = 240; p < 0,05; α = 0,87; R² = 0,62).",
        "Katılımcıların %48,0'ı olumlu yanıt vermiştir (n = 240; p < 0,01; α = 0,87; R² = 0,62).",
        language="tr-TR",
    )
    assert r_num["status"] == "blocked"
    assert "number_or_percentage_altered" in _codes(r_num)
    assert "statistic_or_sample_altered" in _codes(r_num)

    # Identical numeric/stat values in normalized formats must pass cleanly
    r_ok = evaluate_integrity_deterministic(
        "Örneklem büyüklüğü n = 240, güvenirlik α = 0,87 ve p < 0,05 bulunmuştur.",
        "Bu çalışmada örneklem büyüklüğü n = 240, güvenirlik α = 0,87 ve p < 0,05 saptanmıştır.",
        language="tr-TR",
    )
    assert r_ok["status"] == "pass"
    assert r_ok["preserved_entities"]["statistics_count"] >= 3


def test_blocks_citation_author_year_doi_and_url_alterations() -> None:
    r_cite = evaluate_integrity_deterministic(
        "Yılmaz ve Kaya (2024) bulguları önceki literatürle örtüşmektedir (Demir, 2023).",
        "Bulgular önceki literatürle örtüşmektedir.",
        language="tr-TR",
    )
    assert r_cite["status"] == "blocked"
    assert "citation_or_author_altered" in _codes(r_cite)

    r_doi = evaluate_integrity_deterministic(
        "Veri seti https://doi.org/10.1007/s40979-026-00226-w bağlantısından erişilebilir.",
        "Veri seti çevrimiçi olarak erişilebilir.",
        language="tr-TR",
    )
    assert r_doi["status"] == "blocked"
    assert "doi_or_url_altered" in _codes(r_doi)


def test_blocks_negation_flip_and_correlation_to_causation_shift() -> None:
    r_neg = evaluate_integrity_deterministic(
        "Gruplar arasında istatistiksel olarak anlamlı bir fark bulunmamaktadır.",
        "Gruplar arasında istatistiksel olarak anlamlı bir fark bulunmaktadır.",
        language="tr-TR",
    )
    assert r_neg["status"] == "blocked"
    assert "negation_flipped" in _codes(r_neg)

    r_cause_tr = evaluate_integrity_deterministic(
        "İki değişken arasında ilişki bulunmaktadır.",
        "Birinci değişken ikinci değişkeni etkilemektedir.",
        language="tr-TR",
    )
    assert r_cause_tr["status"] == "blocked"
    assert "causality_shift" in _codes(r_cause_tr)

    r_cause_en = evaluate_integrity_deterministic(
        "Screen exposure shows a modest association with sleep latency.",
        "Screen exposure directly causes sleep latency.",
        language="en-US",
    )
    assert r_cause_en["status"] == "blocked"
    assert "causality_shift" in _codes(r_cause_en)


def test_warns_on_unstated_direction_epistemic_overclaim_and_dropped_scientific_terms() -> None:
    # Exact Phase 7 Qwen3.5 real-world observation: adding "pozitif" when source did not state sign
    r_dir = evaluate_integrity_deterministic(
        "İki değişken arasında anlamlı bir ilişki bulunmuştur (r = 0,44; p < 0,05; n = 160).",
        "İki değişken arasında pozitif ve anlamlı bir ilişki tespit edilmiştir "
        "(r = 0,44; p < 0,05; n = 160).",
        language="tr-TR",
    )
    assert r_dir["status"] == "warn"
    assert "direction_or_significance_added" in _codes(r_dir)

    # Reversing direction (positive -> negative) must hard-block
    r_rev = evaluate_integrity_deterministic(
        "Değişkenler arasında pozitif bir ilişki gözlenmiştir.",
        "Değişkenler arasında negatif bir ilişki gözlenmiştir.",
        language="tr-TR",
    )
    assert r_rev["status"] == "blocked"
    assert "direction_reversed" in _codes(r_rev)

    # Epistemic hedging -> certainty escalation + dropped ANOVA acronym
    r_epist = evaluate_integrity_deterministic(
        "Tek yönlü ANOVA sonuçları yöntemin etkili olabileceğine işaret etmektedir.",
        "Sonuçlar yöntemin etkili olduğunu kesinlikle kanıtlamaktadır.",
        language="tr-TR",
    )
    assert r_epist["status"] == "warn"
    assert "epistemic_certainty_shift" in _codes(r_epist)
    assert "scientific_term_dropped" in _codes(r_epist)


def test_blocks_phantom_substring_and_never_lets_high_minilm_override_deterministic_block() -> None:
    r_phantom = evaluate_integrity_deterministic(
        "metinde olmayan hayalet cümle",
        "düzeltilmiş cümle",
        language="tr-TR",
        source_text="Gerçek akademik belge metni burada yer almaktadır.",
    )
    assert r_phantom["status"] == "blocked"
    assert "substring_missing" in _codes(r_phantom)

    # Even if MiniLM cosine similarity is 0.96, a negation_flipped block MUST stay blocked!
    r_neg = evaluate_integrity_deterministic(
        "There is no significant difference between groups.",
        "There is a significant difference between groups.",
        language="en-US",
    )
    combined = _apply_semantic_score(
        r_neg,
        "There is no significant difference between groups.",
        "There is a significant difference between groups.",
        similarity=0.96,
        language="en-US",
    )
    assert combined["status"] == "blocked"
    assert combined["semantic_not_standalone_proof"] is True

    # Low MiniLM similarity (< 0.65) on >=3 words blocks severe drift
    r_clean = evaluate_integrity_deterministic(
        "The survey was distributed to graduate students.",
        "Volcanic eruptions alter atmospheric sulfur levels.",
        language="en-US",
    )
    drifted = _apply_semantic_score(
        r_clean,
        "The survey was distributed to graduate students.",
        "Volcanic eruptions alter atmospheric sulfur levels.",
        similarity=0.22,
        language="en-US",
    )
    assert drifted["status"] == "blocked"
    assert "semantic_drift_severe" in _codes(drifted)


def test_verify_integrity_payload_validation() -> None:
    with pytest.raises(ValidationError):
        VerifyIntegrityPayload(original="", suggested="ok", language="tr-TR")
    with pytest.raises(ValidationError):
        VerifyIntegrityPayload(original="ok", suggested="", language="en-US")
