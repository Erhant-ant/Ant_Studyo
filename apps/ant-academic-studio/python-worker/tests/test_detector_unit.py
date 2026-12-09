"""Unit tests for Phase 5 academic segmentation, norm_v2 compat, calibration, and disagreement."""

from __future__ import annotations

import sys
from pathlib import Path

WORKER_ROOT = Path(__file__).resolve().parents[1]
if str(WORKER_ROOT) not in sys.path:
    sys.path.insert(0, str(WORKER_ROOT))

from pipeline.calibration import (  # noqa: E402
    DEFAULT_CALIBRATION,
    DetectorVote,
    classify_xlmr_band,
    compute_measurement_a,
    compute_measurement_b,
    fuse_segment_votes,
    norm_v2_turkish_compat,
    softmax_ai_prob,
)
from pipeline.segmentation import (  # noqa: E402
    build_token_safe_windows,
    detect_segment_language,
    segment_academic_document,
    split_sentences_with_offsets,
)


def test_norm_v2_turkish_compat_preserves_turkish_casing_and_cleans_artifacts() -> None:
    raw = (
        "\ufeffİstanbul\u200b Üniversitesi\u00a0— “nicel\u00ad analiz”\u2026"
        "   p < 0,05   Işık ve ılık."
    )
    cleaned = norm_v2_turkish_compat(raw)
    assert cleaned == 'İstanbul Üniversitesi - "nicel analiz"... p < 0,05 Işık ve ılık.'
    assert "İstanbul" in cleaned
    assert "Işık" in cleaned
    assert "ılık" in cleaned
    assert "\u200b" not in cleaned
    assert "\ufeff" not in cleaned


def test_sentence_splitter_protects_turkish_and_english_abbreviations_and_decimals() -> None:
    para = (
        "Prof. Dr. Yılmaz vd. (2024) tarafından yürütülen çalışmada p < 0.05 ve r = 0,64 "
        "düzeyinde anlamlı ilişki bulunmuştur (bkz. Tablo 1). İkinci cümlede bulgular "
        "tartışılmıştır."
    )
    spans = split_sentences_with_offsets(para, base_offset=0)
    assert len(spans) == 2
    assert spans[0].text.startswith("Prof. Dr. Yılmaz vd.")
    assert spans[1].text.startswith("İkinci cümlede")
    for s in spans:
        assert para[s.start_char : s.end_char] == s.text


def test_segmentation_excludes_bibliography_quotes_tables_headings_and_keeps_offsets() -> None:
    doc = (
        "# Yöntem ve Bulgular\n\n"
        "İstanbul Üniversitesi eğitim fakültesinde yürütülen bu nicel çalışmada örneklem "
        "büyüklüğü güç analizi ile önceden hesaplanmış ve çoklu regresyon modeli kurulmuştur.\n\n"
        "> Doğrudan alıntılanan bu ifade yazarın kendi düz yazısı olarak puanlanmamalıdır.\n\n"
        "| Değişken | Ortalama | SS |\n"
        "| Yaş | 24.5 | 3.1 |\n\n"
        "https://doi.org/10.1007/s40979-026-00226-w\n\n"
        "Kaynakça\n\n"
        "Yılmaz, A. (2024). Akademik Yazımda İstatistiksel Yöntemler. Ankara: Akademi Yayınları."
    )
    segs = segment_academic_document(doc, language_hint="tr-TR")
    assert len(segs) == 7

    for seg in segs:
        assert doc[seg.start_char : seg.end_char] == seg.text

    assert segs[0].excluded and segs[0].exclusion_reason == "heading_or_metadata"
    assert not segs[1].excluded and segs[1].language == "tr"
    assert segs[2].excluded and segs[2].exclusion_reason == "direct_quote"
    assert segs[3].excluded and segs[3].exclusion_reason == "table_or_code_or_formula"
    assert segs[4].excluded and segs[4].exclusion_reason == "citation_or_doi_line"
    assert segs[5].excluded and segs[5].exclusion_reason == "bibliography_section"
    assert segs[6].excluded and segs[6].exclusion_reason == "bibliography_section"


