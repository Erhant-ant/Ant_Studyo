import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  GitCompare,
  GitMerge,
  HelpCircle,
  Info,
  ScanSearch,
  ShieldAlert,
  Square,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Badge, Button, EmptyState, ErrorAlert } from "../../design-system";
import type {
  ActiveSignalFocus,
  AiHighlightFilter,
  AiHighlightGranularity,
} from "../../editor/aiSignalDecorations";
import { matchesSignalFilter } from "../../editor/aiSignalDecorations";
import type { TranslationCatalog } from "../../i18n/types";
import type {
  AiDetectionResult,
  AiJobEvent,
  AnalysisRunRecord,
  DetectionLabel,
} from "../../lib/ipc/schemas";
import { exportAiDetectionReport, parseAnalysisRunResult } from "./reportExport";

export interface AiDetectorPanelProps {
  isDesktopRuntime: boolean;
  documentTitle: string;
  wordCount: number;
  result: AiDetectionResult | null;
  stale: boolean;
  running: boolean;
  jobEvent: AiJobEvent | null;
  error: string | null;
  highlightsEnabled: boolean;
  granularity: AiHighlightGranularity;
  filter: AiHighlightFilter;
  activeFocus: ActiveSignalFocus | null;
  analysisRuns: AnalysisRunRecord[];
  onRunDetection: () => void;
  onCancelDetection: () => void;
  onToggleHighlights: () => void;
  onGranularityChange: (granularity: AiHighlightGranularity) => void;
  onFilterChange: (filter: AiHighlightFilter) => void;
  onFocusSignal: (focus: ActiveSignalFocus) => void;
  onExportSuccess: (filename: string) => void;
  t: TranslationCatalog;
}

function getBadgeVariant(label: DetectionLabel) {
  if (label === "human") return "human" as const;
  if (label === "ai") return "ai" as const;
  if (label === "mixed") return "mixed" as const;
  if (label === "uncertain") return "uncertain" as const;
  return "neutral" as const;
}

function getLabelIcon(label: DetectionLabel) {
  if (label === "human") return <CheckCircle2 size={12} aria-hidden="true" />;
  if (label === "ai") return <AlertTriangle size={12} aria-hidden="true" />;
  if (label === "mixed") return <GitMerge size={12} aria-hidden="true" />;
  if (label === "uncertain") return <HelpCircle size={12} aria-hidden="true" />;
  return <Info size={12} aria-hidden="true" />;
}

function formatRunDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatSignedDelta(delta: number): string {
  const rounded = Number(delta.toFixed(1));
  if (rounded > 0) return `+${rounded.toFixed(1)}%`;
  return `${rounded.toFixed(1)}%`;
}

