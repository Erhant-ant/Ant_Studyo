import { describe, expect, it } from "vitest";
import { computeIntensityTier, matchesSignalFilter } from "../../src/editor/aiSignalDecorations";
import {
  buildAiDetectionMarkdownReport,
  parseAnalysisRunResult,
} from "../../src/features/ai-detector/reportExport";
import { getCatalog } from "../../src/i18n";
import type { AiDetectionResult, AnalysisRunRecord } from "../../src/lib/ipc/schemas";

const SAMPLE_RESULT: AiDetectionResult = {
  engine: "ant-ai-detector-v1",
  detected_language: "tr",
  models_used: ["berturk", "xlmr"],
  model_versions: { berturk: "berturk-v2@bc9df3", xlmr: "xlmr@2df7f6" },
  norm_v2_mode: "canonical_turkish_unicode_compat",
  norm_v2_upstream_verified: false,
  calibration_status: "uncalibrated_heuristic_temperature",
  duration_ms: 4200,
  ram_rss_mb: 1120.5,
  document_classification: {
    label: "uncertain",
    confidence_band: "none",
    calibration_status: "uncalibrated_heuristic_temperature",
    low_context_warning: false,
    disagreement_detected: true,
    mixed_derivation: null,
    signal_scores: { human_signal: null, ai_signal: null, mixed_signal: null },
    detector_summaries: [
      {
        model_key: "berturk",
        segments_evaluated: 2,
        mean_raw_ai_prob: 0.012,
        mean_scaled_ai_prob: 0.045,
        verdict_counts: { human: 2, ai: 0, uncertain: 0 },
      },
      {
        model_key: "xlmr",
        segments_evaluated: 2,
        mean_raw_ai_prob: 0.991,
        mean_scaled_ai_prob: 0.972,
        verdict_counts: { human: 0, ai: 2, uncertain: 0 },
      },
    ],
  },
  segment_distribution: {
    total_segments: 3,
    analyzed_segments: 2,
    excluded_segments: 1,
    insufficient_segments: 0,
    qualified_words: 160,
    excluded_words: 20,
    human_aligned_words: 0,
    ai_aligned_words: 0,
    mixed_or_uncertain_words: 160,
    unscored_or_excluded_words: 20,
    human_aligned_pct: 0,
    ai_aligned_pct: 0,
    mixed_or_uncertain_pct: 88.9,
    unscored_or_excluded_pct: 11.1,
  },
  segments: [
    {
      index: 0,
      text: "İstanbul Üniversitesi nicel araştırma örneği.",
      start_char: 0,
      end_char: 45,
      word_count: 80,
      language: "tr",
      excluded: false,
      exclusion_reason: null,
      window_count: 1,
      label: "uncertain",
      confidence_band: "none",
      signal_strength: 0,
      disagreement: true,
      disagreement_delta: 0.927,
      short_segment_warning: false,
      detector_votes: [
        {
          model_key: "berturk",
          raw_logits: [2.4, -2.0],
          raw_ai_prob: 0.012,
          scaled_ai_prob: 0.045,
          band: "human",
          below_min_words: false,
        },
        {
          model_key: "xlmr",
          raw_logits: [-2.4, 2.3],
          raw_ai_prob: 0.991,
          scaled_ai_prob: 0.972,
          band: "ai",
          below_min_words: false,
        },
      ],
      sentences: [],
    },
  ],
  warnings: ["not_authorship_proof", "uncalibrated_pre_phase11", "model_disagreement"],
};

describe("Phase 6 AI signal decorations and local report export", () => {
  it("computes 4-level intensity tiers and applies category filters cleanly", () => {
    expect(computeIntensityTier(0.1)).toBe(1);
    expect(computeIntensityTier(0.4)).toBe(2);
    expect(computeIntensityTier(0.65)).toBe(3);
    expect(computeIntensityTier(0.9)).toBe(4);

    expect(matchesSignalFilter("excluded", false, "all")).toBe(false);
    expect(matchesSignalFilter("insufficient_text", false, "all")).toBe(false);
    expect(matchesSignalFilter("human", false, "human")).toBe(true);
    expect(matchesSignalFilter("human", false, "ai")).toBe(false);
    expect(matchesSignalFilter("uncertain", true, "disagreement")).toBe(true);
    expect(matchesSignalFilter("uncertain", false, "disagreement")).toBe(false);
  });

  it("builds transparent Markdown report separating Measurement A and B with scientific disclaimers", () => {
    const md = buildAiDetectionMarkdownReport("Tez Yöntem", SAMPLE_RESULT, getCatalog("tr-TR"));
    expect(md).toContain("Ölçüm A — Belge Sınıflandırması");
    expect(md).toContain("Ölçüm B — Metin Bölümü Dağılımı");
    expect(md).toContain("`null`");
    expect(md).toContain("`berturk`");
    expect(md).toContain("`xlmr`");
    expect(md).toContain("not_authorship_proof");
  });

  it("validates persisted AnalysisRunRecord JSON safely via Zod", () => {
    const validRun: AnalysisRunRecord = {
      id: "run-1",
      documentId: "doc-1",
      engine: "ant-ai-detector-v1",
      modelVersionsJson: "{}",
      calibrationState: "uncalibrated_heuristic_temperature",
      resultJson: JSON.stringify(SAMPLE_RESULT),
      durationMs: 4200,
      createdAt: "2026-12-09T19:00:00Z",
    };
    const parsed = parseAnalysisRunResult(validRun);
    expect(parsed?.document_classification.label).toBe("uncertain");
    expect(parsed?.document_classification.signal_scores.mixed_signal).toBeNull();

    const corruptedRun: AnalysisRunRecord = { ...validRun, resultJson: "{broken" };
    expect(parseAnalysisRunResult(corruptedRun)).toBeNull();
  });
});