def test_language_routing_and_sliding_windows() -> None:
    tr_text = (
        "Bu çalışmada örneklem büyüklüğü ve regresyon katsayıları ayrıntılı incelenmiştir."
    )
    en_text = "In this study, the sample size and regression coefficients were analyzed carefully."
    assert detect_segment_language(tr_text) == "tr"
    assert detect_segment_language(en_text) == "en"

    # Build a 260-word paragraph -> must split into >=2 overlapping windows <= 165 words
    sentence = (
        "Bu cümle akademik metin bölümlemesinin uzun paragrafları doğru böldüğünü test eder. "
    )
    long_para = (sentence * 25).strip()
    sents = split_sentences_with_offsets(long_para, base_offset=0)
    windows = build_token_safe_windows(long_para, sents, max_words_per_window=120)
    assert len(windows) >= 2
    assert all(len(w.split()) <= 125 for w in windows)


def test_disagreement_resolves_to_uncertain_never_blind_average() -> None:
    # Reproduce the documented Phase 0 conflict: BERTurk ~0.01 vs XLM-R ~0.99
    b_vote = DetectorVote(
        model_key="berturk",
        raw_logits=[2.4, -2.3],
        raw_ai_prob=0.009,
        scaled_ai_prob=round(softmax_ai_prob([2.4, -2.3], 1.6), 4),
        band="human",
    )
    x_vote = DetectorVote(
        model_key="xlmr",
        raw_logits=[-2.6, 2.7],
        raw_ai_prob=0.995,
        scaled_ai_prob=round(softmax_ai_prob([-2.6, 2.7], 1.35), 4),
        band="ai",
    )
    fused = fuse_segment_votes([b_vote, x_vote], word_count=95)
    assert fused["label"] == "uncertain"
    assert fused["disagreement"] is True
    assert fused["disagreement_delta"] >= 0.35
    assert fused["confidence_band"] == "none"


def test_xlmr_short_text_gate_and_separate_ab_measurements() -> None:
    # XLM-R below 60 words must not emit `ai`
    assert classify_xlmr_band(0.98, word_count=35) == "uncertain"
    assert classify_xlmr_band(0.98, word_count=70) == "ai"
    assert classify_xlmr_band(0.20, word_count=70) == "human"

    # Separate Measurement A & B: structural Mixed when substantial human & AI blocks coexist
    segs = [
        {
            "excluded": False,
            "word_count": 90,
            "label": "human",
            "disagreement": False,
            "detector_votes": [
                {
                    "model_key": "berturk",
                    "raw_ai_prob": 0.08,
                    "scaled_ai_prob": 0.14,
                    "band": "human",
                },
                {
                    "model_key": "xlmr",
                    "raw_ai_prob": 0.12,
                    "scaled_ai_prob": 0.18,
                    "band": "human",
                },
            ],
        },
        {
            "excluded": False,
            "word_count": 90,
            "label": "ai",
            "disagreement": False,
            "detector_votes": [
                {
                    "model_key": "berturk",
                    "raw_ai_prob": 0.96,
                    "scaled_ai_prob": 0.88,
                    "band": "ai",
                },
                {
                    "model_key": "xlmr",
                    "raw_ai_prob": 0.98,
                    "scaled_ai_prob": 0.92,
                    "band": "ai",
                },
            ],
        },
        {
            "excluded": True,
            "word_count": 20,
            "label": "excluded",
            "disagreement": False,
            "detector_votes": [],
        },
    ]
    mb = compute_measurement_b(segs)
    assert mb["qualified_words"] == 180
    assert mb["excluded_words"] == 20
    assert mb["human_aligned_pct"] == 45.0
    assert mb["ai_aligned_pct"] == 45.0
    assert mb["unscored_or_excluded_pct"] == 10.0

    ma = compute_measurement_a(segs, mb, DEFAULT_CALIBRATION)
    assert ma["label"] == "mixed"
    assert ma["mixed_derivation"] == "segment_composition_only"
    # Binary classifiers must NEVER invent a 3-class mixed probability
    assert ma["signal_scores"]["mixed_signal"] is None
    assert len(ma["detector_summaries"]) == 2