export function AiDetectorPanel({
  isDesktopRuntime,
  documentTitle,
  wordCount,
  result,
  stale,
  running,
  jobEvent,
  error,
  highlightsEnabled,
  granularity,
  filter,
  activeFocus,
  analysisRuns,
  onRunDetection,
  onCancelDetection,
  onToggleHighlights,
  onGranularityChange,
  onFilterChange,
  onFocusSignal,
  onExportSuccess,
  t,
}: AiDetectorPanelProps) {
  const [compareRunId, setCompareRunId] = useState<string>("");

  const comparableRuns = useMemo(() => {
    return analysisRuns
      .map((run) => ({ run, parsed: parseAnalysisRunResult(run) }))
      .filter((entry): entry is { run: AnalysisRunRecord; parsed: AiDetectionResult } =>
        Boolean(entry.parsed),
      );
  }, [analysisRuns]);

  const comparedResult = useMemo(() => {
    if (!compareRunId) return null;
    return comparableRuns.find((entry) => entry.run.id === compareRunId)?.parsed ?? null;
  }, [comparableRuns, compareRunId]);

  const filterCounts = useMemo(() => {
    if (!result) return { all: 0, ai: 0, human: 0, uncertain: 0, disagreement: 0 };
    if (granularity === "sentence") {
      const sents = result.segments.flatMap((seg) => seg.sentences);
      const scored = sents.filter((s) => s.label !== "excluded" && s.label !== "insufficient_text");
      return {
        all: scored.length,
        ai: scored.filter((s) => s.label === "ai").length,
        human: scored.filter((s) => s.label === "human").length,
        uncertain: scored.filter((s) => s.label === "uncertain" || s.label === "mixed").length,
        disagreement: scored.filter((s) => s.disagreement).length,
      };
    }
    const segs = result.segments;
    return {
      all: segs.length,
      ai: segs.filter((s) => !s.excluded && s.label === "ai").length,
      human: segs.filter((s) => !s.excluded && s.label === "human").length,
      uncertain: segs.filter((s) => !s.excluded && (s.label === "uncertain" || s.label === "mixed"))
        .length,
      disagreement: segs.filter((s) => !s.excluded && s.disagreement).length,
    };
  }, [granularity, result]);

  const visibleSegments = useMemo(() => {
    if (!result) return [];
    if (filter === "all") return result.segments;
    return result.segments.filter(
      (seg) => !seg.excluded && matchesSignalFilter(seg.label, seg.disagreement, filter),
    );
  }, [filter, result]);

  const visibleSentences = useMemo(() => {
    if (!result) return [];
    return result.segments.flatMap((seg) =>
      seg.sentences
        .filter((sent) => matchesSignalFilter(sent.label, sent.disagreement, filter))
        .map((sent) => ({ segmentIndex: seg.index, sent })),
    );
  }, [filter, result]);

  const handleExport = (format: "md" | "json") => {
    if (!result) return;
    const filename = exportAiDetectionReport(format, documentTitle, result, t);
    onExportSuccess(filename);
  };

  const docA = result?.document_classification ?? null;
  const distB = result?.segment_distribution ?? null;

  return (
    <div className="space-y-3 text-xs">
      {/* Header + Action */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <ScanSearch
            size={15}
            aria-hidden="true"
            className="shrink-0"
            style={{ color: "var(--brand-primary)" }}
          />
          <h2 className="m-0 truncate text-xs font-semibold uppercase tracking-wide">
            {t.aiDetector.heading}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {stale && result && (
            <Badge variant="mixed" className="whitespace-nowrap">
              {t.aiDetector.staleBadge}
            </Badge>
          )}
          {running ? (
            <Button size="sm" variant="danger" onClick={onCancelDetection}>
              <Square size={11} aria-hidden="true" />
              {t.aiEngine.cancelJob}
            </Button>
          ) : (
            <Button
              size="sm"
              variant="primary"
              disabled={!isDesktopRuntime || wordCount === 0}
              onClick={onRunDetection}
            >
              <ScanSearch size={12} aria-hidden="true" />
              {result ? t.aiDetector.reanalyzeButton : t.aiDetector.analyzeButton}
            </Button>
          )}
        </div>
      </div>

      {/* Live Progress Bar */}
      {running && (
        <div
          className="space-y-1.5 rounded-md border p-2.5"
          style={{
            borderColor: "var(--border-strong)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="truncate font-medium">
              {jobEvent?.message ?? t.diagnostics.loading}
            </span>
            <span className="tabular-nums font-semibold">{jobEvent?.percent ?? 10}%</span>
          </div>
          <div
            className="h-1.5 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: "var(--bg-subtle)" }}
          >
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.max(8, jobEvent?.percent ?? 10)}%`,
                backgroundColor: "var(--brand-primary)",
              }}
            />
          </div>
        </div>
      )}

      {error && <ErrorAlert title={t.diagnostics.errorTitle} message={error} />}

      {/* Empty / Desktop-Only States */}
      {!result && !running && (
        <EmptyState
          icon={<ScanSearch size={18} />}
          title={isDesktopRuntime ? t.aiDetector.emptyTitle : t.aiDetector.desktopOnlyTitle}
          description={isDesktopRuntime ? t.aiDetector.emptyDesc : t.aiDetector.desktopOnlyDesc}
        />
      )}

      {/* Full GPTZero-style Scientific Result */}
      {result && docA && distB && (
        <>
          {/* Highlight Toggle, Granularity, and Category Filters */}
          <div
            className="space-y-2 rounded-md border p-2.5"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <Button
                size="sm"
                variant={highlightsEnabled ? "primary" : "secondary"}
                aria-pressed={highlightsEnabled}
                onClick={onToggleHighlights}
              >
                {highlightsEnabled ? (
                  <Eye size={12} aria-hidden="true" />
                ) : (
                  <EyeOff size={12} aria-hidden="true" />
                )}
                {highlightsEnabled ? t.aiDetector.highlightsOn : t.aiDetector.highlightsOff}
              </Button>

              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant={granularity === "paragraph" ? "primary" : "secondary"}
                  aria-pressed={granularity === "paragraph"}
                  onClick={() => onGranularityChange("paragraph")}
                >
                  {t.aiDetector.granularityParagraph}
                </Button>
                <Button
                  size="sm"
                  variant={granularity === "sentence" ? "primary" : "secondary"}
                  aria-pressed={granularity === "sentence"}
                  onClick={() => onGranularityChange("sentence")}
                >
                  {t.aiDetector.granularitySentence}
                </Button>
              </div>
            </div>

            {granularity === "sentence" && (
              <p
                className="m-0 rounded border px-2 py-1.5 text-[11px] leading-snug"
                style={{
                  borderColor: "var(--signal-uncertain-border)",
                  backgroundColor: "var(--signal-uncertain-bg)",
                  color: "var(--signal-uncertain-text)",
                }}
              >
                {t.aiDetector.sentenceReliabilityNote}
              </p>
            )}

            <fieldset className="m-0 flex flex-wrap gap-1 border-0 p-0">
              <legend className="visually-hidden">{t.aiDetector.heading}</legend>
              {(["all", "ai", "human", "uncertain", "disagreement"] as const).map((key) => {
                const active = filter === key;
                return (
                  <Button
                    key={key}
                    size="sm"
                    variant={active ? "primary" : "secondary"}
                    aria-pressed={active}
                    onClick={() => onFilterChange(key)}
                    className="h-7 px-2 text-[11px]"
                  >
                    <span>{t.aiDetector.filters[key]}</span>
                    <span className="tabular-nums opacity-80">({filterCounts[key]})</span>
                  </Button>
                );
              })}
            </fieldset>
          </div>

          {/* MEASUREMENT A: Document-Level Classification (Strictly Separated from B) */}
          <section
            aria-labelledby="measurement-a-heading"
            className="space-y-2.5 rounded-md border p-3"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
            }}
          >
            <div>
              <h3
                id="measurement-a-heading"
                className="m-0 text-xs font-semibold uppercase tracking-wide"
              >
                {t.aiDetector.measurementAHeading}
              </h3>
              <p className="m-0 mt-0.5 text-[11px]" style={{ color: "var(--text-secondary)" }}>
                {t.aiDetector.measurementASubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={getBadgeVariant(docA.label)} icon={getLabelIcon(docA.label)}>
                {t.aiDetector.labels[docA.label]}
              </Badge>
              <Badge variant="neutral">{t.aiDetector.confidenceBands[docA.confidence_band]}</Badge>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
              <Badge variant="neutral">
                {docA.calibration_status === "calibrated_holdout"
                  ? t.aiDetector.calibrationHoldout
                  : t.aiDetector.calibrationPrePhase11}
              </Badge>
              <span className="tabular-nums" style={{ color: "var(--text-secondary)" }}>
                {result.detected_language.toUpperCase()} • {result.duration_ms} ms
              </span>
            </div>

            {docA.label === "mixed" && docA.mixed_derivation && (
              <p
                className="m-0 rounded border p-2 text-[11px] leading-snug"
                style={{
                  borderColor: "var(--signal-mixed-border)",
                  backgroundColor: "var(--signal-mixed-bg)",
                  color: "var(--signal-mixed-text)",
                }}
              >
                {t.aiDetector.mixedCompositionNote}
              </p>
            )}

            {docA.disagreement_detected && (
              <div
                role="status"
                className="rounded border p-2 text-[11px] space-y-1"
                style={{
                  borderColor: "var(--signal-mixed-border)",
                  backgroundColor: "var(--signal-mixed-bg)",
                  color: "var(--signal-mixed-text)",
                }}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  <ShieldAlert size={13} aria-hidden="true" />
                  <span>{t.aiDetector.disagreementBannerTitle}</span>
                </div>
                <p className="m-0 leading-snug">{t.aiDetector.disagreementBannerDesc}</p>
              </div>
            )}

            {/* Independent Per-Detector Transparent Breakdown */}
            {docA.detector_summaries.length > 0 && (
              <div
                className="space-y-1.5 border-t pt-2"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
                  {t.aiDetector.detectorsHeading}
                </div>
                <div className="space-y-1.5">
                  {docA.detector_summaries.map((det) => (
                    <div
                      key={det.model_key}
                      className="rounded border p-2 text-[11px]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-subtle)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span className="font-mono">{det.model_key}</span>
                        <span
                          className="tabular-nums text-[10px]"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {det.segments_evaluated} {t.aiDetector.segmentsEvaluated}
                        </span>
                      </div>
                      <div className="mt-1 grid grid-cols-2 gap-1 tabular-nums">
                        <span>
                          {t.aiDetector.rawLabel}:{" "}
                          <strong>{(det.mean_raw_ai_prob * 100).toFixed(1)}%</strong>
                        </span>
                        <span>
                          {t.aiDetector.scaledLabel}:{" "}
                          <strong>{(det.mean_scaled_ai_prob * 100).toFixed(1)}%</strong>
                        </span>
                      </div>
                      <div
                        className="mt-1 flex flex-wrap gap-2 text-[10px] tabular-nums"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        <span>H: {det.verdict_counts.human}</span>
                        <span>U: {det.verdict_counts.uncertain}</span>
                        <span>AI: {det.verdict_counts.ai}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* MEASUREMENT B: Text Segment Distribution (Strictly Separated from A) */}
          <section
            aria-labelledby="measurement-b-heading"
            className="space-y-2.5 rounded-md border p-3"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
            }}
          >
            <div>
              <h3
                id="measurement-b-heading"
                className="m-0 text-xs font-semibold uppercase tracking-wide"
              >
                {t.aiDetector.measurementBHeading}
              </h3>
              <p className="m-0 mt-0.5 text-[11px]" style={{ color: "var(--text-secondary)" }}>
                {t.aiDetector.measurementBSubtitle}
              </p>
            </div>

            {/* Segmented Proportional Bar */}
            <div
              className="flex h-3 w-full overflow-hidden rounded-full border"
              style={{
                borderColor: "var(--border-strong)",
                backgroundColor: "var(--bg-subtle)",
              }}
              role="img"
              aria-label={`${t.aiDetector.distributionHuman} ${distB.human_aligned_pct}%, ${t.aiDetector.distributionAi} ${distB.ai_aligned_pct}%, ${t.aiDetector.distributionUncertain} ${distB.mixed_or_uncertain_pct}%, ${t.aiDetector.distributionExcluded} ${distB.unscored_or_excluded_pct}%`}
            >
              {distB.human_aligned_pct > 0 && (
                <div
                  style={{
                    width: `${distB.human_aligned_pct}%`,
                    backgroundColor: "var(--signal-human-border)",
                  }}
                />
              )}
              {distB.ai_aligned_pct > 0 && (
                <div
                  style={{
                    width: `${distB.ai_aligned_pct}%`,
                    backgroundColor: "var(--signal-ai-border)",
                  }}
                />
              )}
              {distB.mixed_or_uncertain_pct > 0 && (
                <div
                  style={{
                    width: `${distB.mixed_or_uncertain_pct}%`,
                    backgroundColor: "var(--signal-uncertain-border)",
                  }}
                />
              )}
            </div>

            <dl className="m-0 grid grid-cols-2 gap-1.5 text-[11px]">
              {(
                [
                  [
                    t.aiDetector.distributionHuman,
                    distB.human_aligned_pct,
                    distB.human_aligned_words,
                    "var(--signal-human-border)",
                  ],
                  [
                    t.aiDetector.distributionAi,
                    distB.ai_aligned_pct,
                    distB.ai_aligned_words,
                    "var(--signal-ai-border)",
                  ],
                  [
                    t.aiDetector.distributionUncertain,
                    distB.mixed_or_uncertain_pct,
                    distB.mixed_or_uncertain_words,
                    "var(--signal-uncertain-border)",
                  ],
                  [
                    t.aiDetector.distributionExcluded,
                    distB.unscored_or_excluded_pct,
                    distB.unscored_or_excluded_words,
                    "var(--border-strong)",
                  ],
                ] as const
              ).map(([label, pct, words, swatch]) => (
                <div
                  key={label}
                  className="rounded border p-2"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-subtle)",
                  }}
                >
                  <dt
                    className="flex items-center gap-1.5"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <span
                      aria-hidden="true"
                      className="inline-block h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: swatch }}
                    />
                    <span className="truncate">{label}</span>
                  </dt>
                  <dd className="m-0 mt-1 font-semibold tabular-nums">
                    {pct.toFixed(1)}%{" "}
                    <span className="font-normal" style={{ color: "var(--text-secondary)" }}>
                      ({words} {t.sidebar.wordsUnit})
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Interactive Segment / Sentence List */}
          <section aria-labelledby="ai-segments-heading" className="space-y-2">
            <h3
              id="ai-segments-heading"
              className="m-0 text-xs font-semibold uppercase tracking-wide"
              style={{ color: "var(--text-secondary)" }}
            >
              {granularity === "sentence"
                ? t.aiDetector.sentencesHeading
                : t.aiDetector.segmentsHeading}
            </h3>

            {granularity === "paragraph" ? (
              visibleSegments.length === 0 ? (
                <p
                  className="m-0 rounded border p-2.5 text-[11px]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {t.aiDetector.emptyFilterResult}
                </p>
              ) : (
                <ul className="m-0 list-none space-y-2 p-0">
                  {visibleSegments.map((seg) => {
                    const isFocused =
                      activeFocus?.segmentIndex === seg.index && activeFocus?.sentenceIndex == null;
                    const exclusionText =
                      seg.exclusion_reason && seg.exclusion_reason in t.aiDetector.exclusionReasons
                        ? t.aiDetector.exclusionReasons[
                            seg.exclusion_reason as keyof typeof t.aiDetector.exclusionReasons
                          ]
                        : seg.exclusion_reason;

                    return (
                      <li key={seg.index}>
                        <button
                          type="button"
                          onClick={() =>
                            onFocusSignal({ segmentIndex: seg.index, sentenceIndex: null })
                          }
                          aria-pressed={isFocused}
                          className="w-full cursor-pointer rounded-md border p-2.5 text-left text-xs space-y-1.5"
                          style={{
                            borderColor: isFocused
                              ? "var(--brand-primary)"
                              : "var(--border-subtle)",
                            backgroundColor: isFocused
                              ? "var(--bg-accent-soft)"
                              : "var(--bg-surface)",
                            color: "var(--text-primary)",
                          }}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1">
                              <Badge
                                variant={getBadgeVariant(seg.label)}
                                icon={getLabelIcon(seg.label)}
                              >
                                #{seg.index + 1} • {t.aiDetector.labels[seg.label]}
                              </Badge>
                              {seg.disagreement && (
                                <Badge variant="mixed">{t.aiDetector.filters.disagreement}</Badge>
                              )}
                            </div>
                            <span
                              className="text-[10px] tabular-nums"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              {seg.word_count} {t.sidebar.wordsUnit}
                            </span>
                          </div>

                          <p
                            className="m-0 line-clamp-2 text-[11px] leading-relaxed"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            {seg.text}
                          </p>

                          {seg.excluded && exclusionText ? (
                            <div className="text-[10px]" style={{ color: "var(--text-secondary)" }}>
                              {t.aiDetector.excludedPrefix} {exclusionText}
                            </div>
                          ) : (
                            seg.detector_votes.length > 0 && (
                              <div
                                className="flex flex-wrap gap-2 text-[10px] tabular-nums"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                {seg.detector_votes.map((v) => (
                                  <span key={v.model_key}>
                                    <strong className="font-mono">{v.model_key}</strong>:{" "}
                                    {(v.raw_ai_prob * 100).toFixed(1)}% /{" "}
                                    {(v.scaled_ai_prob * 100).toFixed(1)}%
                                  </span>
                                ))}
                              </div>
                            )
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )
            ) : visibleSentences.length === 0 ? (
              <p
                className="m-0 rounded border p-2.5 text-[11px]"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                {t.aiDetector.emptyFilterResult}
              </p>
            ) : (
              <ul className="m-0 list-none space-y-2 p-0">
                {visibleSentences.map(({ segmentIndex, sent }) => {
                  const isFocused =
                    activeFocus?.segmentIndex === segmentIndex &&
                    activeFocus?.sentenceIndex === sent.index;
                  return (
                    <li key={`${segmentIndex}-${sent.index}`}>
                      <button
                        type="button"
                        onClick={() => onFocusSignal({ segmentIndex, sentenceIndex: sent.index })}
                        aria-pressed={isFocused}
                        className="w-full cursor-pointer rounded-md border p-2.5 text-left text-xs space-y-1.5"
                        style={{
                          borderColor: isFocused ? "var(--brand-primary)" : "var(--border-subtle)",
                          backgroundColor: isFocused
                            ? "var(--bg-accent-soft)"
                            : "var(--bg-surface)",
                          color: "var(--text-primary)",
                        }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <Badge
                            variant={getBadgeVariant(sent.label)}
                            icon={getLabelIcon(sent.label)}
                          >
                            P{segmentIndex + 1}·C{sent.index + 1} •{" "}
                            {t.aiDetector.labels[sent.label]}
                          </Badge>
                          <span
                            className="text-[10px] tabular-nums"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            {sent.word_count} {t.sidebar.wordsUnit}
                          </span>
                        </div>
                        <p
                          className="m-0 line-clamp-2 text-[11px] leading-relaxed"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {sent.text}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Version Analysis Comparison (Persisted SQLite analysis_runs) */}
          {comparableRuns.length > 0 && (
            <section
              aria-labelledby="ai-compare-heading"
              className="space-y-2 rounded-md border p-2.5"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface)",
              }}
            >
              <div className="flex items-center gap-1.5">
                <GitCompare
                  size={13}
                  aria-hidden="true"
                  style={{ color: "var(--brand-primary)" }}
                />
                <h3
                  id="ai-compare-heading"
                  className="m-0 text-xs font-semibold uppercase tracking-wide"
                >
                  {t.aiDetector.compareHeading}
                </h3>
              </div>

              <label htmlFor="ai-compare-select" className="visually-hidden">
                {t.aiDetector.compareSelectLabel}
              </label>
              <select
                id="ai-compare-select"
                value={compareRunId}
                onChange={(e) => setCompareRunId(e.target.value)}
                className="min-h-8 w-full rounded border px-2 text-xs"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="">{t.aiDetector.compareNone}</option>
                {comparableRuns.map(({ run, parsed }) => (
                  <option key={run.id} value={run.id}>
                    {formatRunDate(run.createdAt)} —{" "}
                    {t.aiDetector.labels[parsed.document_classification.label]} (
                    {parsed.segment_distribution.qualified_words} {t.sidebar.wordsUnit})
                  </option>
                ))}
              </select>

              {comparedResult && (
                <div
                  className="grid grid-cols-2 gap-1.5 rounded border p-2 text-[11px] tabular-nums"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-subtle)",
                  }}
                >
                  <div>
                    <div style={{ color: "var(--text-secondary)" }}>
                      {t.aiDetector.comparePrevious}
                    </div>
                    <div className="font-semibold">
                      {t.aiDetector.labels[comparedResult.document_classification.label]}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: "var(--text-secondary)" }}>
                      {t.aiDetector.compareCurrent}
                    </div>
                    <div className="font-semibold">{t.aiDetector.labels[docA.label]}</div>
                  </div>
                  <div>
                    {t.aiDetector.distributionHuman}:{" "}
                    <strong>
                      {formatSignedDelta(
                        distB.human_aligned_pct -
                          comparedResult.segment_distribution.human_aligned_pct,
                      )}
                    </strong>
                  </div>
                  <div>
                    {t.aiDetector.distributionAi}:{" "}
                    <strong>
                      {formatSignedDelta(
                        distB.ai_aligned_pct - comparedResult.segment_distribution.ai_aligned_pct,
                      )}
                    </strong>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Local Report Export */}
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => handleExport("md")}>
              <Download size={12} aria-hidden="true" />
              {t.aiDetector.exportMd}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => handleExport("json")}>
              <Download size={12} aria-hidden="true" />
              {t.aiDetector.exportJson}
            </Button>
          </div>

          {/* Scientific Limitations & Disclosures */}
          <section
            aria-labelledby="ai-limitations-heading"
            className="space-y-1.5 rounded-md border p-2.5 text-[11px]"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
              color: "var(--text-secondary)",
            }}
          >
            <h3
              id="ai-limitations-heading"
              className="m-0 text-[11px] font-semibold uppercase tracking-wide"
              style={{ color: "var(--text-primary)" }}
            >
              {t.aiDetector.limitationsHeading}
            </h3>
            <ul className="m-0 list-disc space-y-1 pl-4 leading-snug">
              {result.warnings.map((code) => (
                <li key={code}>{t.aiDetector.warningMessages[code] ?? code}</li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
