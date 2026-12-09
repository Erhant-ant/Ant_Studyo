"""Unit tests for Phase 7 controlled local LLM writing assistant verification gates."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest
from pydantic import ValidationError

WORKER_ROOT = Path(__file__).resolve().parents[1]
if str(WORKER_ROOT) not in sys.path:
    sys.path.insert(0, str(WORKER_ROOT))

from pipeline.writing_assistant import (  # noqa: E402
    compute_span_hash,
    inspect_preliminary_integrity_warning,
    normalize_word_recommendations,
    verify_academic_suggestions,
)
from protocol import AcademicReviewPayload, WordSynonymsPayload  # noqa: E402


def test_verify_academic_suggestions_rejects_phantom_hallucinations() -> None:
    source = (
        "Bu çalışmada iki değişken arasında anlamlı bir ilişki bulunmaktadır "
        "(r = 0,42; p < 0,05) ve örneklem n = 180 olarak seçilmiştir."
    )
    raw = [
        {
            "category": "grammar",
            "original": "olmayan hayalet ifade",
            "suggested": "düzeltilmiş ifade",
            "explanation": "Qwen halüsinasyonu",
        },
        {
            "category": "clarity",
            "original": "anlamlı bir ilişki bulunmaktadır",
            "suggested": "anlamlı bir ilişki bulunmaktadır",
            "explanation": "No-op suggestion must be dropped",
        },
        {
            "category": "academic_tone",
            "original": "örneklem n = 180 olarak seçilmiştir",
            "suggested": "örneklem büyüklüğü n = 180 olarak belirlenmiştir",
            "explanation": "Akademik terim netleştirildi.",
        },
    ]

    verified, rejected = verify_academic_suggestions(source, raw, language="tr-TR")
    assert rejected == 2
    assert len(verified) == 1
    item = verified[0]
    assert source[item["start_char"] : item["end_char"]] == item["original"]
    assert item["validation_warning"] is None
    assert len(item["span_hash"]) == 8
    assert item["span_hash"] == compute_span_hash(item["rule_code"], item["original"])


def test_preliminary_integrity_guard_flags_number_citation_negation_and_causality_shifts() -> None:
    # Number shift
    w_num = inspect_preliminary_integrity_warning(
        "p < 0.05 ve n = 240",
        "p < 0.01 ve n = 240",
        "tr-TR",
    )
    assert w_num is not None and "sayısal" in w_num

    # Citation shift
    w_cite = inspect_preliminary_integrity_warning(
        "Önceki bulgularla uyumludur (Yılmaz, 2024).",
        "Önceki bulgularla uyumludur.",
        "tr-TR",
    )
    assert w_cite is not None and "atıf" in w_cite

    # Negation polarity flip
    w_neg = inspect_preliminary_integrity_warning(
        "Değişkenler arasında anlamlı fark bulunmamaktadır.",
        "Değişkenler arasında anlamlı fark bulunmaktadır.",
        "tr-TR",
    )
    assert w_neg is not None and "olumsuzluk" in w_neg

    # Correlation -> Causation drift
    w_cause = inspect_preliminary_integrity_warning(
        "İki değişken arasında ilişki bulunmaktadır.",
        "Birinci değişken ikinci değişkeni etkilemektedir.",
        "tr-TR",
    )
    assert w_cause is not None and "nedensellik" in w_cause

    # Safe academic phrasing edit
    w_safe = inspect_preliminary_integrity_warning(
        "Bu bulgu çok iyi bir sonuç göstermiştir.",
        "Bu bulgu oldukça güçlü bir sonuç ortaya koymuştur.",
        "tr-TR",
    )
    assert w_safe is None


def test_normalize_word_recommendations_deduplicates_turkish_casing() -> None:
    parsed = {
        "context_role": "Sıfat — yöntemin geçerliliğini niteler",
        "recommendations": [
            {
                "term": "İnceleme",
                "group": "academic",
                "cross_lingual_equivalent": "examination",
                "nuance_note": "Aynı sözcük elenmeli",
                "why_suitable": "Aynı",
                "usage_example": "İnceleme yapıldı.",
            },
            {
                "term": "çözümleme",
                "group": "academic",
                "cross_lingual_equivalent": "analysis",
                "nuance_note": "Yapısal ayrıştırma vurgusu taşır.",
                "why_suitable": "Nicel ve nitel yöntem bağlamına uygundur.",
                "usage_example": "Veri çözümleme süreci üç aşamada yürütülmüştür.",
            },
            {
                "term": "ÇÖZÜMLEME",
                "group": "contextual",
                "cross_lingual_equivalent": "analysis",
                "nuance_note": "Tekrar",
                "why_suitable": "Tekrar",
                "usage_example": "Tekrar",
            },
        ],
    }

    role, recs = normalize_word_recommendations("inceleme", parsed, "tr-TR")
    assert "Sıfat" in role
    assert len(recs) == 1
    assert recs[0]["term"] == "çözümleme"


def test_protocol_payloads_reject_invalid_inputs() -> None:
    with pytest.raises(ValidationError):
        AcademicReviewPayload(text="", language="tr-TR")
    with pytest.raises(ValidationError):
        AcademicReviewPayload(text="ok", language="de-DE")  # type: ignore[arg-type]
    with pytest.raises(ValidationError):
        WordSynonymsPayload(word="", sentence="Test sentence.", language="en-US")
