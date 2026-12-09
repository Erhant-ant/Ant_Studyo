"""Calibration, Turkish norm_v2 compatibility, disagreement detection, and A/B aggregation.

Scientific integrity guarantees (Phase 5):
1. Raw uncalibrated softmax scores are NEVER presented as true authorship probabilities.
2. Measurement A (document classification & confidence) and Measurement B (segment
   distribution across the manuscript) are kept strictly separate.
3. Binary classifiers (BERTurk, XLM-R) NEVER invent a fake 3-class `mixed` probability:
   `mixed_signal` is always `None`. Document label `mixed` is assigned ONLY via explicit
   multi-segment structural composition when substantial human-aligned AND AI-aligned
   prose blocks coexist.
4. Conflicting detectors (`|p_berturk - p_xlmr| >= 0.35` or opposing bands) are NEVER
   averaged into a confident verdict; they resolve transparently to `uncertain` with
   `disagreement=True` and full per-detector scores exposed.
"""

from __future__ import annotations

import math
import re
import unicodedata
from dataclasses import dataclass
from typing import Any, Literal

DetectionLabel = Literal["human", "ai", "mixed", "uncertain", "insufficient_text"]
ConfidenceBand = Literal["high", "moderate", "low", "none"]
CalibrationStatus = Literal["uncalibrated_heuristic_temperature", "calibrated_holdout"]

# Zero-width & invisible control characters commonly introduced by PDF/Web copy-paste
_ZERO_WIDTH_RE = re.compile(r"[\u200b\u200c\u200d\u200e\u200f\ufeff\u00ad]")
_WHITESPACE_RE = re.compile(r"[ \t\r\f\v]+")
_MULTI_NEWLINE_RE = re.compile(r"\n{3,}")

_PUNCT_TRANS = str.maketrans(
    {
        "\u201c": '"',
        "\u201d": '"',
        "\u201e": '"',
        "\u00ab": '"',
        "\u00bb": '"',
        "\u2018": "'",
        "\u2019": "'",
        "\u201a": "'",
        "\u2013": "-",
        "\u2014": "-",
        "\u2212": "-",
        "\u00a0": " ",
    }
)


@dataclass(frozen=True)
class CalibrationProfile:
    """Temperature scaling and decision-band parameters.

    Default Phase 5 parameters use conservative heuristic temperatures (Guo et al., 2017)
    to reduce BERT/XLM-R softmax overconfidence and academic false positives, while keeping
    `status="uncalibrated_heuristic_temperature"` until Phase 11 fits holdout parameters.
    """

    status: CalibrationStatus = "uncalibrated_heuristic_temperature"
    berturk_temperature: float = 1.60
    xlmr_temperature: float = 1.35
    # Published XLM-R thresholds from local snapshot `esikler.json`
    xlmr_human_max: float = 0.48
    xlmr_ai_min: float = 0.95
    # Conservative 3-band thresholds for temperature-scaled BERTurk v2
    berturk_human_max: float = 0.35
    berturk_ai_min: float = 0.75
    # Disagreement delta threshold (if exceeded -> Uncertain, NEVER averaged!)
    disagreement_delta_threshold: float = 0.35
    # Minimum prose word gates
    min_document_words: int = 60
    full_confidence_document_words: int = 150
    min_segment_words: int = 15
    xlmr_reliable_min_words: int = 60


DEFAULT_CALIBRATION = CalibrationProfile()


def norm_v2_turkish_compat(text: str) -> str:
    """Deterministic Turkish canonical preprocessing (`norm_v2` compatibility approximation).

    Because upstream `tr_v2_norm_1` raw Python code is not published in the local HF
    snapshot (`KI-04`), this applies standard lossless Turkish-cased Unicode normalization:
    - Unicode NFC normalization (preserves Turkish `İ/I/ı/i/ğ/ü/ş/ö/ç` cleanly for
      `dbmdz/bert-base-turkish-cased`),
    - removes BOM / zero-width / soft-hyphen artifacts,
    - normalizes smart quotes, typographic dashes, non-breaking spaces, and ellipsis,
    - collapses excessive whitespace cleanly.
    """
    if not text:
        return ""
    out = unicodedata.normalize("NFC", text)
    out = _ZERO_WIDTH_RE.sub("", out)
    out = out.replace("\u2026", "...")
    out = out.translate(_PUNCT_TRANS)
    out = out.replace("\r\n", "\n").replace("\r", "\n")
    out = _WHITESPACE_RE.sub(" ", out)
    out = _MULTI_NEWLINE_RE.sub("\n\n", out)
    return out.strip()


