"""End-to-end local AI signal detection pipeline (Phase 5).

Runs strictly offline using locally cached BERTurk v2 and XLM-R sequentially under the
active performance profile's memory budget. Produces strictly separated Measurement A
(document classification) and Measurement B (segment distribution), plus optional
sentence-level breakdowns explicitly tagged as lower-reliability.
"""

from __future__ import annotations

import threading
import time
from typing import Any

from adapters.base import ProgressCallback, check_cancelled
from adapters.berturk_adapter import BERTURK_HF_ID, BerturkAdapter
from adapters.xlmr_adapter import XLMR_HF_ID, XlmrAdapter
from memory_manager import ModelMemoryManager
from pipeline.calibration import (
    DEFAULT_CALIBRATION,
    CalibrationProfile,
    DetectorVote,
    aggregate_window_logits,
    classify_berturk_band,
    classify_xlmr_band,
    compute_measurement_a,
    compute_measurement_b,
    fuse_segment_votes,
    softmax_ai_prob,
)
from pipeline.segmentation import TextSegment, count_words, segment_academic_document


def _dominant_language(segments: list[TextSegment], hint: str | None) -> str:
    tr_words = sum(s.word_count for s in segments if not s.excluded and s.language == "tr")
    en_words = sum(s.word_count for s in segments if not s.excluded and s.language == "en")
    if tr_words > 0 and en_words > 0 and min(tr_words, en_words) / (tr_words + en_words) >= 0.2:
        return "mixed"
    if tr_words > en_words:
        return "tr"
    if en_words > tr_words:
        return "en"
    if hint == "tr-TR":
        return "tr"
    if hint == "en-US":
        return "en"
    return "unknown"


def _build_warnings(
    measurement_a: dict[str, Any],
    measurement_b: dict[str, Any],
    dominant_lang: str,
    include_sentences: bool,
    models_used: list[str],
) -> list[str]:
    warnings: list[str] = [
        "not_authorship_proof",
        "uncalibrated_pre_phase11",
    ]
    if "berturk" in models_used:
        warnings.append("berturk_norm_v2_approx")
    if "xlmr" in models_used:
        warnings.append("xlmr_domain_shift")
    if dominant_lang in ("en", "mixed"):
        warnings.append("esl_false_positive_caution")
    if measurement_b["qualified_words"] < DEFAULT_CALIBRATION.min_document_words:
        warnings.append("insufficient_text")
    elif measurement_a["low_context_warning"]:
        warnings.append("short_document_context")
    if measurement_a["disagreement_detected"]:
        warnings.append("model_disagreement")
    if include_sentences:
        warnings.append("sentence_lower_reliability")
    return warnings


