import {
  AlertTriangle,
  BookOpen,
  Check,
  Eye,
  EyeOff,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import { Badge, Button, EmptyState, ErrorAlert } from "../../design-system";
import type { EditorSelectionInfo } from "../../editor/AcademicEditor";
import type { TranslationCatalog } from "../../i18n/types";
import type {
  AcademicReviewResult,
  AiJobEvent,
  AppLocale,
  IgnoredRuleEntry,
  PersonalDictionaryEntry,
  WordSynonymsResult,
} from "../../lib/ipc/schemas";
import type { ReadabilityReport, WritingCategory, WritingSuggestion } from "./deterministicRules";

export type WritingFilter = "all" | WritingCategory;

export interface LastAppliedEdit {
  originalText: string;
  suggestedText: string;
}

export interface WritingAssistantPanelProps {
  isDesktopRuntime: boolean;
  docLanguage: AppLocale;
  contentText: string;
  selection: EditorSelectionInfo;
  selectionSentence: string | null;
  suggestions: WritingSuggestion[];
  readability: ReadabilityReport;
  underlinesEnabled: boolean;
  activeSuggestionId: string | null;
  lastApplied: LastAppliedEdit | null;
  personalDictionary: PersonalDictionaryEntry[];
  ignoredRules: IgnoredRuleEntry[];
  llmReviewResult: AcademicReviewResult | null;
  llmReviewRunning: boolean;
  llmReviewError: string | null;
  wordSynonymsResult: WordSynonymsResult | null;
  wordSynonymsRunning: boolean;
  wordSynonymsError: string | null;
  aiJobEvent: AiJobEvent | null;
  aiBusy: boolean;
  onToggleUnderlines: () => void;
  onFocusSuggestion: (suggestion: WritingSuggestion) => void;
  onApplySuggestion: (suggestion: WritingSuggestion) => void;
  onUndoLastApply: () => void;
  onClearUndoBanner: () => void;
  onDismissSuggestion: (suggestion: WritingSuggestion) => void;
  onIgnoreSuggestion: (suggestion: WritingSuggestion) => void;
  onAddToDictionary: (term: string) => void;
  onRemoveDictionaryEntry: (id: string) => void;
  onRestoreIgnoredRule: (id: string) => void;
  onRunLlmReview: () => void;
  onRunWordSynonyms: () => void;
  onApplyWordRecommendation: (replacement: string) => void;
  onCancelAiJob: () => void;
  t: TranslationCatalog;
}

function categoryBadgeVariant(
  category: WritingCategory,
): "brand" | "ai" | "mixed" | "uncertain" | "danger" {
  switch (category) {
    case "spelling_mechanics":
      return "danger";
    case "academic_style":
      return "brand";
    case "readability":
      return "mixed";
    case "llm_academic":
      return "ai";
  }
}

export function WritingAssistantPanel({
  isDesktopRuntime,
  docLanguage,
  contentText,
  selection,
  selectionSentence,
  suggestions,
  readability,
  underlinesEnabled,
  activeSuggestionId,
  lastApplied,
  personalDictionary,
  ignoredRules,
  llmReviewResult,
  llmReviewRunning,
  llmReviewError,
  wordSynonymsResult,
  wordSynonymsRunning,
  wordSynonymsError,
  aiJobEvent,
  aiBusy,
  onToggleUnderlines,
  onFocusSuggestion,
  onApplySuggestion,
  onUndoLastApply,
  onClearUndoBanner,
  onDismissSuggestion,
  onIgnoreSuggestion,
  onAddToDictionary,
  onRemoveDictionaryEntry,
  onRestoreIgnoredRule,
  onRunLlmReview,
  onRunWordSynonyms,
  onApplyWordRecommendation,
  onCancelAiJob,
  t,
}: WritingAssistantPanelProps) {
  const [filter, setFilter] = useState<WritingFilter>("all");
  const w = t.writingAssistant;

  const counts: Record<WritingFilter, number> = {
    all: suggestions.length,
    spelling_mechanics: suggestions.filter((s) => s.category === "spelling_mechanics").length,
    academic_style: suggestions.filter((s) => s.category === "academic_style").length,
    readability: suggestions.filter((s) => s.category === "readability").length,
    llm_academic: suggestions.filter((s) => s.category === "llm_academic").length,
  };

  const filtered =
    filter === "all" ? suggestions : suggestions.filter((s) => s.category === filter);

  const canQuerySynonyms = selection.words >= 1 && selection.words <= 4 && Boolean(selection.text);
  const formulaLabel =
    readability.formula === "atesman_tr" ? w.readabilityFormulaTr : w.readabilityFormulaEn;

  return (
    <div className="space-y-3 text-xs">
      {/* Header & Underlines Toggle */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Sparkles
            size={15}
            aria-hidden="true"
            className="shrink-0"
            style={{ color: "var(--brand-primary)" }}
          />
          <h2 className="m-0 truncate text-xs font-semibold uppercase tracking-wide">
            {w.heading}
          </h2>
        </div>
        <Button
          size="sm"
          variant={underlinesEnabled ? "secondary" : "ghost"}
          aria-pressed={underlinesEnabled}
          onClick={onToggleUnderlines}
          className="shrink-0 whitespace-nowrap px-2 text-[11px]"
        >
          {underlinesEnabled ? (
            <Eye size={12} aria-hidden="true" />
          ) : (
            <EyeOff size={12} aria-hidden="true" />
          )}
          {underlinesEnabled ? w.underlinesOn : w.underlinesOff}
        </Button>
      </div>

      {/* Persistent Inline Undo Banner (Accessible, Non-Focus-Stealing) */}
      {lastApplied && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-md border p-2 text-[11px]"
          style={{
            borderColor: "var(--brand-primary)",
            backgroundColor: "var(--bg-accent-soft)",
            color: "var(--text-primary)",
          }}
        >
          <div className="min-w-0 leading-snug">
            <div className="font-semibold">{w.undoAppliedBanner}</div>
            <div className="truncate text-[10px]">
              “{lastApplied.originalText}” → “{lastApplied.suggestedText}”
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button size="sm" variant="primary" onClick={onUndoLastApply} className="px-2">
              <RotateCcw size={11} aria-hidden="true" />
              {w.undoButton}
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label={t.closeLabel}
              onClick={onClearUndoBanner}
              className="h-6 w-6 min-h-6 min-w-6"
            >
              <X size={12} aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}

      {/* Real Readability & Academic Style Telemetry */}
      <section
        aria-label={w.readabilityHeading}
        className="space-y-2 rounded-md border p-2.5"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}>
            {w.readabilityHeading}
          </span>
          <Badge variant={readability.score != null ? "brand" : "neutral"} className="shrink-0">
            {formulaLabel}
          </Badge>
        </div>

        {readability.score != null ? (
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-lg font-bold tabular-nums">{readability.score} / 100</span>
            <span className="text-[11px] font-medium" style={{ color: "var(--text-accent)" }}>
              {w.readabilityLevels[readability.levelKey]}
            </span>
          </div>
        ) : (
          <p className="m-0 text-[11px]" style={{ color: "var(--text-secondary)" }}>
            {w.readabilityInsufficient}
          </p>
        )}

        <div
          className="grid grid-cols-3 gap-1.5 border-t pt-2 text-[10px]"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div>
            <div style={{ color: "var(--text-secondary)" }}>{w.avgSentenceLabel}</div>
            <div className="font-semibold tabular-nums">
              {readability.avgWordsPerSentence} {t.sidebar.wordsUnit}
            </div>
          </div>
          <div>
            <div style={{ color: "var(--text-secondary)" }}>{w.longSentencesLabel}</div>
            <div className="font-semibold tabular-nums">{readability.longSentenceCount}</div>
          </div>
          <div>
            <div style={{ color: "var(--text-secondary)" }}>{w.passiveRatioLabel}</div>
            <div className="font-semibold tabular-nums">{readability.passiveRatioPct}%</div>
          </div>
        </div>
      </section>

      {/* Category Filter Chips */}
      <fieldset className="m-0 border-0 p-0">
        <legend className="visually-hidden">{w.cardsHeading}</legend>
        <div className="flex flex-wrap gap-1">
          {(
            ["all", "spelling_mechanics", "academic_style", "readability", "llm_academic"] as const
          ).map((key) => {
            const active = filter === key;
            return (
              <Button
                key={key}
                size="sm"
                variant={active ? "primary" : "secondary"}
                aria-pressed={active}
                onClick={() => setFilter(key)}
                className="px-2 text-[11px]"
              >
                {w.filters[key]} ({counts[key]})
              </Button>
            );
          })}
        </div>
      </fieldset>

      {/* Suggestion Cards List */}
      <section aria-label={w.cardsHeading} className="space-y-2">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Check size={16} />}
            title={w.emptyCleanTitle}
            description={suggestions.length === 0 ? w.emptyCleanDesc : w.emptyFilterDesc}
          />
        ) : (
          <ul className="m-0 list-none space-y-2 p-0">
            {filtered.map((item) => {
              const isFocused = activeSuggestionId === item.id;
              return (
                <li
                  key={item.id}
                  className="space-y-2 rounded-md border p-2.5"
                  style={{
                    borderColor: isFocused ? "var(--brand-primary)" : "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  {/* Clickable Card Header & Diff */}
                  <button
                    type="button"
                    onClick={() => onFocusSuggestion(item)}
                    className="w-full cursor-pointer border-0 bg-transparent p-0 text-left"
                    style={{ color: "var(--text-primary)" }}
                    title={w.jumpAction}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant={categoryBadgeVariant(item.category)}>
                        {w.categoryBadges[item.category]}
                      </Badge>
                      <span
                        className="truncate text-[11px] font-semibold"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {item.title}
                      </span>
                    </div>

                    <div
                      className="mt-2 rounded border p-2 text-[11px] leading-relaxed"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-subtle)",
                      }}
                    >
                      {item.suggestedText !== null ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="rounded px-1 line-through"
                            style={{
                              backgroundColor: "var(--error-bg)",
                              color: "var(--error-text)",
                            }}
                          >
                            {item.originalText.trim() ? item.originalText : "[␣␣]"}
                          </span>
                          <span aria-hidden="true" style={{ color: "var(--text-secondary)" }}>
                            →
                          </span>
                          <span
                            className="rounded px-1 font-medium"
                            style={{
                              backgroundColor: "var(--bg-accent-soft)",
                              color: "var(--text-accent)",
                            }}
                          >
                            {item.suggestedText === " " ? "[␣]" : item.suggestedText}
                          </span>
                        </div>
                      ) : (
                        <span className="line-clamp-2 italic">“{item.originalText}”</span>
                      )}
                    </div>
                  </button>

                  <p
                    className="m-0 text-[11px] leading-snug"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {item.explanation}
                  </p>

                  {item.validationWarning && (
                    <div
                      className="flex items-start gap-1.5 rounded border p-1.5 text-[10px] leading-snug"
                      style={{
                        borderColor: "var(--signal-mixed-border)",
                        backgroundColor: "var(--signal-mixed-bg)",
                        color: "var(--signal-mixed-text)",
                      }}
                    >
                      <AlertTriangle size={12} aria-hidden="true" className="mt-0.5 shrink-0" />
                      <span>{item.validationWarning}</span>
                    </div>
                  )}

                  {/* Card Actions: Apply / Dismiss / Ignore / Add to Dictionary */}
                  {item.integrity && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      <Badge
                        variant={
                          item.integrity.status === "blocked"
                            ? "danger"
                            : item.integrity.status === "warn"
                              ? "mixed"
                              : "brand"
                        }
                        icon={
                          item.integrity.status === "blocked" ? (
                            <Lock size={10} />
                          ) : (
                            <ShieldCheck size={10} />
                          )
                        }
                      >
                        {item.integrity.status === "blocked"
                          ? t.integrityGuard.statusBlocked
                          : item.integrity.status === "warn"
                            ? t.integrityGuard.statusWarn
                            : t.integrityGuard.statusPass}
                      </Badge>
                      {item.integrity.minilm_used && item.integrity.semantic_similarity != null && (
                        <span className="tabular-nums" style={{ color: "var(--text-secondary)" }}>
                          MiniLM: {item.integrity.semantic_similarity.toFixed(2)}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    {item.suggestedText !== null && (
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={item.integrity?.status === "blocked"}
                        title={
                          item.integrity?.status === "blocked" ? w.blockedApplyTooltip : undefined
                        }
                        onClick={() => onApplySuggestion(item)}
                        className="px-2 text-[11px]"
                      >
                        {item.integrity?.status === "blocked" ? (
                          <Lock size={11} aria-hidden="true" />
                        ) : (
                          <Check size={11} aria-hidden="true" />
                        )}
                        {w.applyAction}
                      </Button>
                    )}

                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => onDismissSuggestion(item)}
                      className="px-2 text-[11px]"
                    >
                      {w.dismissAction}
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onIgnoreSuggestion(item)}
                      className="px-2 text-[11px]"
                    >
                      {w.ignoreAction}
                    </Button>

                    {item.canAddToDictionary && item.dictionaryTerm && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onAddToDictionary(item.dictionaryTerm as string)}
                        className="px-2 text-[11px]"
                      >
                        <BookOpen size={11} aria-hidden="true" />
                        {w.addToDictionaryAction}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Controlled Local LLM Academic Review (Qwen3.5 4B) */}
      <section
        aria-label={w.llmSectionHeading}
        className="space-y-2 rounded-md border p-2.5"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        <div className="text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}>
          {w.llmSectionHeading}
        </div>

        {!isDesktopRuntime ? (
          <p className="m-0 text-[11px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {w.llmDesktopOnlyNote}
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                disabled={aiBusy || !contentText.trim()}
                onClick={onRunLlmReview}
              >
                <Sparkles size={12} aria-hidden="true" />
                {selection.words >= 8 ? w.llmReviewSelectionButton : w.llmReviewButton}
              </Button>
              {llmReviewRunning && (
                <Button size="sm" variant="danger" onClick={onCancelAiJob}>
                  <Square size={11} aria-hidden="true" />
                  {t.aiEngine.cancelJob}
                </Button>
              )}
            </div>

            {llmReviewRunning && aiJobEvent && (
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate" style={{ color: "var(--text-secondary)" }}>
                  {aiJobEvent.message}
                </span>
                <span className="tabular-nums">{aiJobEvent.percent}%</span>
              </div>
            )}

            {llmReviewError && (
              <ErrorAlert title={t.diagnostics.errorTitle} message={llmReviewError} />
            )}

            {llmReviewResult && (
              <div className="space-y-1 text-[10px]" style={{ color: "var(--text-secondary)" }}>
                <div className="flex flex-wrap items-center gap-2 tabular-nums">
                  <span>{llmReviewResult.model}</span>
                  <span>{llmReviewResult.duration_ms} ms</span>
                  {llmReviewResult.tokens_per_sec != null && (
                    <span>{llmReviewResult.tokens_per_sec.toFixed(1)} tok/s</span>
                  )}
                </div>
                {llmReviewResult.rejected_phantom_count > 0 && (
                  <p className="m-0">
                    {w.llmPhantomRejectedNote}{" "}
                    <strong className="tabular-nums">
                      {llmReviewResult.rejected_phantom_count}
                    </strong>
                  </p>
                )}
                {(llmReviewResult.blocked_integrity_count ?? 0) > 0 && (
                  <p className="m-0" style={{ color: "var(--error-text)" }}>
                    {w.blockedIntegrityCountNote}{" "}
                    <strong className="tabular-nums">
                      {llmReviewResult.blocked_integrity_count}
                    </strong>
                  </p>
                )}
                {llmReviewResult.suggestions.length === 0 && (
                  <p className="m-0">{w.llmNoSuggestionsNote}</p>
                )}
              </div>
            )}
          </>
        )}
      </section>

      {/* Context-Aware Bilingual Word Recommender */}
      <section
        aria-label={w.wordRecommenderHeading}
        className="space-y-2 rounded-md border p-2.5"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}>
            {w.wordRecommenderHeading}
          </span>
          {canQuerySynonyms && (
            <Badge variant="brand" className="max-w-32 truncate">
              {selection.text}
            </Badge>
          )}
        </div>

        {!canQuerySynonyms ? (
          <p className="m-0 text-[11px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {w.wordRecommenderIdle}
          </p>
        ) : (
          <>
            {selectionSentence && (
              <p
                className="m-0 line-clamp-2 rounded border p-1.5 text-[11px] italic"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                “{selectionSentence}”
              </p>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant="primary"
                disabled={!isDesktopRuntime || aiBusy}
                onClick={onRunWordSynonyms}
              >
                <BookOpen size={12} aria-hidden="true" />
                {w.wordRecommenderButton}
              </Button>
              {wordSynonymsRunning && (
                <Button size="sm" variant="danger" onClick={onCancelAiJob}>
                  <Square size={11} aria-hidden="true" />
                  {t.aiEngine.cancelJob}
                </Button>
              )}
            </div>
          </>
        )}

        {wordSynonymsError && (
          <ErrorAlert title={t.diagnostics.errorTitle} message={wordSynonymsError} />
        )}

        {wordSynonymsResult && (
          <div className="space-y-2 pt-1">
            {wordSynonymsResult.context_role && (
              <p className="m-0 text-[11px]" style={{ color: "var(--text-secondary)" }}>
                <strong>{wordSynonymsResult.word}</strong> — {wordSynonymsResult.context_role}
              </p>
            )}

            {wordSynonymsResult.recommendations.length === 0 ? (
              <p className="m-0 text-[11px]" style={{ color: "var(--text-secondary)" }}>
                {w.wordRecommenderEmpty}
              </p>
            ) : (
              <ul className="m-0 list-none space-y-2 p-0">
                {wordSynonymsResult.recommendations.map((rec) => (
                  <li
                    key={`${rec.group}-${rec.term}`}
                    className="space-y-1.5 rounded border p-2 text-[11px]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-subtle)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <strong className="truncate">{rec.term}</strong>
                        <Badge variant={rec.group === "academic" ? "brand" : "neutral"}>
                          {w.wordRecommenderGroups[rec.group]}
                        </Badge>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => onApplyWordRecommendation(rec.term)}
                        className="shrink-0 px-2 text-[10px]"
                      >
                        {w.wordRecommenderReplace}
                      </Button>
                    </div>

                    {rec.cross_lingual_equivalent && (
                      <div className="text-[10px]" style={{ color: "var(--text-accent)" }}>
                        <strong>{w.wordRecommenderCrossLingual}</strong>{" "}
                        {rec.cross_lingual_equivalent}
                      </div>
                    )}
                    {rec.nuance_note && (
                      <div className="text-[10px]" style={{ color: "var(--text-secondary)" }}>
                        <strong>{w.wordRecommenderNuance}</strong> {rec.nuance_note}
                      </div>
                    )}
                    {rec.why_suitable && (
                      <div className="text-[10px]" style={{ color: "var(--text-secondary)" }}>
                        <strong>{w.wordRecommenderWhy}</strong> {rec.why_suitable}
                      </div>
                    )}
                    {rec.usage_example && (
                      <div className="text-[10px] italic" style={{ color: "var(--text-primary)" }}>
                        <strong>{w.wordRecommenderExample}</strong> “{rec.usage_example}”
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Personal Academic Dictionary & Ignored Rules Disclosures */}
      <details
        className="rounded-md border p-2.5"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        <summary className="cursor-pointer text-[11px] font-semibold">
          {w.dictionarySectionHeading} ({personalDictionary.length})
        </summary>
        <div className="mt-2 space-y-1.5">
          {personalDictionary.length === 0 ? (
            <p className="m-0 text-[11px]" style={{ color: "var(--text-secondary)" }}>
              {w.dictionaryEmpty}
            </p>
          ) : (
            <ul className="m-0 list-none space-y-1 p-0">
              {personalDictionary.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded border px-2 py-1 text-[11px]"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <span className="truncate">
                    {entry.term}{" "}
                    <span className="text-[10px]" style={{ color: "var(--text-secondary)" }}>
                      ({entry.language})
                    </span>
                  </span>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`${w.removeEntryLabel}: ${entry.term}`}
                    onClick={() => onRemoveDictionaryEntry(entry.id)}
                    className="h-6 w-6 min-h-6 min-w-6"
                  >
                    <Trash2 size={11} aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>

      <details
        className="rounded-md border p-2.5"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        <summary className="cursor-pointer text-[11px] font-semibold">
          {w.ignoredSectionHeading} ({ignoredRules.length}) • {docLanguage}
        </summary>
        <div className="mt-2 space-y-1.5">
          {ignoredRules.length === 0 ? (
            <p className="m-0 text-[11px]" style={{ color: "var(--text-secondary)" }}>
              {w.ignoredEmpty}
            </p>
          ) : (
            <ul className="m-0 list-none space-y-1 p-0">
              {ignoredRules.map((rule) => (
                <li
                  key={rule.id}
                  className="flex items-center justify-between gap-2 rounded border px-2 py-1 text-[11px]"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <span className="truncate font-mono text-[10px]">
                    {rule.ruleCode} ({rule.spanHash})
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onRestoreIgnoredRule(rule.id)}
                    className="px-1.5 text-[10px]"
                  >
                    {w.restoreRuleLabel}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>
    </div>
  );
}