def softmax_ai_prob(logits: list[float], temperature: float = 1.0) -> float:
    """Computes binary class-1 (AI) probability from 2-class `[human, ai]` logits."""
    if len(logits) != 2:
        raise ValueError(f"Expected 2 binary logits, received {len(logits)}")
    t = max(0.05, float(temperature))
    scaled_0 = logits[0] / t
    scaled_1 = logits[1] / t
    m = max(scaled_0, scaled_1)
    e0 = math.exp(scaled_0 - m)
    e1 = math.exp(scaled_1 - m)
    return e1 / (e0 + e1)


def aggregate_window_logits(
    window_logits: list[list[float]],
    window_weights: list[int],
) -> list[float]:
    """Length-weighted logit averaging across token-safe sliding windows of one segment."""
    if not window_logits:
        return [0.0, 0.0]
    if len(window_logits) == 1:
        return [float(window_logits[0][0]), float(window_logits[0][1])]
    total_w = float(sum(max(1, w) for w in window_weights))
    l0 = sum(lg[0] * max(1, w) for lg, w in zip(window_logits, window_weights, strict=True))
    l1 = sum(lg[1] * max(1, w) for lg, w in zip(window_logits, window_weights, strict=True))
    return [l0 / total_w, l1 / total_w]


def classify_berturk_band(
    scaled_ai_prob: float,
    profile: CalibrationProfile = DEFAULT_CALIBRATION,
) -> Literal["human", "ai", "uncertain"]:
    if scaled_ai_prob < profile.berturk_human_max:
        return "human"
    if scaled_ai_prob > profile.berturk_ai_min:
        return "ai"
    return "uncertain"


def classify_xlmr_band(
    raw_ai_prob: float,
    word_count: int,
    profile: CalibrationProfile = DEFAULT_CALIBRATION,
) -> Literal["human", "ai", "uncertain"]:
    """Applies published `esikler.json` 3-band thresholds (`<0.48` human, `>0.95` AI).

    Per model README, XLM-R is unreliable below 60 words; short segments are downgraded
    to `uncertain` unless strongly in the human band (< 0.25) to avoid false AI accusations.
    """
    if word_count < profile.xlmr_reliable_min_words:
        if raw_ai_prob < 0.25:
            return "human"
        return "uncertain"
    if raw_ai_prob < profile.xlmr_human_max:
        return "human"
    if raw_ai_prob > profile.xlmr_ai_min:
        return "ai"
    return "uncertain"


@dataclass
class DetectorVote:
    model_key: Literal["berturk", "xlmr"]
    raw_logits: list[float]
    raw_ai_prob: float
    scaled_ai_prob: float
    band: Literal["human", "ai", "uncertain"]
    below_min_words: bool = False


def fuse_segment_votes(
    votes: list[DetectorVote],
    word_count: int,
    profile: CalibrationProfile = DEFAULT_CALIBRATION,
) -> dict[str, Any]:
    """Combines per-detector votes WITHOUT blindly averaging conflicting binary classifiers."""
    if word_count < profile.min_segment_words or not votes:
        return {
            "label": "insufficient_text",
            "confidence_band": "none",
            "signal_strength": 0.0,
            "disagreement": False,
            "disagreement_delta": None,
            "short_segment_warning": True,
        }

    short_warning = word_count < profile.xlmr_reliable_min_words

    if len(votes) == 1:
        v = votes[0]
        strength = abs(v.scaled_ai_prob - 0.5) * 2.0
        conf: ConfidenceBand = (
            "none"
            if v.band == "uncertain"
            else ("moderate" if not short_warning and strength >= 0.55 else "low")
        )
        return {
            "label": v.band,
            "confidence_band": conf,
            "signal_strength": round(strength, 4),
            "disagreement": False,
            "disagreement_delta": None,
            "short_segment_warning": short_warning,
        }

    # Dual-detector (Turkish: BERTurk v2 + XLM-R)
    by_key = {v.model_key: v for v in votes}
    b_vote = by_key["berturk"]
    x_vote = by_key["xlmr"]
    delta = round(abs(b_vote.scaled_ai_prob - x_vote.scaled_ai_prob), 4)

    opposing_bands = (b_vote.band == "human" and x_vote.band == "ai") or (
        b_vote.band == "ai" and x_vote.band == "human"
    )
    if opposing_bands or delta >= profile.disagreement_delta_threshold:
        return {
            "label": "uncertain",
            "confidence_band": "none",
            "signal_strength": 0.0,
            "disagreement": True,
            "disagreement_delta": delta,
            "short_segment_warning": short_warning,
        }

    # Both models agree on the same directional band
    if b_vote.band == x_vote.band and b_vote.band in ("human", "ai"):
        # Conservative strength = minimum directional certainty across the two detectors
        b_str = abs(b_vote.scaled_ai_prob - 0.5) * 2.0
        x_str = abs(x_vote.scaled_ai_prob - 0.5) * 2.0
        strength = min(b_str, x_str)
        if short_warning:
            conf = "low"
        elif strength >= 0.65:
            conf = "high"
        else:
            conf = "moderate"
        return {
            "label": b_vote.band,
            "confidence_band": conf,
            "signal_strength": round(strength, 4),
            "disagreement": False,
            "disagreement_delta": delta,
            "short_segment_warning": short_warning,
        }

    # One is `uncertain` while the other leans `human` or `ai`:
    # Stay conservative (`uncertain`) to protect academic writers from false positives.
    return {
        "label": "uncertain",
        "confidence_band": "low",
        "signal_strength": round(
            min(abs(b_vote.scaled_ai_prob - 0.5), abs(x_vote.scaled_ai_prob - 0.5)) * 2.0,
            4,
        ),
        "disagreement": False,
        "disagreement_delta": delta,
        "short_segment_warning": short_warning,
    }