def run_ai_detection_pipeline(
    text: str,
    memory: ModelMemoryManager,
    language_hint: str | None = None,
    include_sentences: bool = True,
    calibration: CalibrationProfile = DEFAULT_CALIBRATION,
    cancel_event: threading.Event | None = None,
    on_progress: ProgressCallback | None = None,
) -> dict[str, Any]:
    """Executes the full Phase 5 AI detection pipeline with sequential memory-safe passes."""
    t_total = time.perf_counter()
    check_cancelled(cancel_event)

    if on_progress:
        on_progress("Segmenting academic prose and filtering exclusions...", 10)

    segments = segment_academic_document(text, language_hint=language_hint)
    dominant_lang = _dominant_language(segments, language_hint)

    qualified_words = sum(s.word_count for s in segments if not s.excluded)
    if qualified_words < calibration.min_document_words:
        # Minimum text length gate: NEVER fabricate AI/Human scores on short text!
        serialized_segments = [
            _serialize_non_scored_segment(
                seg, "insufficient_text" if not seg.excluded else "excluded"
            )
            for seg in segments
        ]
        measurement_b = compute_measurement_b(serialized_segments)
        measurement_a = compute_measurement_a(serialized_segments, measurement_b, calibration)
        duration_ms = int((time.perf_counter() - t_total) * 1000)
        if on_progress:
            on_progress("Insufficient qualified prose (< 60 words).", 100)
        return {
            "engine": "ant-ai-detector-v1",
            "detected_language": dominant_lang,
            "models_used": [],
            "model_versions": {},
            "norm_v2_mode": "canonical_turkish_unicode_compat",
            "norm_v2_upstream_verified": False,
            "calibration_status": calibration.status,
            "duration_ms": duration_ms,
            "ram_rss_mb": memory.current_rss_mb(),
            "document_classification": measurement_a,
            "segment_distribution": measurement_b,
            "segments": serialized_segments,
            "warnings": _build_warnings(
                measurement_a, measurement_b, dominant_lang, False, []
            ),
        }

    # Determine which paragraph windows and optional sentence spans need scoring
    scorable_segments = [
        s for s in segments if not s.excluded and s.word_count >= calibration.min_segment_words
    ]
    tr_segments = [s for s in scorable_segments if s.language == "tr"]

    # Paragraph window texts + index maps
    tr_window_texts: list[str] = []
    tr_window_slices: dict[int, tuple[int, int, list[int]]] = {}
    for seg in tr_segments:
        start_i = len(tr_window_texts)
        wins = seg.windows or [seg.text]
        tr_window_texts.extend(wins)
        tr_window_slices[seg.index] = (
            start_i,
            len(tr_window_texts),
            [count_words(w) for w in wins],
        )

    all_window_texts: list[str] = []
    all_window_slices: dict[int, tuple[int, int, list[int]]] = {}
    for seg in scorable_segments:
        start_i = len(all_window_texts)
        wins = seg.windows or [seg.text]
        all_window_texts.extend(wins)
        all_window_slices[seg.index] = (
            start_i,
            len(all_window_texts),
            [count_words(w) for w in wins],
        )

    # Optional sentence-level spans (strictly >= 12 words to avoid 3-word sentence noise)
    tr_sent_texts: list[str] = []
    tr_sent_keys: list[tuple[int, int]] = []
    all_sent_texts: list[str] = []
    all_sent_keys: list[tuple[int, int]] = []
    if include_sentences:
        for seg in scorable_segments:
            for sent in seg.sentences:
                if sent.word_count < 12:
                    continue
                all_sent_keys.append((seg.index, sent.index))
                all_sent_texts.append(sent.text)
                if seg.language == "tr":
                    tr_sent_keys.append((seg.index, sent.index))
                    tr_sent_texts.append(sent.text)

    models_used: list[str] = []
    model_versions: dict[str, str] = {}
    berturk_seg_votes: dict[int, DetectorVote] = {}
    berturk_sent_votes: dict[tuple[int, int], DetectorVote] = {}
    xlmr_seg_votes: dict[int, DetectorVote] = {}
    xlmr_sent_votes: dict[tuple[int, int], DetectorVote] = {}
    cache_hits = 0
    cache_misses = 0

    batch_size = 8 if memory.profile == "high_performance" else 4

    # Pass 1: BERTurk v2 for Turkish prose only (sequentially before XLM-R for 16 GB RAM safety)
    if tr_segments:
        check_cancelled(cancel_event)
        berturk: BerturkAdapter = memory.get_adapter("berturk")  # type: ignore[assignment]
        combined_tr = tr_window_texts + tr_sent_texts
        scored_tr_map: list[dict[str, Any] | None] = [None] * len(combined_tr)
        uncached_tr_indices: list[int] = []
        uncached_tr_texts: list[str] = []

        for idx, span_text in enumerate(combined_tr):
            cached = memory.segment_cache.get("berturk", "norm_v2_compat", span_text)
            if cached is not None:
                scored_tr_map[idx] = cached
                cache_hits += 1
            else:
                uncached_tr_indices.append(idx)
                uncached_tr_texts.append(span_text)
                cache_misses += 1

        if uncached_tr_texts:
            if on_progress:
                on_progress("Loading BERTurk v2 (offline Turkish detector)...", 25)
            memory.prepare_for_model("berturk")
            if on_progress:
                on_progress(
                    f"Scoring {len(uncached_tr_texts)} uncached Turkish spans with BERTurk v2...",
                    40,
                )
            fresh_tr, _, _ = berturk.score_texts(
                uncached_tr_texts,
                batch_size=batch_size,
                apply_norm_v2=True,
                cancel_event=cancel_event,
            )
            for idx, span_text, score in zip(
                uncached_tr_indices, uncached_tr_texts, fresh_tr, strict=True
            ):
                scored_tr_map[idx] = score
                memory.segment_cache.put("berturk", "norm_v2_compat", span_text, score)

        scored_tr = [item for item in scored_tr_map if item is not None]
        models_used.append("berturk")
        b_snap = berturk.status_snapshot().snapshot_dir or "local"
        model_versions["berturk"] = f"{BERTURK_HF_ID}@{b_snap}"

        win_out = scored_tr[: len(tr_window_texts)]
        sent_out = scored_tr[len(tr_window_texts) :]

        for seg in tr_segments:
            s_i, e_i, w_weights = tr_window_slices[seg.index]
            agg_logits = aggregate_window_logits(
                [item["raw_logits"] for item in win_out[s_i:e_i]],
                w_weights,
            )
            raw_p = softmax_ai_prob(agg_logits, temperature=1.0)
            scaled_p = softmax_ai_prob(agg_logits, temperature=calibration.berturk_temperature)
            berturk_seg_votes[seg.index] = DetectorVote(
                model_key="berturk",
                raw_logits=[round(agg_logits[0], 6), round(agg_logits[1], 6)],
                raw_ai_prob=round(raw_p, 6),
                scaled_ai_prob=round(scaled_p, 6),
                band=classify_berturk_band(scaled_p, calibration),
                below_min_words=seg.word_count < calibration.min_segment_words,
            )

        for key, item in zip(tr_sent_keys, sent_out, strict=True):
            lg = item["raw_logits"]
            scaled_p = softmax_ai_prob(lg, temperature=calibration.berturk_temperature)
            berturk_sent_votes[key] = DetectorVote(
                model_key="berturk",
                raw_logits=lg,
                raw_ai_prob=item["raw_ai_prob"],
                scaled_ai_prob=round(scaled_p, 6),
                band=classify_berturk_band(scaled_p, calibration),
                below_min_words=True,
            )

        memory.post_job_cleanup("berturk")

    # Pass 2: XLM-R for all TR + EN prose (auto-evicts BERTurk under balanced/economic profiles)
    if scorable_segments:
        check_cancelled(cancel_event)
        xlmr: XlmrAdapter = memory.get_adapter("xlmr")  # type: ignore[assignment]
        combined_all = all_window_texts + all_sent_texts
        scored_all_map: list[dict[str, Any] | None] = [None] * len(combined_all)
        uncached_all_indices: list[int] = []
        uncached_all_texts: list[str] = []

        for idx, span_text in enumerate(combined_all):
            cached = memory.segment_cache.get("xlmr", "raw", span_text)
            if cached is not None:
                scored_all_map[idx] = cached
                cache_hits += 1
            else:
                uncached_all_indices.append(idx)
                uncached_all_texts.append(span_text)
                cache_misses += 1

        if uncached_all_texts:
            if on_progress:
                on_progress("Loading XLM-R (offline TR/EN detector)...", 62)
            memory.prepare_for_model("xlmr")
            if on_progress:
                on_progress(
                    f"Scoring {len(uncached_all_texts)} uncached spans with XLM-R...", 76
                )
            fresh_all, _, _ = xlmr.score_texts(
                uncached_all_texts,
                batch_size=batch_size,
                cancel_event=cancel_event,
            )
            for idx, span_text, score in zip(
                uncached_all_indices, uncached_all_texts, fresh_all, strict=True
            ):
                scored_all_map[idx] = score
                memory.segment_cache.put("xlmr", "raw", span_text, score)

        scored_all = [item for item in scored_all_map if item is not None]
        models_used.append("xlmr")
        model_versions["xlmr"] = f"{XLMR_HF_ID}@{xlmr.status_snapshot().snapshot_dir or 'local'}"

        win_out = scored_all[: len(all_window_texts)]
        sent_out = scored_all[len(all_window_texts) :]

        for seg in scorable_segments:
            s_i, e_i, w_weights = all_window_slices[seg.index]
            agg_logits = aggregate_window_logits(
                [item["raw_logits"] for item in win_out[s_i:e_i]],
                w_weights,
            )
            raw_p = softmax_ai_prob(agg_logits, temperature=1.0)
            scaled_p = softmax_ai_prob(agg_logits, temperature=calibration.xlmr_temperature)
            xlmr_seg_votes[seg.index] = DetectorVote(
                model_key="xlmr",
                raw_logits=[round(agg_logits[0], 6), round(agg_logits[1], 6)],
                raw_ai_prob=round(raw_p, 6),
                scaled_ai_prob=round(scaled_p, 6),
                band=classify_xlmr_band(raw_p, seg.word_count, calibration),
                below_min_words=seg.word_count < calibration.xlmr_reliable_min_words,
            )

        for key, item in zip(all_sent_keys, sent_out, strict=True):
            lg = item["raw_logits"]
            raw_p = item["raw_ai_prob"]
            scaled_p = softmax_ai_prob(lg, temperature=calibration.xlmr_temperature)
            seg_obj = segments[key[0]]
            sent_wc = seg_obj.sentences[key[1]].word_count
            xlmr_sent_votes[key] = DetectorVote(
                model_key="xlmr",
                raw_logits=lg,
                raw_ai_prob=raw_p,
                scaled_ai_prob=round(scaled_p, 6),
                band=classify_xlmr_band(raw_p, sent_wc, calibration),
                below_min_words=sent_wc < calibration.xlmr_reliable_min_words,
            )

        memory.post_job_cleanup("xlmr")

    if on_progress:
        on_progress("Calibrating scores and checking model agreement...", 92)

    serialized_segments: list[dict[str, Any]] = []
    for seg in segments:
        if seg.excluded:
            serialized_segments.append(_serialize_non_scored_segment(seg, "excluded"))
            continue
        if seg.word_count < calibration.min_segment_words:
            serialized_segments.append(_serialize_non_scored_segment(seg, "insufficient_text"))
            continue

        votes: list[DetectorVote] = []
        if seg.index in berturk_seg_votes:
            votes.append(berturk_seg_votes[seg.index])
        if seg.index in xlmr_seg_votes:
            votes.append(xlmr_seg_votes[seg.index])

        fused = fuse_segment_votes(votes, seg.word_count, calibration)

        sentence_results: list[dict[str, Any]] = []
        if include_sentences:
            for sent in seg.sentences:
                key = (seg.index, sent.index)
                s_votes: list[DetectorVote] = []
                if key in berturk_sent_votes:
                    s_votes.append(berturk_sent_votes[key])
                if key in xlmr_sent_votes:
                    s_votes.append(xlmr_sent_votes[key])
                if sent.word_count < 12 or not s_votes:
                    s_fused = {
                        "label": "insufficient_text",
                        "confidence_band": "none",
                        "signal_strength": 0.0,
                        "disagreement": False,
                        "disagreement_delta": None,
                        "short_segment_warning": True,
                    }
                else:
                    s_fused = fuse_segment_votes(s_votes, sent.word_count, calibration)
                sentence_results.append(
                    {
                        "index": sent.index,
                        "text": sent.text,
                        "start_char": sent.start_char,
                        "end_char": sent.end_char,
                        "word_count": sent.word_count,
                        "label": s_fused["label"],
                        "confidence_band": s_fused["confidence_band"],
                        "signal_strength": s_fused["signal_strength"],
                        "disagreement": s_fused["disagreement"],
                        "disagreement_delta": s_fused["disagreement_delta"],
                        "lower_reliability": True,
                        "detector_votes": [_serialize_vote(v) for v in s_votes],
                    }
                )

        serialized_segments.append(
            {
                "index": seg.index,
                "text": seg.text,
                "start_char": seg.start_char,
                "end_char": seg.end_char,
                "word_count": seg.word_count,
                "language": seg.language,
                "excluded": False,
                "exclusion_reason": None,
                "window_count": len(seg.windows) if seg.windows else 1,
                "label": fused["label"],
                "confidence_band": fused["confidence_band"],
                "signal_strength": fused["signal_strength"],
                "disagreement": fused["disagreement"],
                "disagreement_delta": fused["disagreement_delta"],
                "short_segment_warning": fused["short_segment_warning"],
                "detector_votes": [_serialize_vote(v) for v in votes],
                "sentences": sentence_results,
            }
        )

    measurement_b = compute_measurement_b(serialized_segments)
    measurement_a = compute_measurement_a(serialized_segments, measurement_b, calibration)
    duration_ms = int((time.perf_counter() - t_total) * 1000)

    if on_progress:
        on_progress("AI signal analysis complete.", 100)

    return {
        "engine": "ant-ai-detector-v1",
        "detected_language": dominant_lang,
        "models_used": models_used,
        "model_versions": model_versions,
        "norm_v2_mode": "canonical_turkish_unicode_compat",
        "norm_v2_upstream_verified": False,
        "calibration_status": calibration.status,
        "duration_ms": duration_ms,
        "ram_rss_mb": memory.current_rss_mb(),
        "cache_stats": {"hits": cache_hits, "misses": cache_misses},
        "document_classification": measurement_a,
        "segment_distribution": measurement_b,
        "segments": serialized_segments,
        "warnings": _build_warnings(
            measurement_a, measurement_b, dominant_lang, include_sentences, models_used
        ),
    }


def _serialize_vote(vote: DetectorVote) -> dict[str, Any]:
    return {
        "model_key": vote.model_key,
        "raw_logits": vote.raw_logits,
        "raw_ai_prob": vote.raw_ai_prob,
        "scaled_ai_prob": vote.scaled_ai_prob,
        "band": vote.band,
        "below_min_words": vote.below_min_words,
    }


def _serialize_non_scored_segment(seg: TextSegment, status_label: str) -> dict[str, Any]:
    return {
        "index": seg.index,
        "text": seg.text,
        "start_char": seg.start_char,
        "end_char": seg.end_char,
        "word_count": seg.word_count,
        "language": seg.language,
        "excluded": seg.excluded,
        "exclusion_reason": seg.exclusion_reason,
        "window_count": 0,
        "label": status_label,
        "confidence_band": "none",
        "signal_strength": 0.0,
        "disagreement": False,
        "disagreement_delta": None,
        "short_segment_warning": not seg.excluded,
        "detector_votes": [],
        "sentences": [],
    }
