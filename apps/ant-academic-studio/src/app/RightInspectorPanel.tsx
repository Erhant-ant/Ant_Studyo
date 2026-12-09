import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  GitMerge,
  HelpCircle,
  History,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Square,
  Trash2,
} from "lucide-react";
import { lazy, Suspense } from "react";
import {
  Badge,
  Button,
  EmptyState,
  ErrorAlert,
  LoadingState,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../design-system";
import type { EditorSelectionInfo } from "../editor/AcademicEditor";
import type {
  ActiveSignalFocus,
  AiHighlightFilter,
  AiHighlightGranularity,
} from "../editor/aiSignalDecorations";
import type { ManuscriptProtectedEntities } from "../features/integrity-guard/deterministicIntegrityGuard";
import type {
  ReadabilityReport,
  WritingSuggestion,
} from "../features/writing-assistant/deterministicRules";
import {
  type LastAppliedEdit,
  WritingAssistantPanel,
} from "../features/writing-assistant/WritingAssistantPanel";

const AiDetectorPanel = lazy(() =>
  import("../features/ai-detector/AiDetectorPanel").then((m) => ({
    default: m.AiDetectorPanel,
  })),
);
const IntegrityGuardPanel = lazy(() =>
  import("../features/integrity-guard/IntegrityGuardPanel").then((m) => ({
    default: m.IntegrityGuardPanel,
  })),
);
const CitationsAndSimilarityPanel = lazy(() =>
  import("../features/citations/CitationsAndSimilarityPanel").then((m) => ({
    default: m.CitationsAndSimilarityPanel,
  })),
);

import type { TranslationCatalog } from "../i18n/types";
import type {
  AcademicReviewResult,
  AiDetectionResult,
  AiJobEvent,
  AiPerformanceProfile,
  AiProbeResult,
  AiProbeTarget,
  AiRuntimeStatus,
  AnalysisRunRecord,
  AppDiagnostics,
  AppLocale,
  DocumentProfile,
  DocumentVersion,
  IgnoredRuleEntry,
  LlmAcademicSuggestion,
  LocalSimilarityResult,
  PersonalDictionaryEntry,
  ReferenceRecord,
  TextMetrics,
  ThemeId,
  VerifyDoiResult,
  VerifyIntegrityResponse,
  WordSynonymsResult,
} from "../lib/ipc/schemas";

export type InspectorTabId =
  | "writing"
  | "integrity"
  | "sources"
  | "ai"
  | "stats"
  | "history"
  | "system"
  | "design";

export interface RightInspectorPanelProps {
  width: number;
  activeTab: InspectorTabId;
  onActiveTabChange: (tab: InspectorTabId) => void;
  documentTitle: string;
  contentText: string;
  metrics: TextMetrics;
  selection: EditorSelectionInfo;
  activeDocId: string | null;
  docLanguage: AppLocale;
  docProfile: DocumentProfile;
  versions: DocumentVersion[];
  onTakeSnapshot: () => void;
  onRestoreVersion: (versionId: string) => void;
  diagnostics: AppDiagnostics | null;
  loadingDiag: boolean;
  diagError: string | null;
  onRefreshDiagnostics: () => void;
  isDesktopRuntime: boolean;
  aiStatus: AiRuntimeStatus | null;
  aiBusy: boolean;
  aiJobEvent: AiJobEvent | null;
  aiError: string | null;
  lastProbe: AiProbeResult | null;
  onSetAiProfile: (profile: AiPerformanceProfile) => void;
  onStartAiWorker: () => void;
  onStopAiWorker: () => void;
  onUnloadAiModels: () => void;
  onRunAiProbe: (target: AiProbeTarget) => void;
  onCancelAiJob: () => void;
  aiDetectionResult: AiDetectionResult | null;
  aiDetectionStale: boolean;
  aiDetectionRunning: boolean;
  aiDetectionError: string | null;
  aiHighlightsEnabled: boolean;
  aiGranularity: AiHighlightGranularity;
  aiFilter: AiHighlightFilter;
  activeSignalFocus: ActiveSignalFocus | null;
  analysisRuns: AnalysisRunRecord[];
  onRunAiDetection: () => void;
  onToggleAiHighlights: () => void;
  onAiGranularityChange: (granularity: AiHighlightGranularity) => void;
  onAiFilterChange: (filter: AiHighlightFilter) => void;
  onFocusSignal: (focus: ActiveSignalFocus) => void;
  onExportAiReportSuccess: (filename: string) => void;
  writingSuggestions: WritingSuggestion[];
  readability: ReadabilityReport;
  writingUnderlinesEnabled: boolean;
  activeWritingSuggestionId: string | null;
  lastAppliedEdit: LastAppliedEdit | null;
  personalDictionary: PersonalDictionaryEntry[];
  ignoredRules: IgnoredRuleEntry[];
  selectionSentence: string | null;
  llmReviewResult: AcademicReviewResult | null;
  llmReviewRunning: boolean;
  llmReviewError: string | null;
  wordSynonymsResult: WordSynonymsResult | null;
  wordSynonymsRunning: boolean;
  wordSynonymsError: string | null;
  onToggleWritingUnderlines: () => void;
  onFocusWritingSuggestion: (suggestion: WritingSuggestion) => void;
  onApplyWritingSuggestion: (suggestion: WritingSuggestion) => void;
  onUndoLastApply: () => void;
  onClearUndoBanner: () => void;
  onDismissWritingSuggestion: (suggestion: WritingSuggestion) => void;
  onIgnoreWritingSuggestion: (suggestion: WritingSuggestion) => void;
  onAddPersonalDictionaryTerm: (term: string) => void;
  onRemovePersonalDictionaryTerm: (id: string) => void;
  onRestoreIgnoredRule: (id: string) => void;
  onRunLlmAcademicReview: () => void;
  onRunWordSynonyms: () => void;
  onApplyWordRecommendation: (replacement: string) => void;
  protectedEntities: ManuscriptProtectedEntities;
  blockedLlmSuggestions: LlmAcademicSuggestion[];
  rejectedPhantomCount: number;
  integrityVerifierResult: VerifyIntegrityResponse | null;
  integrityVerifierRunning: boolean;
  integrityVerifierError: string | null;
  onVerifyCandidateEdit: (original: string, suggested: string) => void;
  references: ReferenceRecord[];
  doiResultsByRefId: Record<string, VerifyDoiResult>;
  doiVerifyingRefId: string | null;
  doiError: string | null;
  referenceImportError: string | null;
  localSimilarityResult: LocalSimilarityResult | null;
  localSimilarityRunning: boolean;
  localSimilarityError: string | null;
  onImportReferencesFile: (file: File) => void;
  onDeleteReference: (id: string) => void;
  onVerifyDoi: (ref: ReferenceRecord, explicitConsent: boolean) => void;
  onInsertTextAtCursor: (text: string) => void;
  onAppendBibliographyEntry: (entryText: string, headingIfMissing: string | null) => void;
  onFocusPlainRange: (startChar: number, endChar: number) => void;
  onRunLocalSimilarity: () => void;
  theme: ThemeId;
  onThemeChange: (theme: ThemeId) => void;
  t: TranslationCatalog;
}

function formatTimestamp(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(locale, {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function RightInspectorPanel({
  width,
  activeTab,
  onActiveTabChange,
  documentTitle,
  contentText,
  metrics,
  selection,
  activeDocId,
  docLanguage,
  docProfile,
  versions,
  onTakeSnapshot,
  onRestoreVersion,
  diagnostics,
  loadingDiag,
  diagError,
  onRefreshDiagnostics,
  isDesktopRuntime,
  aiStatus,
  aiBusy,
  aiJobEvent,
  aiError,
  lastProbe,
  onSetAiProfile,
  onStartAiWorker,
  onStopAiWorker,
  onUnloadAiModels,
  onRunAiProbe,
  onCancelAiJob,
  aiDetectionResult,
  aiDetectionStale,
  aiDetectionRunning,
  aiDetectionError,
  aiHighlightsEnabled,
  aiGranularity,
  aiFilter,
  activeSignalFocus,
  analysisRuns,
  onRunAiDetection,
  onToggleAiHighlights,
  onAiGranularityChange,
  onAiFilterChange,
  onFocusSignal,
  onExportAiReportSuccess,
  writingSuggestions,
  readability,
  writingUnderlinesEnabled,
  activeWritingSuggestionId,
  lastAppliedEdit,
  personalDictionary,
  ignoredRules,
  selectionSentence,
  llmReviewResult,
  llmReviewRunning,
  llmReviewError,
  wordSynonymsResult,
  wordSynonymsRunning,
  wordSynonymsError,
  onToggleWritingUnderlines,
  onFocusWritingSuggestion,
  onApplyWritingSuggestion,
  onUndoLastApply,
  onClearUndoBanner,
  onDismissWritingSuggestion,
  onIgnoreWritingSuggestion,
  onAddPersonalDictionaryTerm,
  onRemovePersonalDictionaryTerm,
  onRestoreIgnoredRule,
  onRunLlmAcademicReview,
  onRunWordSynonyms,
  onApplyWordRecommendation,
  protectedEntities,
  blockedLlmSuggestions,
  rejectedPhantomCount,
  integrityVerifierResult,
  integrityVerifierRunning,
  integrityVerifierError,
  onVerifyCandidateEdit,
  references,
  doiResultsByRefId,
  doiVerifyingRefId,
  doiError,
  referenceImportError,
  localSimilarityResult,
  localSimilarityRunning,
  localSimilarityError,
  onImportReferencesFile,
  onDeleteReference,
  onVerifyDoi,
  onInsertTextAtCursor,
  onAppendBibliographyEntry,
  onFocusPlainRange,
  onRunLocalSimilarity,
  theme,
  onThemeChange,
  t,
}: RightInspectorPanelProps) {
  const runtimeLabel =
    diagnostics?.runtime === "tauri-desktop"
      ? t.runtimeLabels.tauriDesktop
      : t.runtimeLabels.browserPreview;

  return (
    <aside
      aria-label={t.inspector.regionLabel}
      className="flex shrink-0 flex-col border-l overflow-hidden"
      style={{
        width: `${width}px`,
        backgroundColor: "var(--bg-panel)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <Tabs
        value={activeTab}
        onValueChange={(val) => onActiveTabChange(val as InspectorTabId)}
        className="flex h-full flex-col"
      >
        <TabsList>
          <TabsTrigger value="writing">{t.inspector.tabs.writing}</TabsTrigger>
          <TabsTrigger value="integrity">{t.inspector.tabs.integrity}</TabsTrigger>
          <TabsTrigger value="sources">{t.inspector.tabs.sources}</TabsTrigger>
          <TabsTrigger value="ai">{t.inspector.tabs.ai}</TabsTrigger>
          <TabsTrigger value="stats">{t.inspector.tabs.stats}</TabsTrigger>
          <TabsTrigger value="history">{t.inspector.tabs.history}</TabsTrigger>
          <TabsTrigger value="system">{t.inspector.tabs.system}</TabsTrigger>
          <TabsTrigger value="design">{t.inspector.tabs.design}</TabsTrigger>
        </TabsList>

        {/* Phase 7 Grammarly-Style Academic Editing & Word Recommender Tab */}
        <TabsContent value="writing">
          <WritingAssistantPanel
            isDesktopRuntime={isDesktopRuntime}
            docLanguage={docLanguage}
            contentText={contentText}
            selection={selection}
            selectionSentence={selectionSentence}
            suggestions={writingSuggestions}
            readability={readability}
            underlinesEnabled={writingUnderlinesEnabled}
            activeSuggestionId={activeWritingSuggestionId}
            lastApplied={lastAppliedEdit}
            personalDictionary={personalDictionary}
            ignoredRules={ignoredRules}
            llmReviewResult={llmReviewResult}
            llmReviewRunning={llmReviewRunning}
            llmReviewError={llmReviewError}
            wordSynonymsResult={wordSynonymsResult}
            wordSynonymsRunning={wordSynonymsRunning}
            wordSynonymsError={wordSynonymsError}
            aiJobEvent={aiJobEvent}
            aiBusy={aiBusy}
            onToggleUnderlines={onToggleWritingUnderlines}
            onFocusSuggestion={onFocusWritingSuggestion}
            onApplySuggestion={onApplyWritingSuggestion}
            onUndoLastApply={onUndoLastApply}
            onClearUndoBanner={onClearUndoBanner}
            onDismissSuggestion={onDismissWritingSuggestion}
            onIgnoreSuggestion={onIgnoreWritingSuggestion}
            onAddToDictionary={onAddPersonalDictionaryTerm}
            onRemoveDictionaryEntry={onRemovePersonalDictionaryTerm}
            onRestoreIgnoredRule={onRestoreIgnoredRule}
            onRunLlmReview={onRunLlmAcademicReview}
            onRunWordSynonyms={onRunWordSynonyms}
            onApplyWordRecommendation={onApplyWordRecommendation}
            onCancelAiJob={onCancelAiJob}
            t={t}
          />
        </TabsContent>

        {/* Phase 8 Scientific Integrity Guard Audit & Verifier Tab */}
        <TabsContent value="integrity">
          <Suspense fallback={<LoadingState label={t.diagnostics.loading} />}>
            <IntegrityGuardPanel
              isDesktopRuntime={isDesktopRuntime}
              protectedEntities={protectedEntities}
              activeSuggestions={writingSuggestions}
              blockedLlmSuggestions={blockedLlmSuggestions}
              rejectedPhantomCount={rejectedPhantomCount}
              selection={selection}
              verifierResult={integrityVerifierResult}
              verifierRunning={integrityVerifierRunning}
              verifierError={integrityVerifierError}
              aiJobEvent={aiJobEvent}
              aiBusy={aiBusy}
              onVerifyCandidateEdit={onVerifyCandidateEdit}
              onCancelAiJob={onCancelAiJob}
              t={t}
            />
          </Suspense>
        </TabsContent>

        {/* Phase 9 Citations, APA 7, Zotero, Phrasebank & Local Similarity Tab */}
        <TabsContent value="sources">
          <Suspense fallback={<LoadingState label={t.diagnostics.loading} />}>
            <CitationsAndSimilarityPanel
              isDesktopRuntime={isDesktopRuntime}
              docLanguage={docLanguage}
              docProfile={docProfile}
              contentText={contentText}
              references={references}
              doiResultsByRefId={doiResultsByRefId}
              doiVerifyingRefId={doiVerifyingRefId}
              doiError={doiError}
              importError={referenceImportError}
              similarityResult={localSimilarityResult}
              similarityRunning={localSimilarityRunning}
              similarityError={localSimilarityError}
              aiJobEvent={aiJobEvent}
              aiBusy={aiBusy}
              onImportReferencesFile={onImportReferencesFile}
              onDeleteReference={onDeleteReference}
              onVerifyDoi={onVerifyDoi}
              onInsertTextAtCursor={onInsertTextAtCursor}
              onAppendBibliographyEntry={onAppendBibliographyEntry}
              onFocusPlainRange={onFocusPlainRange}
              onRunLocalSimilarity={onRunLocalSimilarity}
              onCancelAiJob={onCancelAiJob}
              t={t}
            />
          </Suspense>
        </TabsContent>

        {/* Phase 6 GPTZero-Inspired AI Signal Detection Tab */}
        <TabsContent value="ai">
          <Suspense fallback={<LoadingState label={t.diagnostics.loading} />}>
            <AiDetectorPanel
              isDesktopRuntime={isDesktopRuntime}
              documentTitle={documentTitle}
              wordCount={metrics.words}
              result={aiDetectionResult}
              stale={aiDetectionStale}
              running={aiDetectionRunning}
              jobEvent={aiJobEvent}
              error={aiDetectionError}
              highlightsEnabled={aiHighlightsEnabled}
              granularity={aiGranularity}
              filter={aiFilter}
              activeFocus={activeSignalFocus}
              analysisRuns={analysisRuns}
              onRunDetection={onRunAiDetection}
              onCancelDetection={onCancelAiJob}
              onToggleHighlights={onToggleAiHighlights}
              onGranularityChange={onAiGranularityChange}
              onFilterChange={onAiFilterChange}
              onFocusSignal={onFocusSignal}
              onExportSuccess={onExportAiReportSuccess}
              t={t}
            />
          </Suspense>
        </TabsContent>

        {/* Live Statistics + Selection Info */}
        <TabsContent value="stats" className="space-y-4">
          <section aria-labelledby="inspector-stats-heading" className="space-y-2.5">
            <h2
              id="inspector-stats-heading"
              className="m-0 text-xs font-semibold uppercase tracking-wide"
              style={{ color: "var(--text-secondary)" }}
            >
              {t.inspector.statsHeading}
            </h2>
            <dl className="m-0 grid grid-cols-2 gap-2 text-xs">
              {(
                [
                  [t.metrics.words, metrics.words],
                  [t.metrics.characters, metrics.characters],
                  [t.metrics.charactersNoSpaces, metrics.charactersNoSpaces],
                  [t.metrics.graphemes, metrics.graphemes],
                  [t.metrics.sentences, metrics.sentences],
                  [t.metrics.paragraphs, metrics.paragraphs],
                ] as const
              ).map(([label, val]) => (
                <div
                  key={label}
                  className="rounded-md border p-2.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  <dt className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                    {label}
                  </dt>
                  <dd className="m-0 mt-1 text-base font-semibold tabular-nums">{val}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section
            aria-labelledby="inspector-selection-heading"
            className="rounded-md border p-3 text-xs space-y-2"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="inspector-selection-heading"
                className="m-0 text-xs font-semibold uppercase tracking-wide"
                style={{ color: "var(--text-secondary)" }}
              >
                {t.inspector.selectionHeading}
              </h2>
              {selection.words > 0 && (
                <Badge variant="brand">
                  <span className="tabular-nums">{selection.words}</span>{" "}
                  {t.inspector.selectionWordsLabel}
                </Badge>
              )}
            </div>
            {selection.text ? (
              <p
                className="m-0 line-clamp-3 rounded border p-2 text-xs leading-relaxed"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                {selection.text}
              </p>
            ) : (
              <p className="m-0 text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                {t.inspector.selectionNone}
              </p>
            )}
          </section>

          <section
            aria-labelledby="inspector-docmeta-heading"
            className="rounded-md border p-3 text-xs space-y-2"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
            }}
          >
            <h2
              id="inspector-docmeta-heading"
              className="m-0 text-xs font-semibold uppercase tracking-wide"
              style={{ color: "var(--text-secondary)" }}
            >
              {t.inspector.docMetaHeading}
            </h2>
            <div className="flex items-center justify-between gap-2">
              <span style={{ color: "var(--text-secondary)" }}>{t.inspector.stateLabel}</span>
              <Badge variant={activeDocId ? "brand" : "neutral"}>
                {activeDocId ? t.inspector.activeModeSaved : t.inspector.activeModeNew}
              </Badge>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span style={{ color: "var(--text-secondary)" }}>{t.workspace.languageLabel}</span>
              <span className="font-medium tabular-nums">{docLanguage}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span style={{ color: "var(--text-secondary)" }}>{t.workspace.profileLabel}</span>
              <span className="font-medium">{t.workspace.profiles[docProfile]}</span>
            </div>
          </section>
        </TabsContent>

        {/* Local Version History Tab */}
        <TabsContent value="history" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <History size={15} aria-hidden="true" style={{ color: "var(--brand-primary)" }} />
              <h2 className="m-0 text-xs font-semibold uppercase tracking-wide">
                {t.inspector.historyHeading}
              </h2>
            </div>
            <Button size="sm" variant="secondary" disabled={!activeDocId} onClick={onTakeSnapshot}>
              <Save size={12} aria-hidden="true" />
              {t.inspector.historySaveNow}
            </Button>
          </div>

          {!activeDocId ? (
            <EmptyState
              icon={<History size={18} />}
              title={t.inspector.historyEmptyTitle}
              description={t.inspector.historyNeedSaveDesc}
            />
          ) : versions.length === 0 ? (
            <EmptyState
              icon={<History size={18} />}
              title={t.inspector.historyEmptyTitle}
              description={t.inspector.historyEmptyDesc}
            />
          ) : (
            <ul className="m-0 list-none space-y-2 p-0">
              {versions.map((ver) => (
                <li
                  key={ver.id}
                  className="rounded-md border p-2.5 text-xs space-y-1.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={ver.triggerReason === "before_restore" ? "mixed" : "neutral"}>
                      {t.inspector.historyTriggers[ver.triggerReason]}
                    </Badge>
                    <span
                      className="text-[11px] tabular-nums"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {formatTimestamp(ver.createdAt, docLanguage)}
                    </span>
                  </div>

                  <p
                    className="m-0 line-clamp-2 text-[11px] leading-relaxed"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {ver.contentText || "—"}
                  </p>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span
                      className="text-[11px] tabular-nums"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {ver.wordCount} {t.sidebar.wordsUnit}
                    </span>
                    <Button size="sm" variant="secondary" onClick={() => onRestoreVersion(ver.id)}>
                      <RotateCcw size={12} aria-hidden="true" />
                      {t.inspector.historyRestore}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        {/* System Diagnostics Tab */}
        <TabsContent value="system" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <ShieldCheck size={16} aria-hidden="true" style={{ color: "var(--brand-primary)" }} />
              <h2 className="m-0 text-xs font-semibold uppercase tracking-wide">
                {t.diagnostics.heading}
              </h2>
            </div>
            <Button size="sm" variant="secondary" onClick={onRefreshDiagnostics}>
              <RefreshCw size={12} aria-hidden="true" />
              {t.diagnostics.refresh}
            </Button>
          </div>

          {diagError && (
            <ErrorAlert
              title={t.diagnostics.errorTitle}
              message={diagError}
              retryLabel={t.diagnostics.retry}
              onRetry={onRefreshDiagnostics}
            />
          )}

          {loadingDiag && !diagnostics ? (
            <LoadingState label={t.diagnostics.loading} />
          ) : (
            diagnostics && (
              <dl className="m-0 space-y-2 text-xs">
                <div
                  className="rounded-md border p-2.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  <dt style={{ color: "var(--text-secondary)" }}>{t.diagnostics.runtime}</dt>
                  <dd className="m-0 mt-1 font-semibold">{runtimeLabel}</dd>
                </div>

                <div
                  className="rounded-md border p-2.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  <dt style={{ color: "var(--text-secondary)" }}>{t.diagnostics.database}</dt>
                  <dd className="m-0 mt-1 flex items-center gap-1.5 font-semibold">
                    <CheckCircle2
                      size={14}
                      aria-hidden="true"
                      style={{ color: "var(--brand-primary)" }}
                    />
                    <span>
                      {t.diagnostics.ready} (SQLite{" "}
                      <span className="tabular-nums">{diagnostics.database.sqliteVersion}</span>)
                    </span>
                  </dd>
                </div>

                <div
                  className="rounded-md border p-2.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  <dt style={{ color: "var(--text-secondary)" }}>{t.diagnostics.fts5}</dt>
                  <dd className="m-0 mt-1 font-semibold">
                    {diagnostics.database.fts5Enabled
                      ? t.diagnostics.enabled
                      : t.diagnostics.disabled}{" "}
                    • <span className="tabular-nums">v{diagnostics.database.schemaVersion}</span>
                  </dd>
                </div>

                <div
                  className="rounded-md border p-2.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  <dt style={{ color: "var(--text-secondary)" }}>{t.diagnostics.privacy}</dt>
                  <dd className="m-0 mt-1 font-semibold">{t.diagnostics.localOnlyValue}</dd>
                </div>

                <div
                  className="rounded-md border p-2.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  <dt style={{ color: "var(--text-secondary)" }}>{t.diagnostics.ollamaEndpoint}</dt>
                  <dd className="m-0 mt-1 font-semibold tabular-nums">
                    {diagnostics.security.ollamaEndpoint}
                  </dd>
                </div>
              </dl>
            )
          )}

          {/* Phase 4 Local AI Engine Controls */}
          <section
            aria-labelledby="local-ai-engine-heading"
            className="space-y-2.5 border-t pt-3 text-xs"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <Cpu
                  size={15}
                  aria-hidden="true"
                  className="shrink-0"
                  style={{ color: "var(--brand-primary)" }}
                />
                <h2
                  id="local-ai-engine-heading"
                  className="m-0 truncate text-xs font-semibold uppercase tracking-wide"
                >
                  {t.aiEngine.heading}
                </h2>
              </div>
              <Badge
                variant={aiStatus?.workerRunning ? "brand" : "neutral"}
                className="shrink-0 whitespace-nowrap"
              >
                {aiStatus?.workerRunning ? t.aiEngine.workerRunning : t.aiEngine.workerStopped}
              </Badge>
            </div>

            {aiError && <ErrorAlert title={t.diagnostics.errorTitle} message={aiError} />}

            {/* Performance Profile Selector */}
            <div
              className="space-y-2 rounded-md border p-2.5"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface)",
              }}
            >
              <div className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
                {t.aiEngine.profileLabel}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(["economic", "balanced", "high_performance"] as const).map((profileKey) => {
                  const active = (aiStatus?.profile ?? "balanced") === profileKey;
                  return (
                    <Button
                      key={profileKey}
                      size="sm"
                      variant={active ? "primary" : "secondary"}
                      aria-pressed={active}
                      disabled={aiBusy}
                      onClick={() => onSetAiProfile(profileKey)}
                      className="px-1.5 text-[11px]"
                    >
                      {t.aiEngine.profiles[profileKey]}
                    </Button>
                  );
                })}
              </div>
              <p
                className="m-0 text-[11px] leading-snug"
                style={{ color: "var(--text-secondary)" }}
              >
                {t.aiEngine.profiles[`${aiStatus?.profile ?? "balanced"}Hint`]}
              </p>
            </div>

            {!isDesktopRuntime ? (
              <p
                className="m-0 rounded-md border p-2.5 text-[11px] leading-relaxed"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--text-secondary)",
                }}
              >
                {t.aiEngine.desktopOnlyNotice}
              </p>
            ) : (
              <>
                {/* Worker Lifecycle & Memory Bar */}
                <div
                  className="space-y-2 rounded-md border p-2.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: "var(--text-secondary)" }}>
                      {t.aiEngine.workerStatusLabel}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {aiStatus?.workerRunning
                        ? `Py ${aiStatus.pythonVersion ?? "3.13"} • ${aiStatus.ramRssMb.toFixed(1)} MB`
                        : t.aiEngine.workerStopped}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {!aiStatus?.workerRunning ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={aiBusy}
                        onClick={onStartAiWorker}
                      >
                        <Play size={12} aria-hidden="true" />
                        {t.aiEngine.startWorker}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={aiBusy}
                        onClick={onStopAiWorker}
                      >
                        <Power size={12} aria-hidden="true" />
                        {t.aiEngine.stopWorker}
                      </Button>
                    )}

                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={aiBusy || !aiStatus?.workerRunning}
                      onClick={onUnloadAiModels}
                    >
                      <Trash2 size={12} aria-hidden="true" />
                      {t.aiEngine.unloadMemory}
                    </Button>
                  </div>
                </div>

                {/* Offline HF Cache & Ollama Status (when worker is running) */}
                {aiStatus?.workerRunning && (
                  <div
                    className="space-y-2 rounded-md border p-2.5"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                    }}
                  >
                    <div
                      className="text-[11px] font-medium"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {t.aiEngine.modelsHeading}
                    </div>
                    <ul className="m-0 list-none space-y-1.5 p-0">
                      {aiStatus.models.map((m) => (
                        <li
                          key={m.key}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="truncate font-medium">{m.key}</span>
                          <Badge
                            variant={m.loaded ? "brand" : m.cachedLocally ? "neutral" : "uncertain"}
                          >
                            {m.loaded
                              ? t.aiEngine.loadedBadge
                              : m.cachedLocally
                                ? t.aiEngine.cachedBadge
                                : t.aiEngine.missingBadge}
                          </Badge>
                        </li>
                      ))}
                    </ul>

                    <div
                      className="border-t pt-2 space-y-1"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span style={{ color: "var(--text-secondary)" }}>
                          {t.aiEngine.ollamaHeading}
                        </span>
                        <Badge variant={aiStatus.ollama.reachable ? "brand" : "uncertain"}>
                          {aiStatus.ollama.reachable
                            ? t.aiEngine.ollamaReachable
                            : t.aiEngine.ollamaOffline}
                        </Badge>
                      </div>
                      {aiStatus.ollama.blockedModels.length > 0 && (
                        <p
                          className="m-0 text-[10px] leading-snug"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {t.aiEngine.blockedModelsLabel}{" "}
                          <span className="font-mono">
                            {aiStatus.ollama.blockedModels.join(", ")}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Real Local Inference Diagnostic Probes */}
                <div
                  className="space-y-2 rounded-md border p-2.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  <div
                    className="text-[11px] font-medium"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {t.aiEngine.probesHeading}
                  </div>
                  <p
                    className="m-0 text-[11px] leading-snug"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {t.aiEngine.probeHint}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(["minilm", "berturk", "xlmr", "ollama_qwen"] as const).map((target) => (
                      <Button
                        key={target}
                        size="sm"
                        variant="secondary"
                        disabled={aiBusy}
                        onClick={() => onRunAiProbe(target)}
                        className="justify-center text-[11px]"
                      >
                        {t.aiEngine.probeLabels[target]}
                      </Button>
                    ))}
                  </div>

                  {aiBusy && (
                    <div
                      className="space-y-1.5 rounded border p-2 text-[11px]"
                      style={{
                        borderColor: "var(--border-strong)",
                        backgroundColor: "var(--bg-subtle)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">
                          {aiJobEvent?.message ?? t.diagnostics.loading}
                        </span>
                        <span className="tabular-nums">{aiJobEvent?.percent ?? 10}%</span>
                      </div>
                      <Button size="sm" variant="danger" onClick={onCancelAiJob}>
                        <Square size={11} aria-hidden="true" />
                        {t.aiEngine.cancelJob}
                      </Button>
                    </div>
                  )}

                  {lastProbe && (
                    <div
                      className="space-y-1 rounded border p-2 text-[11px]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-subtle)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span>{t.aiEngine.lastProbeHeading}</span>
                        <span className="font-mono">{lastProbe.target}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1 tabular-nums">
                        <span>Load: {lastProbe.loadMs} ms</span>
                        <span>Infer: {lastProbe.inferenceMs} ms</span>
                        <span>RAM: {lastProbe.ramRssMb.toFixed(1)} MB</span>
                        {lastProbe.tokensPerSec != null && (
                          <span>{lastProbe.tokensPerSec.toFixed(2)} tok/s</span>
                        )}
                        {lastProbe.jsonValid != null && (
                          <span>JSON: {lastProbe.jsonValid ? "OK" : "Invalid"}</span>
                        )}
                      </div>
                      {lastProbe.calibrated === false && (
                        <p
                          className="m-0 pt-1 text-[10px]"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {t.aiEngine.uncalibratedWarning}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </section>
        </TabsContent>

        {/* Design & Signal Grammar Reference Tab */}
        <TabsContent value="design" className="space-y-4">
          <div className="space-y-2">
            <h2
              className="m-0 text-xs font-semibold uppercase tracking-wide"
              style={{ color: "var(--text-secondary)" }}
            >
              {t.themeLabel}
            </h2>
            <div className="grid grid-cols-1 gap-1.5">
              {(
                [
                  ["emerald-desk", t.themes.emeraldDesk],
                  ["obsidian-slate", t.themes.obsidianSlate],
                  ["scholarly-paper", t.themes.scholarlyPaper],
                ] as const
              ).map(([id, label]) => (
                <Button
                  key={id}
                  size="sm"
                  variant={theme === id ? "primary" : "secondary"}
                  aria-pressed={theme === id}
                  onClick={() => onThemeChange(id)}
                  className="justify-start"
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>

          <section aria-labelledby="signal-grammar-heading" className="space-y-2.5">
            <h2
              id="signal-grammar-heading"
              className="m-0 text-xs font-semibold uppercase tracking-wide"
              style={{ color: "var(--text-secondary)" }}
            >
              {t.inspector.designHeading}
            </h2>
            <p
              className="m-0 rounded-md border p-2.5 text-[11px] leading-relaxed"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface)",
                color: "var(--text-secondary)",
              }}
            >
              {t.inspector.designDisclaimer}
            </p>

            <div className="space-y-2.5 text-xs">
              <div
                className="rounded-md border p-2.5 space-y-1.5"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-surface)",
                }}
              >
                <Badge variant="human" icon={<CheckCircle2 size={12} />}>
                  {t.inspector.signalSamples.humanLabel}
                </Badge>
                <p className="m-0 leading-relaxed">
                  <span className="signal-span-human">{t.inspector.signalSamples.humanText}</span>
                </p>
              </div>

              <div
                className="rounded-md border p-2.5 space-y-1.5"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-surface)",
                }}
              >
                <Badge variant="ai" icon={<AlertTriangle size={12} />}>
                  {t.inspector.signalSamples.aiLabel}
                </Badge>
                <p className="m-0 leading-relaxed">
                  <span className="signal-span-ai">{t.inspector.signalSamples.aiText}</span>
                </p>
              </div>

              <div
                className="rounded-md border p-2.5 space-y-1.5"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-surface)",
                }}
              >
                <Badge variant="mixed" icon={<GitMerge size={12} />}>
                  {t.inspector.signalSamples.mixedLabel}
                </Badge>
                <p className="m-0 leading-relaxed">
                  <span className="signal-span-mixed">{t.inspector.signalSamples.mixedText}</span>
                </p>
              </div>

              <div
                className="rounded-md border p-2.5 space-y-1.5"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-surface)",
                }}
              >
                <Badge variant="uncertain" icon={<HelpCircle size={12} />}>
                  {t.inspector.signalSamples.uncertainLabel}
                </Badge>
                <p className="m-0 leading-relaxed">
                  <span className="signal-span-uncertain">
                    {t.inspector.signalSamples.uncertainText}
                  </span>
                </p>
              </div>
            </div>
          </section>
        </TabsContent>
      </Tabs>
    </aside>
  );
}