def compute_measurement_b(segments: list[dict[str, Any]]) -> dict[str, Any]:
    """Measurement B: word-weighted and count-based breakdown across text segments."""
    total_segments = len(segments)
    excluded_segments = sum(1 for s in segments if s["excluded"])
    insufficient_segments = sum(
        1 for s in segments if not s["excluded"] and s["label"] == "insufficient_text"
    )
    analyzed_segments = sum(
        1 for s in segments if not s["excluded"] and s["label"] != "insufficient_text"
    )

    qualified_words = sum(s["word_count"] for s in segments if not s["excluded"])
    excluded_words = sum(s["word_count"] for s in segments if s["excluded"])
    total_words = qualified_words + excluded_words

    human_words = sum(
        s["word_count"] for s in segments if not s["excluded"] and s["label"] == "human"
    )
    ai_words = sum(s["word_count"] for s in segments if not s["excluded"] and s["label"] == "ai")
    uncertain_words = sum(
        s["word_count"]
        for s in segments
        if not s["excluded"] and s["label"] in ("uncertain", "mixed")
    )
    unscored_words = excluded_words + sum(
        s["word_count"]
        for s in segments
        if not s["excluded"] and s["label"] == "insufficient_text"
    )

    def pct(part: int, whole: int) -> float:
        if whole <= 0:
            return 0.0
        return round((part / whole) * 100.0, 1)

    return {
        "total_segments": total_segments,
        "analyzed_segments": analyzed_segments,
        "excluded_segments": excluded_segments,
        "insufficient_segments": insufficient_segments,
        "qualified_words": qualified_words,
        "excluded_words": excluded_words,
        "human_aligned_words": human_words,
        "ai_aligned_words": ai_words,
        "mixed_or_uncertain_words": uncertain_words,
        "unscored_or_excluded_words": unscored_words,
        "human_aligned_pct": pct(human_words, total_words),
        "ai_aligned_pct": pct(ai_words, total_words),
        "mixed_or_uncertain_pct": pct(uncertain_words, total_words),
        "unscored_or_excluded_pct": pct(unscored_words, total_words),
    }


def compute_measurement_a(
    segments: list[dict[str, Any]],
    measurement_b: dict[str, Any],
    profile: CalibrationProfile = DEFAULT_CALIBRATION,
) -> dict[str, Any]:
    """Measurement A: document-level classification strictly separated from Measurement B."""
    qualified_words = int(measurement_b["qualified_words"])
    if qualified_words < profile.min_document_words:
        return {
            "label": "insufficient_text",
            "confidence_band": "none",
            "calibration_status": profile.status,
            "low_context_warning": True,
            "disagreement_detected": False,
            "mixed_derivation": None,
            "signal_scores": {
                "human_signal": None,
                "ai_signal": None,
                "mixed_signal": None,
            },
            "detector_summaries": [],
        }

    scored_segments = [
        s for s in segments if not s["excluded"] and s["label"] != "insufficient_text"
    ]
    low_context = qualified_words < profile.full_confidence_document_words

    # Build independent per-detector summaries (never hidden behind an average!)
    detector_buckets: dict[str, list[tuple[int, dict[str, Any]]]] = {}
    for seg in scored_segments:
        w = max(1, int(seg["word_count"]))
        for vote in seg.get("detector_votes", []):
            detector_buckets.setdefault(vote["model_key"], []).append((w, vote))

    detector_summaries: list[dict[str, Any]] = []
    for model_key, items in sorted(detector_buckets.items()):
        w_sum = float(sum(w for w, _ in items))
        mean_raw = sum(w * v["raw_ai_prob"] for w, v in items) / w_sum
        mean_scaled = sum(w * v["scaled_ai_prob"] for w, v in items) / w_sum
        counts = {"human": 0, "ai": 0, "uncertain": 0}
        for _, v in items:
            counts[v["band"]] = counts.get(v["band"], 0) + 1
        detector_summaries.append(
            {
                "model_key": model_key,
                "segments_evaluated": len(items),
                "mean_raw_ai_prob": round(mean_raw, 4),
                "mean_scaled_ai_prob": round(mean_scaled, 4),
                "verdict_counts": counts,
            }
        )

    any_disagreement = any(bool(s.get("disagreement")) for s in scored_segments)
    disagreement_words = sum(
        s["word_count"] for s in scored_segments if bool(s.get("disagreement"))
    )

    # Check document-level disagreement across dual detectors
    doc_level_disagreement = False
    if len(detector_summaries) == 2:
        d_delta = abs(
            detector_summaries[0]["mean_scaled_ai_prob"]
            - detector_summaries[1]["mean_scaled_ai_prob"]
        )
        if d_delta >= profile.disagreement_delta_threshold:
            doc_level_disagreement = True

    analyzed_words = max(
        1,
        int(measurement_b["human_aligned_words"])
        + int(measurement_b["ai_aligned_words"])
        + int(measurement_b["mixed_or_uncertain_words"]),
    )
    human_share = measurement_b["human_aligned_words"] / analyzed_words
    ai_share = measurement_b["ai_aligned_words"] / analyzed_words
    uncertain_share = measurement_b["mixed_or_uncertain_words"] / analyzed_words

    # Conservative directional signals (NOT calibrated 3-class probabilities; mixed_signal is None!)
    if detector_summaries:
        max_ai_scaled = max(d["mean_scaled_ai_prob"] for d in detector_summaries)
        min_ai_scaled = min(d["mean_scaled_ai_prob"] for d in detector_summaries)
        if doc_level_disagreement:
            ai_signal = None
            human_signal = None
        else:
            avg_scaled = sum(d["mean_scaled_ai_prob"] for d in detector_summaries) / len(
                detector_summaries
            )
            ai_signal = round(avg_scaled, 4)
            human_signal = round(1.0 - avg_scaled, 4)
            _ = (max_ai_scaled, min_ai_scaled)
    else:
        ai_signal = None
        human_signal = None

    mixed_derivation: str | None = None
    label: DetectionLabel
    confidence: ConfidenceBand

    if not scored_segments:
        label = "insufficient_text"
        confidence = "none"
    elif doc_level_disagreement or (disagreement_words / analyzed_words) >= 0.40:
        label = "uncertain"
        confidence = "none"
    elif human_share >= 0.25 and ai_share >= 0.25:
        # Honest structural Mixed verdict derived ONLY from segment composition
        label = "mixed"
        mixed_derivation = "segment_composition_only"
        confidence = "low" if low_context else "moderate"
    elif ai_share >= 0.65 and human_share < 0.20:
        label = "ai"
        confidence = "low" if low_context else ("high" if ai_share >= 0.85 else "moderate")
    elif human_share >= 0.65 and ai_share < 0.20:
        label = "human"
        confidence = "low" if low_context else ("high" if human_share >= 0.85 else "moderate")
    elif uncertain_share >= 0.40:
        label = "uncertain"
        confidence = "none"
    else:
        label = "uncertain"
        confidence = "low"

    return {
        "label": label,
        "confidence_band": confidence,
        "calibration_status": profile.status,
        "low_context_warning": low_context,
        "disagreement_detected": bool(any_disagreement or doc_level_disagreement),
        "mixed_derivation": mixed_derivation,
        "signal_scores": {
            "human_signal": human_signal,
            "ai_signal": ai_signal,
            # Binary classifiers NEVER fabricate a 3-class mixed probability
            "mixed_signal": None,
        },
        "detector_summaries": detector_summaries,
    }
