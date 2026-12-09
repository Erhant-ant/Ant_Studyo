import {
  Command,
  Download,
  FilePlus2,
  FileText,
  Lock,
  Maximize2,
  Minimize2,
  Palette,
  PanelLeft,
  PanelRight,
  Plus,
  Save,
  Search,
  Settings,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { CommandPalette, type PaletteAction } from "./app/CommandPalette";
import { type InspectorTabId, RightInspectorPanel } from "./app/RightInspectorPanel";
import { SettingsDialog } from "./app/SettingsDialog";
import { BRAND } from "./config/brand";
import {
  exportDocumentFile,
  importLocalDocument,
  plainTextToAcademicHtml,
} from "./core/documentCodec";
import {
  clampRightPanelWidth,
  DEFAULT_PREFERENCES,
  type FontProfile,
  loadPreferences,
  RIGHT_PANEL_MAX_WIDTH,
  RIGHT_PANEL_MIN_WIDTH,
  savePreferences,
  syncColorSchemeMeta,
  type UiPreferences,
} from "./core/preferences";
import { computeTextMetrics } from "./core/textMetrics";
import { useAdaptiveDebouncedText } from "./core/useDebouncedValue";
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  ErrorAlert,
  Tooltip,
  TooltipProvider,
} from "./design-system";
import {
  AcademicEditor,
  type AcademicEditorHandle,
  type EditorSelectionInfo,
  type ScrollToSignalRequest,
} from "./editor/AcademicEditor";
import type {
  ActiveSignalFocus,
  AiHighlightConfig,
  AiHighlightFilter,
  AiHighlightGranularity,
} from "./editor/aiSignalDecorations";
import type { WritingHighlightConfig } from "./editor/writingDecorations";
import { MAX_REFERENCE_FILE_BYTES, parseReferenceFile } from "./features/citations/zoteroParsers";
import {
  evaluateIntegrityDeterministicClient,
  extractManuscriptProtectedEntities,
} from "./features/integrity-guard/deterministicIntegrityGuard";
import {
  analyzeWritingDeterministic,
  extractSelectionSentenceContext,
  type WritingSuggestion,
} from "./features/writing-assistant/deterministicRules";
import type { LastAppliedEdit } from "./features/writing-assistant/WritingAssistantPanel";
import { getCatalog } from "./i18n";
import { createWorkspaceClient, type WorkspaceClient } from "./lib/ipc/client";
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
  DocumentSummary,
  DocumentVersion,
  IgnoredRuleEntry,
  LocalSimilarityResult,
  PersonalDictionaryEntry,
  ReferenceRecord,
  ThemeId,
  VerifyDoiResult,
  VerifyIntegrityResponse,
  WordSynonymsResult,
} from "./lib/ipc/schemas";

export interface AppProps {
  client?: WorkspaceClient;
  initialPreferences?: Partial<UiPreferences>;
}

interface OpenTab {
  tabId: string;
  docId: string | null;
  title: string;
  language: AppLocale;
  profile: DocumentProfile;
  contentHtml: string;
  contentText: string;
  dirty: boolean;
  revision: number;
  lastSavedAt: string | null;
}

const FONT_CLASS_MAP: Record<FontProfile, string> = {
  academic: "doc-font-academic",
  thesis: "doc-font-thesis",
  ui: "doc-font-ui",
};

let tabCounter = 1;
function createBlankTab(language: AppLocale = "tr-TR"): OpenTab {
  const id = `tab-${tabCounter}`;
  tabCounter += 1;
  return {
    tabId: id,
    docId: null,
    title: "",
    language,
    profile: "article",
    contentHtml: "<p></p>",
    contentText: "",
    dirty: false,
    revision: 0,
    lastSavedAt: null,
  };
}

function docToTab(doc: DocumentSummary): OpenTab {
  const id = `tab-doc-${doc.id}`;
  const html = doc.contentHtml || plainTextToAcademicHtml(doc.contentText);
  return {
    tabId: id,
    docId: doc.id,
    title: doc.title,
    language: doc.language,
    profile: doc.profile,
    contentHtml: html,
    contentText: doc.contentText,
    dirty: false,
    revision: 0,
    lastSavedAt: doc.updatedAt,
  };
}

function formatClock(iso: string | null, locale: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
}

export function App({ client: injectedClient, initialPreferences }: AppProps = {}) {
  const client = useMemo(() => injectedClient ?? createWorkspaceClient(), [injectedClient]);

  const [prefs, setPrefs] = useState<UiPreferences>(() => ({
    ...loadPreferences(),
    ...initialPreferences,
  }));
  const [focusMode, setFocusMode] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [findBarOpen, setFindBarOpen] = useState(false);
  const [isResizing, setIsResizing] = useState(false);

  const [diagnostics, setDiagnostics] = useState<AppDiagnostics | null>(null);
  const [diagError, setDiagError] = useState<string | null>(null);
  const [loadingDiag, setLoadingDiag] = useState(true);

  const [aiStatus, setAiStatus] = useState<AiRuntimeStatus | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiJobEvent, setAiJobEvent] = useState<AiJobEvent | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [lastProbe, setLastProbe] = useState<AiProbeResult | null>(null);
  const activeAiJobIdRef = useRef<string | null>(null);

  const [inspectorTab, setInspectorTab] = useState<InspectorTabId>("writing");
  const [aiDetectionsByTab, setAiDetectionsByTab] = useState<
    Record<string, { result: AiDetectionResult; analyzedText: string }>
  >({});
  const [aiDetectionRunning, setAiDetectionRunning] = useState(false);
  const [aiDetectionError, setAiDetectionError] = useState<string | null>(null);
  const [aiHighlightsEnabled, setAiHighlightsEnabled] = useState(true);
  const [aiGranularity, setAiGranularity] = useState<AiHighlightGranularity>("paragraph");
  const [aiFilter, setAiFilter] = useState<AiHighlightFilter>("all");
  const [activeSignalFocus, setActiveSignalFocus] = useState<ActiveSignalFocus | null>(null);
  const [scrollSignalReq, setScrollSignalReq] = useState<ScrollToSignalRequest | null>(null);
  const [analysisRuns, setAnalysisRuns] = useState<AnalysisRunRecord[]>([]);

  const [personalDictionary, setPersonalDictionary] = useState<PersonalDictionaryEntry[]>([]);
  const [ignoredRules, setIgnoredRules] = useState<IgnoredRuleEntry[]>([]);
  const [draftIgnoredByTab, setDraftIgnoredByTab] = useState<Record<string, string[]>>({});
  const [dismissedHashesByTab, setDismissedHashesByTab] = useState<Record<string, string[]>>({});
  const [writingUnderlinesEnabled, setWritingUnderlinesEnabled] = useState(true);
  const [activeWritingSuggestionId, setActiveWritingSuggestionId] = useState<string | null>(null);
  const [lastAppliedEdit, setLastAppliedEdit] = useState<LastAppliedEdit | null>(null);
  const [llmReviewsByTab, setLlmReviewsByTab] = useState<
    Record<string, { result: AcademicReviewResult; baseOffset: number }>
  >({});
  const [llmReviewRunning, setLlmReviewRunning] = useState(false);
  const [llmReviewError, setLlmReviewError] = useState<string | null>(null);
  const [wordSynonymsResult, setWordSynonymsResult] = useState<WordSynonymsResult | null>(null);
  const [wordSynonymsRunning, setWordSynonymsRunning] = useState(false);
  const [wordSynonymsError, setWordSynonymsError] = useState<string | null>(null);
  const [wordSynonymsSelectionSnapshot, setWordSynonymsSelectionSnapshot] = useState<{
    word: string;
    from: number;
    to: number;
    matchStart: number;
    matchEnd: number;
  } | null>(null);
  const [integrityVerifierResult, setIntegrityVerifierResult] =
    useState<VerifyIntegrityResponse | null>(null);
  const [integrityVerifierRunning, setIntegrityVerifierRunning] = useState(false);
  const [integrityVerifierError, setIntegrityVerifierError] = useState<string | null>(null);

  const [references, setReferences] = useState<ReferenceRecord[]>([]);
  const [referenceImportError, setReferenceImportError] = useState<string | null>(null);
  const [doiResultsByRefId, setDoiResultsByRefId] = useState<Record<string, VerifyDoiResult>>({});
  const [doiVerifyingRefId, setDoiVerifyingRefId] = useState<string | null>(null);
  const [doiError, setDoiError] = useState<string | null>(null);
  const [localSimilarityByTab, setLocalSimilarityByTab] = useState<
    Record<string, LocalSimilarityResult>
  >({});
  const [localSimilarityRunning, setLocalSimilarityRunning] = useState(false);
  const [localSimilarityError, setLocalSimilarityError] = useState<string | null>(null);

  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [tabs, setTabs] = useState<OpenTab[]>(() => [createBlankTab(prefs.locale)]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0]?.tabId ?? "tab-1");
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [selection, setSelection] = useState<EditorSelectionInfo>({
    text: "",
    words: 0,
    from: 0,
    to: 0,
  });

  const [searchQuery, setSearchQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState("");

  const titleInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorHandleRef = useRef<AcademicEditorHandle>(null);

  const t = getCatalog(prefs.locale);
  const activeTab = useMemo(
    () => tabs.find((tab) => tab.tabId === activeTabId) ?? tabs[0] ?? createBlankTab(prefs.locale),
    [activeTabId, prefs.locale, tabs],
  );
  // Adaptive 300ms debounce on large manuscripts (>= 4,000 chars) keeps typing at 60 FPS
  const debouncedAnalysisText = useAdaptiveDebouncedText(activeTab.contentText, 300, 4_000);
  const liveMetrics = useMemo(
    () => computeTextMetrics(debouncedAnalysisText),
    [debouncedAnalysisText],
  );

  const titleInputId = useId();
  const langSelectId = useId();
  const profileSelectId = useId();
  const fontSelectId = useId();
  const searchInputId = useId();
  const fileImportId = useId();

  const updatePrefs = useCallback((updater: (prev: UiPreferences) => UiPreferences) => {
    setPrefs((prev) => {
      const next = updater(prev);
      savePreferences(next);
      return next;
    });
  }, []);

  const patchActiveTab = useCallback(
    (updater: (tab: OpenTab) => OpenTab) => {
      setTabs((prev) => prev.map((tab) => (tab.tabId === activeTab.tabId ? updater(tab) : tab)));
    },
    [activeTab.tabId],
  );

  useEffect(() => {
    document.documentElement.lang = prefs.locale === "tr-TR" ? "tr" : "en";
  }, [prefs.locale]);

  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme;
    syncColorSchemeMeta(prefs.theme);
  }, [prefs.theme]);

  const loadWorkspace = useCallback(
    async (activeQuery: string) => {
      setLoadingDiag(true);
      setDiagError(null);
      try {
        const [diag, docs, ai, dict, refs] = await Promise.all([
          client.getAppDiagnostics(),
          activeQuery.trim() ? client.searchDocuments(activeQuery) : client.listDocuments(),
          client.getAiRuntimeStatus(false),
          client.listPersonalDictionary(),
          client.listReferences(),
        ]);
        setDiagnostics(diag);
        setDocuments(docs);
        setAiStatus(ai);
        setPersonalDictionary(dict);
        setReferences(refs);
      } catch (err) {
        setDiagError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoadingDiag(false);
      }
    },
    [client],
  );

  const loadVersions = useCallback(
    async (docId: string | null) => {
      if (!docId) {
        setVersions([]);
        return;
      }
      try {
        const list = await client.listDocumentVersions(docId);
        setVersions(list);
      } catch {
        setVersions([]);
      }
    },
    [client],
  );

  useEffect(() => {
    void loadWorkspace("");
  }, [loadWorkspace]);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | null = null;
    void client
      .onAiJobEvent((ev) => {
        if (!disposed) {
          setAiJobEvent(ev);
        }
      })
      .then((fn) => {
        if (disposed) {
          fn();
        } else {
          unlisten = fn;
        }
      });
    return () => {
      disposed = true;
      if (unlisten) unlisten();
    };
  }, [client]);

  const handleSetAiProfile = useCallback(
    async (profile: AiPerformanceProfile) => {
      setAiError(null);
      try {
        await client.setAiPerformanceProfile(profile);
        const updated = await client.getAiRuntimeStatus(false);
        setAiStatus(updated);
      } catch (err) {
        setAiError(err instanceof Error ? err.message : String(err));
      }
    },
    [client],
  );

  const handleStartAiWorker = useCallback(async () => {
    setAiBusy(true);
    setAiError(null);
    try {
      const updated = await client.startAiWorker();
      setAiStatus(updated);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
    } finally {
      setAiBusy(false);
    }
  }, [client]);

  const handleStopAiWorker = useCallback(async () => {
    setAiBusy(true);
    setAiError(null);
    try {
      await client.stopAiWorker();
      const updated = await client.getAiRuntimeStatus(false);
      setAiStatus(updated);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
    } finally {
      setAiBusy(false);
    }
  }, [client]);

  const handleUnloadAiModels = useCallback(async () => {
    setAiBusy(true);
    setAiError(null);
    try {
      await client.unloadAiModels(true);
      const updated = await client.getAiRuntimeStatus(false);
      setAiStatus(updated);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
    } finally {
      setAiBusy(false);
    }
  }, [client]);

  const handleRunAiProbe = useCallback(
    async (target: AiProbeTarget) => {
      const jobId = `probe-${target}-${Date.now()}`;
      activeAiJobIdRef.current = jobId;
      setAiBusy(true);
      setAiError(null);
      setAiJobEvent({
        jobId,
        state: "queued",
        message: `${target}...`,
        percent: 5,
      });
      try {
        const sample = activeTab.contentText.trim();
        const res = await client.runAiModelProbe({
          target,
          jobId,
          ...(sample.length >= 20 ? { text: sample.slice(0, 1200) } : {}),
        });
        setLastProbe(res);
        const updated = await client.getAiRuntimeStatus(false);
        setAiStatus(updated);
      } catch (err) {
        setAiError(err instanceof Error ? err.message : String(err));
      } finally {
        activeAiJobIdRef.current = null;
        setAiBusy(false);
      }
    },
    [activeTab.contentText, client],
  );

  const handleCancelAiJob = useCallback(async () => {
    try {
      await client.cancelAiJob(activeAiJobIdRef.current ?? undefined);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
    }
  }, [client]);

  const activeTabAnalysis = aiDetectionsByTab[activeTab.tabId] ?? null;
  const activeDetectionResult = activeTabAnalysis?.result ?? null;
  const activeDetectionStale = Boolean(
    activeTabAnalysis && activeTabAnalysis.analyzedText !== activeTab.contentText,
  );

  const loadAnalysisRuns = useCallback(
    async (docId: string | null) => {
      if (!docId) {
        setAnalysisRuns([]);
        return;
      }
      try {
        const runs = await client.listAnalysisRuns(docId);
        setAnalysisRuns(runs);
      } catch {
        setAnalysisRuns([]);
      }
    },
    [client],
  );

  const loadIgnoredRules = useCallback(
    async (docId: string | null) => {
      if (!docId) {
        setIgnoredRules([]);
        return;
      }
      try {
        const rows = await client.listIgnoredRules(docId);
        setIgnoredRules(rows);
      } catch {
        setIgnoredRules([]);
      }
    },
    [client],
  );

  const handleRunAiDetection = useCallback(async () => {
    const text = activeTab.contentText;
    if (!text.trim()) return;
    const jobId = `detect-${Date.now()}`;
    activeAiJobIdRef.current = jobId;
    setInspectorTab("ai");
    setAiDetectionRunning(true);
    setAiDetectionError(null);
    setAiJobEvent({
      jobId,
      state: "queued",
      message: t.aiDetector.heading,
      percent: 5,
    });
    try {
      const result = await client.runAiDetection({
        text,
        language: activeTab.language,
        ...(activeTab.docId ? { documentId: activeTab.docId } : {}),
        includeSentences: true,
        jobId,
      });
      setAiDetectionsByTab((prev) => ({
        ...prev,
        [activeTab.tabId]: { result, analyzedText: text },
      }));
      setActiveSignalFocus(null);
      setAiHighlightsEnabled(true);
      if (activeTab.docId) {
        await loadAnalysisRuns(activeTab.docId);
      }
      const updatedAi = await client.getAiRuntimeStatus(false);
      setAiStatus(updatedAi);
    } catch (err) {
      setAiDetectionError(err instanceof Error ? err.message : String(err));
    } finally {
      activeAiJobIdRef.current = null;
      setAiDetectionRunning(false);
    }
  }, [
    activeTab.contentText,
    activeTab.docId,
    activeTab.language,
    activeTab.tabId,
    client,
    loadAnalysisRuns,
    t.aiDetector.heading,
  ]);

  const handleFocusSignalFromPanel = useCallback((focus: ActiveSignalFocus) => {
    setActiveSignalFocus(focus);
    setScrollSignalReq({
      segmentIndex: focus.segmentIndex,
      sentenceIndex: focus.sentenceIndex ?? null,
      nonce: Date.now(),
    });
  }, []);

  const handleSignalClickFromEditor = useCallback(
    (focus: ActiveSignalFocus) => {
      setActiveSignalFocus(focus);
      setInspectorTab("ai");
      setFocusMode(false);
      updatePrefs((prev) => (prev.rightCollapsed ? { ...prev, rightCollapsed: false } : prev));
    },
    [updatePrefs],
  );

  const aiHighlightConfig: AiHighlightConfig = useMemo(
    () => ({
      result: activeDetectionResult,
      enabled: aiHighlightsEnabled,
      granularity: aiGranularity,
      filter: aiFilter,
      activeFocus: activeSignalFocus,
      labelNames: t.aiDetector.labels,
    }),
    [
      activeDetectionResult,
      activeSignalFocus,
      aiFilter,
      aiGranularity,
      aiHighlightsEnabled,
      t.aiDetector.labels,
    ],
  );

  useEffect(() => {
    void loadVersions(activeTab.docId);
    void loadAnalysisRuns(activeTab.docId);
    void loadIgnoredRules(activeTab.docId);
    setActiveSignalFocus(null);
    setActiveWritingSuggestionId(null);
    setLastAppliedEdit(null);
    setWordSynonymsResult(null);
    setWordSynonymsError(null);
    setIntegrityVerifierResult(null);
    setIntegrityVerifierError(null);
  }, [activeTab.docId, loadAnalysisRuns, loadIgnoredRules, loadVersions]);

  // Phase 7: Deterministic Writing Assistant + Merged Verified Local LLM Suggestions
  const activeDictionaryTermSet = useMemo(() => {
    const terms = new Set<string>();
    for (const item of personalDictionary) {
      if (item.language === activeTab.language) {
        terms.add(item.term);
      }
    }
    return terms;
  }, [activeTab.language, personalDictionary]);

  const activeIgnoredHashSet = useMemo(() => {
    const hashes = new Set<string>();
    for (const rule of ignoredRules) {
      hashes.add(rule.spanHash);
    }
    for (const h of draftIgnoredByTab[activeTab.tabId] ?? []) {
      hashes.add(h);
    }
    for (const h of dismissedHashesByTab[activeTab.tabId] ?? []) {
      hashes.add(h);
    }
    return hashes;
  }, [activeTab.tabId, dismissedHashesByTab, draftIgnoredByTab, ignoredRules]);

  const deterministicAnalysis = useMemo(
    () =>
      analyzeWritingDeterministic({
        text: debouncedAnalysisText,
        docLanguage: activeTab.language,
        uiLocale: prefs.locale,
        profile: activeTab.profile,
        personalDictionaryTerms: activeDictionaryTermSet,
        ignoredSpanHashes: activeIgnoredHashSet,
      }),
    [
      activeDictionaryTermSet,
      activeIgnoredHashSet,
      activeTab.language,
      activeTab.profile,
      debouncedAnalysisText,
      prefs.locale,
    ],
  );

  const activeLlmReview = llmReviewsByTab[activeTab.tabId] ?? null;
  const protectedEntities = useMemo(
    () => extractManuscriptProtectedEntities(debouncedAnalysisText, activeTab.language),
    [activeTab.language, debouncedAnalysisText],
  );
  const blockedLlmSuggestions = activeLlmReview?.result.blocked_suggestions ?? [];
  const rejectedPhantomCount = activeLlmReview?.result.rejected_phantom_count ?? 0;

  const writingSuggestions: WritingSuggestion[] = useMemo(() => {
    const merged: WritingSuggestion[] = [...deterministicAnalysis.suggestions];
    if (activeLlmReview) {
      for (const item of activeLlmReview.result.suggestions) {
        if (activeIgnoredHashSet.has(item.span_hash)) continue;
        // Re-locate verbatim substring in current text so edits never create misaligned LLM cards
        const expectedStart = activeLlmReview.baseOffset + item.start_char;
        let actualStart = -1;
        if (
          activeTab.contentText.slice(expectedStart, expectedStart + item.original.length) ===
          item.original
        ) {
          actualStart = expectedStart;
        } else {
          actualStart = activeTab.contentText.indexOf(item.original);
        }
        if (actualStart < 0) continue;

        const computedIntegrity =
          item.integrity ??
          evaluateIntegrityDeterministicClient({
            original: item.original,
            suggested: item.suggested,
            language: activeTab.language,
            uiLocale: prefs.locale,
            sourceText: activeTab.contentText,
          });

        merged.push({
          id: item.id,
          source: "local_llm",
          ruleCode: item.rule_code,
          spanHash: item.span_hash,
          category: "llm_academic",
          severity:
            computedIntegrity.status === "blocked"
              ? "error"
              : computedIntegrity.status === "warn" || item.validation_warning
                ? "warning"
                : "info",
          title: item.category.replace(/_/g, " "),
          originalText: item.original,
          suggestedText: item.suggested,
          startChar: actualStart,
          endChar: actualStart + item.original.length,
          explanation: item.explanation,
          validationWarning: item.validation_warning,
          integrity: computedIntegrity,
          canAddToDictionary: false,
        });
      }
      merged.sort((a, b) => a.startChar - b.startChar || a.endChar - b.endChar);
    }
    return merged;
  }, [
    activeIgnoredHashSet,
    activeLlmReview,
    activeTab.contentText,
    activeTab.language,
    deterministicAnalysis.suggestions,
    prefs.locale,
  ]);

  const writingHighlightConfig: WritingHighlightConfig = useMemo(
    () => ({
      suggestions: writingSuggestions,
      enabled: writingUnderlinesEnabled,
      activeSuggestionId: activeWritingSuggestionId,
    }),
    [activeWritingSuggestionId, writingSuggestions, writingUnderlinesEnabled],
  );

  const selectionContext = useMemo(() => {
    if (selection.words < 1 || selection.words > 4 || !selection.text) return null;
    return extractSelectionSentenceContext(activeTab.contentText, selection.text);
  }, [activeTab.contentText, selection.text, selection.words]);

  const handleFocusWritingSuggestion = useCallback((suggestion: WritingSuggestion) => {
    setActiveWritingSuggestionId(suggestion.id);
    editorHandleRef.current?.focusPlainRange(suggestion.startChar, suggestion.endChar);
  }, []);

  const handleWritingSuggestionClickFromEditor = useCallback(
    (suggestionId: string) => {
      setActiveWritingSuggestionId(suggestionId);
      setInspectorTab("writing");
      setFocusMode(false);
      updatePrefs((prev) => (prev.rightCollapsed ? { ...prev, rightCollapsed: false } : prev));
    },
    [updatePrefs],
  );

  const handleApplyWritingSuggestion = useCallback(
    (suggestion: WritingSuggestion) => {
      if (suggestion.suggestedText === null) return;
      // Mandatory Phase 8 Scientific Integrity Guard pre-apply lock
      const finalCheck =
        suggestion.integrity?.status === "blocked"
          ? suggestion.integrity
          : evaluateIntegrityDeterministicClient({
              original: suggestion.originalText,
              suggested: suggestion.suggestedText,
              language: activeTab.language,
              uiLocale: prefs.locale,
              sourceText: activeTab.contentText,
            });
      if (finalCheck.status === "blocked") {
        setLiveStatus(t.integrityGuard.blockedApplyToast);
        setInspectorTab("integrity");
        return;
      }
      const applied = editorHandleRef.current?.replacePlainRange(
        suggestion.startChar,
        suggestion.endChar,
        suggestion.originalText,
        suggestion.suggestedText,
      );
      if (applied) {
        setLastAppliedEdit({
          originalText: suggestion.originalText,
          suggestedText: suggestion.suggestedText,
        });
        setActiveWritingSuggestionId(null);
        setLiveStatus(t.writingAssistant.appliedStatus);
      }
    },
    [
      activeTab.contentText,
      activeTab.language,
      prefs.locale,
      t.integrityGuard.blockedApplyToast,
      t.writingAssistant.appliedStatus,
    ],
  );

  const handleUndoLastApply = useCallback(() => {
    if (editorHandleRef.current?.undo()) {
      setLastAppliedEdit(null);
      setLiveStatus(t.writingAssistant.undoneStatus);
    }
  }, [t.writingAssistant.undoneStatus]);

  const handleDismissWritingSuggestion = useCallback(
    (suggestion: WritingSuggestion) => {
      setDismissedHashesByTab((prev) => ({
        ...prev,
        [activeTab.tabId]: [...(prev[activeTab.tabId] ?? []), suggestion.spanHash],
      }));
      if (activeWritingSuggestionId === suggestion.id) {
        setActiveWritingSuggestionId(null);
      }
    },
    [activeTab.tabId, activeWritingSuggestionId],
  );

  const handleIgnoreWritingSuggestion = useCallback(
    async (suggestion: WritingSuggestion) => {
      if (activeTab.docId) {
        try {
          await client.addIgnoredRule({
            documentId: activeTab.docId,
            ruleCode: suggestion.ruleCode,
            spanHash: suggestion.spanHash,
          });
          await loadIgnoredRules(activeTab.docId);
          setLiveStatus(t.writingAssistant.ruleIgnoredStatus);
        } catch (err) {
          setEditorError(err instanceof Error ? err.message : String(err));
        }
      } else {
        setDraftIgnoredByTab((prev) => ({
          ...prev,
          [activeTab.tabId]: [...(prev[activeTab.tabId] ?? []), suggestion.spanHash],
        }));
        setLiveStatus(t.writingAssistant.ruleIgnoredStatus);
      }
    },
    [
      activeTab.docId,
      activeTab.tabId,
      client,
      loadIgnoredRules,
      t.writingAssistant.ruleIgnoredStatus,
    ],
  );

  const handleAddPersonalDictionaryTerm = useCallback(
    async (term: string) => {
      try {
        await client.addPersonalDictionaryTerm({
          term,
          language: activeTab.language,
          discipline: activeTab.profile,
        });
        const updated = await client.listPersonalDictionary();
        setPersonalDictionary(updated);
        setLiveStatus(`${t.writingAssistant.dictionaryAddedStatus} ${term}`);
      } catch (err) {
        setEditorError(err instanceof Error ? err.message : String(err));
      }
    },
    [activeTab.language, activeTab.profile, client, t.writingAssistant.dictionaryAddedStatus],
  );

  const handleRemovePersonalDictionaryTerm = useCallback(
    async (id: string) => {
      try {
        await client.removePersonalDictionaryTerm(id);
        const updated = await client.listPersonalDictionary();
        setPersonalDictionary(updated);
      } catch (err) {
        setEditorError(err instanceof Error ? err.message : String(err));
      }
    },
    [client],
  );

  const handleRestoreIgnoredRule = useCallback(
    async (id: string) => {
      try {
        await client.removeIgnoredRule(id);
        await loadIgnoredRules(activeTab.docId);
      } catch (err) {
        setEditorError(err instanceof Error ? err.message : String(err));
      }
    },
    [activeTab.docId, client, loadIgnoredRules],
  );

  const handleRunLlmAcademicReview = useCallback(async () => {
    const fullText = activeTab.contentText;
    if (!fullText.trim()) return;
    const targetExcerpt =
      selection.words >= 8 ? selection.text.slice(0, 3500) : fullText.slice(0, 3500);
    const baseOffset = Math.max(0, fullText.indexOf(targetExcerpt));
    const jobId = `review-${Date.now()}`;
    activeAiJobIdRef.current = jobId;
    setInspectorTab("writing");
    setLlmReviewRunning(true);
    setLlmReviewError(null);
    setAiJobEvent({
      jobId,
      state: "queued",
      message: t.writingAssistant.llmSectionHeading,
      percent: 5,
    });
    try {
      const result = await client.runAcademicReview({
        text: targetExcerpt,
        language: activeTab.language,
        profile: activeTab.profile,
        maxSuggestions: 5,
        jobId,
      });
      setLlmReviewsByTab((prev) => ({
        ...prev,
        [activeTab.tabId]: { result, baseOffset },
      }));
      const updatedAi = await client.getAiRuntimeStatus(false);
      setAiStatus(updatedAi);
    } catch (err) {
      setLlmReviewError(err instanceof Error ? err.message : String(err));
    } finally {
      activeAiJobIdRef.current = null;
      setLlmReviewRunning(false);
    }
  }, [
    activeTab.contentText,
    activeTab.language,
    activeTab.profile,
    activeTab.tabId,
    client,
    selection.text,
    selection.words,
    t.writingAssistant.llmSectionHeading,
  ]);

  const handleRunWordSynonyms = useCallback(async () => {
    if (!selection.text || selection.words < 1 || selection.words > 4) return;
    const ctx = extractSelectionSentenceContext(activeTab.contentText, selection.text);
    const sentence = ctx?.sentence || selection.text;
    const jobId = `syn-${Date.now()}`;
    activeAiJobIdRef.current = jobId;
    setWordSynonymsRunning(true);
    setWordSynonymsError(null);
    setWordSynonymsSelectionSnapshot({
      word: selection.text,
      from: selection.from,
      to: selection.to,
      matchStart: ctx?.matchStart ?? 0,
      matchEnd: ctx?.matchEnd ?? selection.text.length,
    });
    setAiJobEvent({
      jobId,
      state: "queued",
      message: t.writingAssistant.wordRecommenderHeading,
      percent: 10,
    });
    try {
      const res = await client.runWordSynonyms({
        word: selection.text,
        sentence,
        language: activeTab.language,
        profile: activeTab.profile,
        jobId,
      });
      setWordSynonymsResult(res);
      const updatedAi = await client.getAiRuntimeStatus(false);
      setAiStatus(updatedAi);
    } catch (err) {
      setWordSynonymsError(err instanceof Error ? err.message : String(err));
    } finally {
      activeAiJobIdRef.current = null;
      setWordSynonymsRunning(false);
    }
  }, [
    activeTab.contentText,
    activeTab.language,
    activeTab.profile,
    client,
    selection.from,
    selection.text,
    selection.to,
    selection.words,
    t.writingAssistant.wordRecommenderHeading,
  ]);

  const handleApplyWordRecommendation = useCallback(
    (replacement: string) => {
      const snap = wordSynonymsSelectionSnapshot;
      const targetWord = snap?.word ?? wordSynonymsResult?.word ?? selection.text;
      if (!targetWord) return;
      const guard = evaluateIntegrityDeterministicClient({
        original: targetWord,
        suggested: replacement,
        language: activeTab.language,
        uiLocale: prefs.locale,
        sourceText: activeTab.contentText,
      });
      if (guard.status === "blocked") {
        setLiveStatus(t.integrityGuard.blockedApplyToast);
        setInspectorTab("integrity");
        return;
      }
      let ok = false;
      if (snap && snap.to > snap.from) {
        ok = Boolean(
          editorHandleRef.current?.replacePmRange(snap.from, snap.to, targetWord, replacement),
        );
      }
      if (!ok && snap) {
        ok = Boolean(
          editorHandleRef.current?.replacePlainRange(
            snap.matchStart,
            snap.matchEnd,
            targetWord,
            replacement,
          ),
        );
      }
      if (ok) {
        setLastAppliedEdit({ originalText: targetWord, suggestedText: replacement });
        setWordSynonymsResult(null);
        setLiveStatus(t.writingAssistant.appliedStatus);
      }
    },
    [
      activeTab.contentText,
      activeTab.language,
      prefs.locale,
      selection.text,
      t.integrityGuard.blockedApplyToast,
      t.writingAssistant.appliedStatus,
      wordSynonymsResult?.word,
      wordSynonymsSelectionSnapshot,
    ],
  );

  const handleVerifyCandidateEdit = useCallback(
    async (original: string, suggested: string) => {
      const jobId = `guard-${Date.now()}`;
      activeAiJobIdRef.current = jobId;
      setIntegrityVerifierRunning(true);
      setIntegrityVerifierError(null);
      setAiJobEvent({
        jobId,
        state: "queued",
        message: t.integrityGuard.heading,
        percent: 15,
      });
      try {
        const res = await client.verifyScientificIntegrity({
          original,
          suggested,
          language: activeTab.language,
          useMinilm: client.isDesktopRuntime(),
          jobId,
        });
        setIntegrityVerifierResult(res);
        if (client.isDesktopRuntime()) {
          const updatedAi = await client.getAiRuntimeStatus(false);
          setAiStatus(updatedAi);
        }
      } catch (err) {
        setIntegrityVerifierError(err instanceof Error ? err.message : String(err));
      } finally {
        activeAiJobIdRef.current = null;
        setIntegrityVerifierRunning(false);
      }
    },
    [activeTab.language, client, t.integrityGuard.heading],
  );

  const handleImportReferencesFile = useCallback(
    async (file: File) => {
      setReferenceImportError(null);
      try {
        if (file.size > MAX_REFERENCE_FILE_BYTES) {
          throw new Error("Reference file exceeds 5 MB security limit.");
        }
        const raw =
          typeof file.text === "function"
            ? await file.text()
            : await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result ?? ""));
                reader.onerror = () => reject(reader.error ?? new Error("Failed to read file."));
                reader.readAsText(file, "utf-8");
              });
        const parsed = parseReferenceFile(file.name, raw);
        if (parsed.length === 0) {
          throw new Error("No valid references found in the selected file.");
        }
        await client.upsertReferencesBatch(parsed);
        const refreshed = await client.listReferences();
        setReferences(refreshed);
        setLiveStatus(`${parsed.length} ${t.citations.importSuccessSuffix}`);
      } catch (err) {
        setReferenceImportError(err instanceof Error ? err.message : String(err));
      }
    },
    [client, t.citations.importSuccessSuffix],
  );

  const handleDeleteReference = useCallback(
    async (id: string) => {
      setReferenceImportError(null);
      try {
        await client.deleteReference(id);
        const refreshed = await client.listReferences();
        setReferences(refreshed);
      } catch (err) {
        setReferenceImportError(err instanceof Error ? err.message : String(err));
      }
    },
    [client],
  );

  const handleVerifyDoi = useCallback(
    async (ref: ReferenceRecord, explicitConsent: boolean) => {
      if (!explicitConsent || !ref.doi) return;
      const jobId = `doi-${Date.now()}`;
      activeAiJobIdRef.current = jobId;
      setDoiVerifyingRefId(ref.id);
      setDoiError(null);
      try {
        const res = await client.verifyDoiMetadata({
          doi: ref.doi,
          referenceId: ref.id,
          explicitUserConsent: true,
          provider: "auto",
          jobId,
        });
        setDoiResultsByRefId((prev) => ({ ...prev, [ref.id]: res }));
        const refreshed = await client.listReferences();
        setReferences(refreshed);
      } catch (err) {
        setDoiError(err instanceof Error ? err.message : String(err));
      } finally {
        activeAiJobIdRef.current = null;
        setDoiVerifyingRefId(null);
      }
    },
    [client],
  );

  const handleRunLocalSimilarity = useCallback(async () => {
    const text = activeTab.contentText;
    if (!text.trim()) return;
    const jobId = `sim-${Date.now()}`;
    activeAiJobIdRef.current = jobId;
    setLocalSimilarityRunning(true);
    setLocalSimilarityError(null);
    setAiJobEvent({
      jobId,
      state: "queued",
      message: t.citations.similarityHeading,
      percent: 10,
    });
    try {
      const res = await client.runLocalSimilarity({
        activeText: text,
        activeTitle: activeTab.title || t.tabsBar.untitledTab,
        ...(activeTab.docId ? { activeDocumentId: activeTab.docId } : {}),
        jobId,
      });
      setLocalSimilarityByTab((prev) => ({ ...prev, [activeTab.tabId]: res }));
      if (client.isDesktopRuntime()) {
        const updatedAi = await client.getAiRuntimeStatus(false);
        setAiStatus(updatedAi);
      }
    } catch (err) {
      setLocalSimilarityError(err instanceof Error ? err.message : String(err));
    } finally {
      activeAiJobIdRef.current = null;
      setLocalSimilarityRunning(false);
    }
  }, [
    activeTab.contentText,
    activeTab.docId,
    activeTab.tabId,
    activeTab.title,
    client,
    t.citations.similarityHeading,
    t.tabsBar.untitledTab,
  ]);

  const handleInsertTextAtCursor = useCallback(
    (text: string) => {
      if (editorHandleRef.current?.insertTextAtCursor(text)) {
        setLiveStatus(t.citations.insertedToast);
      }
    },
    [t.citations.insertedToast],
  );

  const handleAppendBibliographyEntry = useCallback(
    (entryText: string, headingIfMissing: string | null) => {
      if (editorHandleRef.current?.appendBibliographyEntry(entryText, headingIfMissing)) {
        setLiveStatus(t.citations.insertedToast);
      }
    },
    [t.citations.insertedToast],
  );

  const handleFocusPlainRange = useCallback((startChar: number, endChar: number) => {
    editorHandleRef.current?.focusPlainRange(startChar, endChar);
  }, []);

  const openNewTab = useCallback(() => {
    const fresh = createBlankTab(prefs.locale);
    setTabs((prev) => [...prev, fresh]);
    setActiveTabId(fresh.tabId);
    setEditorError(null);
    window.setTimeout(() => titleInputRef.current?.focus(), 0);
  }, [prefs.locale]);

  const openDocumentInTab = useCallback((doc: DocumentSummary) => {
    setTabs((prev) => {
      const existing = prev.find((tab) => tab.docId === doc.id);
      if (existing) {
        setActiveTabId(existing.tabId);
        return prev;
      }
      const opened = docToTab(doc);
      // Replace a single pristine blank tab to keep the tab strip uncluttered
      if (prev.length === 1 && prev[0] && !prev[0].docId && !prev[0].dirty && !prev[0].title) {
        setActiveTabId(opened.tabId);
        return [opened];
      }
      setActiveTabId(opened.tabId);
      return [...prev, opened];
    });
    setEditorError(null);
  }, []);

  const closeTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        const remaining = prev.filter((tab) => tab.tabId !== tabId);
        if (remaining.length === 0) {
          const fresh = createBlankTab(prefs.locale);
          setActiveTabId(fresh.tabId);
          return [fresh];
        }
        if (tabId === activeTab.tabId) {
          const fallback = remaining[remaining.length - 1];
          if (fallback) setActiveTabId(fallback.tabId);
        }
        return remaining;
      });
    },
    [activeTab.tabId, prefs.locale],
  );

  const persistTab = useCallback(
    async (tab: OpenTab, options: { createSnapshot?: boolean; silent?: boolean } = {}) => {
      const trimmedTitle = tab.title.trim();
      if (!trimmedTitle) {
        if (!options.silent) {
          setEditorError(t.workspace.validationTitleRequired);
        }
        return null;
      }

      setSaving(true);
      if (!options.silent) setEditorError(null);
      try {
        const saved = tab.docId
          ? await client.updateDocument({
              id: tab.docId,
              title: trimmedTitle,
              language: tab.language,
              profile: tab.profile,
              contentText: tab.contentText,
              contentHtml: tab.contentHtml,
            })
          : await client.createDocument({
              title: trimmedTitle,
              language: tab.language,
              profile: tab.profile,
              contentText: tab.contentText,
              contentHtml: tab.contentHtml,
            });

        if (options.createSnapshot) {
          await client.saveDocumentVersion({
            documentId: saved.id,
            contentText: saved.contentText,
            contentHtml: saved.contentHtml,
            triggerReason: "manual",
          });
        }

        setTabs((prev) =>
          prev.map((item) =>
            item.tabId === tab.tabId
              ? {
                  ...item,
                  docId: saved.id,
                  title: saved.title,
                  dirty: false,
                  lastSavedAt: saved.updatedAt,
                }
              : item,
          ),
        );
        if (!options.silent) {
          setLiveStatus(t.workspace.statusSaved);
        }
        await Promise.all([loadWorkspace(searchQuery), loadVersions(saved.id)]);
        return saved;
      } catch (err) {
        setEditorError(err instanceof Error ? err.message : String(err));
        return null;
      } finally {
        setSaving(false);
      }
    },
    [
      client,
      loadVersions,
      loadWorkspace,
      searchQuery,
      t.workspace.statusSaved,
      t.workspace.validationTitleRequired,
    ],
  );

  // Debounced auto-save for persisted documents after 1.5s of idle editing
  useEffect(() => {
    if (!activeTab.docId || !activeTab.dirty || !activeTab.title.trim()) {
      return;
    }
    const timer = window.setTimeout(() => {
      void persistTab(activeTab, { createSnapshot: false, silent: true });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [activeTab, persistTab]);

  const handleTakeSnapshot = useCallback(async () => {
    if (!activeTab.docId) return;
    setEditorError(null);
    try {
      await persistTab(activeTab, { createSnapshot: true, silent: true });
      setLiveStatus(t.editor.snapshotSuccess);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : String(err));
    }
  }, [activeTab, persistTab, t.editor.snapshotSuccess]);

  const handleRestoreVersion = useCallback(
    async (versionId: string) => {
      if (!activeTab.docId) return;
      setEditorError(null);
      try {
        const restored = await client.restoreDocumentVersion(activeTab.docId, versionId);
        const restoredHtml = restored.contentHtml || plainTextToAcademicHtml(restored.contentText);
        setTabs((prev) =>
          prev.map((tab) =>
            tab.tabId === activeTab.tabId
              ? {
                  ...tab,
                  contentText: restored.contentText,
                  contentHtml: restoredHtml,
                  dirty: false,
                  revision: tab.revision + 1,
                  lastSavedAt: restored.updatedAt,
                }
              : tab,
          ),
        );
        setLiveStatus(t.editor.restoreSuccess);
        await Promise.all([loadWorkspace(searchQuery), loadVersions(restored.id)]);
      } catch (err) {
        setEditorError(err instanceof Error ? err.message : String(err));
      }
    },
    [
      activeTab.docId,
      activeTab.tabId,
      client,
      loadVersions,
      loadWorkspace,
      searchQuery,
      t.editor.restoreSuccess,
    ],
  );

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setEditorError(null);
    try {
      const imported = await importLocalDocument(file);
      const created = await client.createDocument({
        title: imported.title,
        language: prefs.locale,
        profile: "article",
        contentText: imported.contentText,
        contentHtml: imported.contentHtml,
      });
      await client.saveDocumentVersion({
        documentId: created.id,
        contentText: created.contentText,
        contentHtml: created.contentHtml,
        triggerReason: "import",
      });
      openDocumentInTab(created);
      setLiveStatus(t.editor.importSuccess);
      await Promise.all([loadWorkspace(searchQuery), loadVersions(created.id)]);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleExport = useCallback(
    async (format: "docx" | "md" | "txt") => {
      setEditorError(null);
      try {
        const filename = await exportDocumentFile(
          format,
          activeTab.title || t.tabsBar.untitledTab,
          activeTab.contentHtml,
          activeTab.contentText,
        );
        setLiveStatus(`${t.editor.exportSuccess} ${filename}`);
      } catch (err) {
        setEditorError(err instanceof Error ? err.message : String(err));
      }
    },
    [
      activeTab.contentHtml,
      activeTab.contentText,
      activeTab.title,
      t.editor.exportSuccess,
      t.tabsBar.untitledTab,
    ],
  );

  const handleDeleteDocument = async (id: string) => {
    try {
      await client.deleteDocument(id);
      const openMatch = tabs.find((tab) => tab.docId === id);
      if (openMatch) {
        closeTab(openMatch.tabId);
      }
      setLiveStatus(t.workspace.statusDeleted);
      await loadWorkspace(searchQuery);
    } catch (err) {
      setDiagError(err instanceof Error ? err.message : String(err));
    }
  };

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && key === "k") {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (mod && key === "s") {
        event.preventDefault();
        void persistTab(activeTab, { createSnapshot: true });
      } else if (mod && (key === "f" || key === "h") && !event.shiftKey) {
        event.preventDefault();
        setFindBarOpen(true);
      } else if (mod && key === "n" && !event.shiftKey) {
        event.preventDefault();
        openNewTab();
      } else if (mod && !event.shiftKey && event.key === "\\") {
        event.preventDefault();
        setFocusMode(false);
        updatePrefs((prev) => ({ ...prev, leftCollapsed: !prev.leftCollapsed }));
      } else if (mod && event.shiftKey && (event.key === "|" || event.key === "\\")) {
        event.preventDefault();
        setFocusMode(false);
        updatePrefs((prev) => ({ ...prev, rightCollapsed: !prev.rightCollapsed }));
      } else if (mod && event.shiftKey && key === "f") {
        event.preventDefault();
        setFocusMode((prev) => !prev);
      } else if (event.key === "Escape" && focusMode && !paletteOpen && !settingsOpen) {
        setFocusMode(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeTab, focusMode, openNewTab, paletteOpen, persistTab, settingsOpen, updatePrefs]);

  // Right panel pointer drag resize
  useEffect(() => {
    if (!isResizing) return;
    const onPointerMove = (event: PointerEvent) => {
      const nextWidth = clampRightPanelWidth(window.innerWidth - event.clientX);
      updatePrefs((prev) => ({ ...prev, rightWidth: nextWidth }));
    };
    const onPointerUp = () => setIsResizing(false);

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [isResizing, updatePrefs]);

  const handleResizerKeyDown = (event: ReactKeyboardEvent<HTMLHRElement>) => {
    const step = 16;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      updatePrefs((prev) => ({
        ...prev,
        rightWidth: clampRightPanelWidth(prev.rightWidth + step),
      }));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      updatePrefs((prev) => ({
        ...prev,
        rightWidth: clampRightPanelWidth(prev.rightWidth - step),
      }));
    } else if (event.key === "Home") {
      event.preventDefault();
      updatePrefs((prev) => ({ ...prev, rightWidth: RIGHT_PANEL_MIN_WIDTH }));
    } else if (event.key === "End") {
      event.preventDefault();
      updatePrefs((prev) => ({ ...prev, rightWidth: RIGHT_PANEL_MAX_WIDTH }));
    }
  };

  const handleSearchChange = async (value: string) => {
    setSearchQuery(value);
    try {
      const results = value.trim()
        ? await client.searchDocuments(value)
        : await client.listDocuments();
      setDocuments(results);
    } catch (err) {
      setDiagError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleResetLayout = useCallback(() => {
    updatePrefs((prev) => ({
      ...prev,
      leftCollapsed: DEFAULT_PREFERENCES.leftCollapsed,
      rightCollapsed: DEFAULT_PREFERENCES.rightCollapsed,
      rightWidth: DEFAULT_PREFERENCES.rightWidth,
    }));
    setFocusMode(false);
    setLiveStatus(t.settings.resetDone);
  }, [t.settings.resetDone, updatePrefs]);

  const paletteActions: PaletteAction[] = useMemo(
    () => [
      {
        id: "new-doc",
        label: t.commandPalette.commands.newDocument,
        shortcut: "Ctrl+N",
        keywords: "new yeni belge sekme",
        onSelect: openNewTab,
      },
      {
        id: "save-doc",
        label: t.commandPalette.commands.saveDocument,
        shortcut: "Ctrl+S",
        keywords: "save kaydet sürüm",
        onSelect: () => void persistTab(activeTab, { createSnapshot: true }),
      },
      {
        id: "find-doc",
        label: t.commandPalette.commands.openFind,
        shortcut: "Ctrl+F",
        keywords: "find replace bul değiştir ara",
        onSelect: () => setFindBarOpen(true),
      },
      {
        id: "import-doc",
        label: t.commandPalette.commands.importDocument,
        keywords: "import docx markdown txt içe aktar",
        onSelect: () => fileInputRef.current?.click(),
      },
      {
        id: "export-docx",
        label: t.commandPalette.commands.exportDocx,
        keywords: "export word docx dışa aktar",
        onSelect: () => void handleExport("docx"),
      },
      {
        id: "export-md",
        label: t.commandPalette.commands.exportMarkdown,
        keywords: "export markdown md dışa aktar",
        onSelect: () => void handleExport("md"),
      },
      {
        id: "run-ai-detection",
        label: t.commandPalette.commands.runAiDetection,
        keywords: "ai detect analiz dedektör gptzero",
        onSelect: () => {
          setInspectorTab("ai");
          setFocusMode(false);
          updatePrefs((p) => (p.rightCollapsed ? { ...p, rightCollapsed: false } : p));
          if (client.isDesktopRuntime() && activeTab.contentText.trim()) {
            void handleRunAiDetection();
          }
        },
      },
      {
        id: "toggle-ai-highlights",
        label: t.commandPalette.commands.toggleAiHighlights,
        keywords: "ai highlight vurgu renk aç kapat",
        onSelect: () => setAiHighlightsEnabled((prev) => !prev),
      },
      {
        id: "open-writing-assistant",
        label: t.commandPalette.commands.openWritingAssistant,
        keywords: "writing dil anlatım yazım grammarly öneri",
        onSelect: () => {
          setInspectorTab("writing");
          setFocusMode(false);
          updatePrefs((p) => (p.rightCollapsed ? { ...p, rightCollapsed: false } : p));
        },
      },
      {
        id: "toggle-writing-underlines",
        label: t.commandPalette.commands.toggleWritingHighlights,
        keywords: "underline yazım alt çizgi grammar aç kapat",
        onSelect: () => setWritingUnderlinesEnabled((prev) => !prev),
      },
      {
        id: "open-integrity-guard",
        label: t.commandPalette.commands.openIntegrityGuard,
        keywords: "integrity bütünlük bilimsel minilm koruma",
        onSelect: () => {
          setInspectorTab("integrity");
          setFocusMode(false);
          updatePrefs((p) => (p.rightCollapsed ? { ...p, rightCollapsed: false } : p));
        },
      },
      {
        id: "open-sources",
        label: t.commandPalette.commands.openSources,
        keywords:
          "sources kaynakça apa zotero bibtex ris doi similarity benzerlik ifade phrasebank",
        onSelect: () => {
          setInspectorTab("sources");
          setFocusMode(false);
          updatePrefs((p) => (p.rightCollapsed ? { ...p, rightCollapsed: false } : p));
        },
      },
      {
        id: "run-llm-academic-review",
        label: t.commandPalette.commands.runLocalAcademicReview,
        keywords: "qwen llm akademik inceleme öneri",
        onSelect: () => {
          setInspectorTab("writing");
          setFocusMode(false);
          updatePrefs((p) => (p.rightCollapsed ? { ...p, rightCollapsed: false } : p));
          if (client.isDesktopRuntime() && activeTab.contentText.trim()) {
            void handleRunLlmAcademicReview();
          }
        },
      },
      {
        id: "theme-emerald",
        label: t.commandPalette.commands.themeEmerald,
        keywords: "theme tema light emerald açık",
        onSelect: () => updatePrefs((p) => ({ ...p, theme: "emerald-desk" })),
      },
      {
        id: "theme-obsidian",
        label: t.commandPalette.commands.themeObsidian,
        keywords: "theme tema dark obsidian koyu",
        onSelect: () => updatePrefs((p) => ({ ...p, theme: "obsidian-slate" })),
      },
      {
        id: "theme-paper",
        label: t.commandPalette.commands.themePaper,
        keywords: "theme tema paper kağıt akademik",
        onSelect: () => updatePrefs((p) => ({ ...p, theme: "scholarly-paper" })),
      },
      {
        id: "font-academic",
        label: t.commandPalette.commands.fontAcademic,
        keywords: "font serif source",
        onSelect: () => updatePrefs((p) => ({ ...p, fontProfile: "academic" })),
      },
      {
        id: "font-thesis",
        label: t.commandPalette.commands.fontThesis,
        keywords: "font thesis tez times roman tinos",
        onSelect: () => updatePrefs((p) => ({ ...p, fontProfile: "thesis" })),
      },
      {
        id: "font-ui",
        label: t.commandPalette.commands.fontUi,
        keywords: "font sans inter",
        onSelect: () => updatePrefs((p) => ({ ...p, fontProfile: "ui" })),
      },
      {
        id: "locale-tr",
        label: t.commandPalette.commands.localeTr,
        keywords: "language dil türkçe tr",
        onSelect: () => updatePrefs((p) => ({ ...p, locale: "tr-TR" })),
      },
      {
        id: "locale-en",
        label: t.commandPalette.commands.localeEn,
        keywords: "language dil english en",
        onSelect: () => updatePrefs((p) => ({ ...p, locale: "en-US" })),
      },
      {
        id: "toggle-left",
        label: t.commandPalette.commands.toggleLeft,
        shortcut: "Ctrl+\\",
        keywords: "sidebar left sol panel",
        onSelect: () => {
          setFocusMode(false);
          updatePrefs((p) => ({ ...p, leftCollapsed: !p.leftCollapsed }));
        },
      },
      {
        id: "toggle-right",
        label: t.commandPalette.commands.toggleRight,
        shortcut: "Ctrl+Shift+\\",
        keywords: "inspector right sağ panel",
        onSelect: () => {
          setFocusMode(false);
          updatePrefs((p) => ({ ...p, rightCollapsed: !p.rightCollapsed }));
        },
      },
      {
        id: "toggle-focus",
        label: t.commandPalette.commands.toggleFocus,
        shortcut: "Ctrl+Shift+F",
        keywords: "focus odak tam ekran",
        onSelect: () => setFocusMode((prev) => !prev),
      },
      {
        id: "open-settings",
        label: t.commandPalette.commands.openSettings,
        keywords: "settings ayarlar tercih",
        onSelect: () => setSettingsOpen(true),
      },
      {
        id: "refresh-diag",
        label: t.commandPalette.commands.refreshDiagnostics,
        keywords: "diagnostics sistem yenile sqlite",
        onSelect: () => void loadWorkspace(searchQuery),
      },
    ],
    [
      activeTab,
      client,
      handleExport,
      handleRunAiDetection,
      handleRunLlmAcademicReview,
      loadWorkspace,
      openNewTab,
      persistTab,
      searchQuery,
      t.commandPalette.commands,
      updatePrefs,
    ],
  );

  const showLeftPanel = !focusMode;
  const showRightPanel = !focusMode && !prefs.rightCollapsed;
  const runtimeShort =
    diagnostics?.runtime === "tauri-desktop"
      ? t.runtimeLabels.tauriShort
      : t.runtimeLabels.browserShort;

  const saveIndicatorText = saving
    ? t.editor.autosaveSaving
    : activeTab.lastSavedAt && !activeTab.dirty
      ? `${t.editor.autosaveSavedAt} ${formatClock(activeTab.lastSavedAt, prefs.locale)}`
      : activeTab.dirty || !activeTab.docId
        ? t.editor.unsavedChanges
        : t.editor.autosaveIdle;

  return (
    <TooltipProvider>
      <div
        className="flex h-screen flex-col overflow-hidden"
        style={{ backgroundColor: "var(--bg-app)", color: "var(--text-primary)" }}
      >
        <a
          href="#main-editor"
          className="visually-hidden fixed left-2 top-2 z-50 rounded px-3 py-2 text-xs font-medium"
          style={{
            backgroundColor: "var(--brand-primary)",
            color: "var(--brand-on-primary)",
          }}
        >
          {t.skipToMain}
        </a>

        <div role="status" aria-live="polite" className="visually-hidden">
          {liveStatus}
        </div>

        {/* Hidden local document importer */}
        <label htmlFor={fileImportId} className="visually-hidden">
          {t.sidebar.importFile}
        </label>
        <input
          ref={fileInputRef}
          id={fileImportId}
          type="file"
          accept=".docx,.md,.markdown,.txt"
          className="visually-hidden"
          onChange={(e) => void handleImportFile(e)}
        />

        {/* Top Desktop Bar (44px) */}
        <header
          className="flex h-11 shrink-0 items-center justify-between gap-2 border-b px-3"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <Tooltip content={t.topbar.toggleLeftPanel} shortcut="Ctrl+\">
              <Button
                variant="ghost"
                size="icon"
                aria-label={t.topbar.toggleLeftPanel}
                aria-expanded={!prefs.leftCollapsed && !focusMode}
                onClick={() => {
                  setFocusMode(false);
                  updatePrefs((p) => ({ ...p, leftCollapsed: !p.leftCollapsed }));
                }}
              >
                <PanelLeft size={16} aria-hidden="true" />
              </Button>
            </Tooltip>

            <div
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-xs font-bold"
              style={{
                backgroundColor: "var(--brand-primary)",
                color: "var(--brand-on-primary)",
              }}
              aria-hidden="true"
            >
              A
            </div>

            <div className="flex min-w-0 items-center gap-2">
              <h1 className="m-0 truncate text-sm font-semibold tracking-tight">{BRAND.name}</h1>
              <Badge variant="brand" className="hidden sm:inline-flex">
                {t.phaseBadge}
              </Badge>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Tooltip content={t.topbar.commandPaletteButton} shortcut="Ctrl+K">
              <Button
                variant="secondary"
                size="sm"
                aria-label={t.topbar.commandPaletteButton}
                onClick={() => setPaletteOpen(true)}
              >
                <Command size={13} aria-hidden="true" />
                <span className="hidden md:inline">{t.topbar.commandPaletteHint}</span>
                <kbd
                  className="rounded border px-1 text-[10px] tabular-nums"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  Ctrl+K
                </kbd>
              </Button>
            </Tooltip>

            <Tooltip
              content={focusMode ? t.topbar.focusModeExit : t.topbar.focusModeEnter}
              shortcut="Ctrl+Shift+F"
            >
              <Button
                variant={focusMode ? "primary" : "ghost"}
                size="icon"
                aria-label={focusMode ? t.topbar.focusModeExit : t.topbar.focusModeEnter}
                aria-pressed={focusMode}
                onClick={() => setFocusMode((prev) => !prev)}
              >
                {focusMode ? (
                  <Minimize2 size={15} aria-hidden="true" />
                ) : (
                  <Maximize2 size={15} aria-hidden="true" />
                )}
              </Button>
            </Tooltip>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={t.topbar.menuButton}>
                  <SlidersHorizontal size={15} aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{t.topbar.menuThemeGroup}</DropdownMenuLabel>
                {(
                  [
                    ["emerald-desk", t.themes.emeraldDesk],
                    ["obsidian-slate", t.themes.obsidianSlate],
                    ["scholarly-paper", t.themes.scholarlyPaper],
                  ] as const
                ).map(([themeId, label]) => (
                  <DropdownMenuItem
                    key={themeId}
                    icon={<Palette size={13} />}
                    onSelect={() => updatePrefs((p) => ({ ...p, theme: themeId as ThemeId }))}
                  >
                    {prefs.theme === themeId ? `• ${label}` : label}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuLabel>{t.topbar.menuLanguageGroup}</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => updatePrefs((p) => ({ ...p, locale: "tr-TR" }))}>
                  {prefs.locale === "tr-TR" ? "• Türkçe (tr-TR)" : "Türkçe (tr-TR)"}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => updatePrefs((p) => ({ ...p, locale: "en-US" }))}>
                  {prefs.locale === "en-US" ? "• English (en-US)" : "English (en-US)"}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  icon={<Settings size={13} />}
                  onSelect={() => setSettingsOpen(true)}
                >
                  {t.topbar.menuSettings}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Tooltip content={t.topbar.toggleRightPanel} shortcut="Ctrl+Shift+\">
              <Button
                variant="ghost"
                size="icon"
                aria-label={t.topbar.toggleRightPanel}
                aria-expanded={showRightPanel}
                onClick={() => {
                  setFocusMode(false);
                  updatePrefs((p) => ({ ...p, rightCollapsed: !p.rightCollapsed }));
                }}
              >
                <PanelRight size={16} aria-hidden="true" />
              </Button>
            </Tooltip>
          </div>
        </header>

        {/* Main 3-Panel Body */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Left Navigation Sidebar */}
          {showLeftPanel && (
            <nav
              aria-label={t.sidebar.navLabel}
              className="flex shrink-0 flex-col border-r"
              style={{
                width: prefs.leftCollapsed ? "52px" : "248px",
                backgroundColor: "var(--bg-panel)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {prefs.leftCollapsed ? (
                <div className="flex flex-1 flex-col items-center justify-between py-3">
                  <div className="flex flex-col items-center gap-2">
                    <Tooltip content={t.sidebar.newDocument} side="right">
                      <Button
                        variant="primary"
                        size="icon"
                        aria-label={t.sidebar.newDocument}
                        onClick={openNewTab}
                      >
                        <FilePlus2 size={16} aria-hidden="true" />
                      </Button>
                    </Tooltip>
                    <Tooltip content={t.sidebar.importFile} side="right">
                      <Button
                        variant="secondary"
                        size="icon"
                        aria-label={t.sidebar.importFile}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload size={15} aria-hidden="true" />
                      </Button>
                    </Tooltip>
                  </div>
                  <Tooltip content={t.sidebar.settings} side="right">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t.sidebar.settings}
                      onClick={() => setSettingsOpen(true)}
                    >
                      <Settings size={16} aria-hidden="true" />
                    </Button>
                  </Tooltip>
                </div>
              ) : (
                <>
                  <div
                    className="space-y-2 border-b p-3"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <Button
                      variant="primary"
                      size="sm"
                      className="w-full justify-center"
                      onClick={openNewTab}
                    >
                      <FilePlus2 size={14} aria-hidden="true" />
                      {t.sidebar.newDocument}
                    </Button>

                    <Button
                      variant="secondary"
                      size="sm"
                      className="w-full justify-center"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload size={13} aria-hidden="true" />
                      {t.sidebar.importFile}
                    </Button>

                    <div>
                      <label htmlFor={searchInputId} className="visually-hidden">
                        {t.sidebar.searchLabel}
                      </label>
                      <div className="relative">
                        <Search
                          size={13}
                          aria-hidden="true"
                          className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2"
                          style={{ color: "var(--text-secondary)" }}
                        />
                        <input
                          id={searchInputId}
                          type="search"
                          value={searchQuery}
                          onChange={(e) => void handleSearchChange(e.target.value)}
                          placeholder={t.sidebar.searchPlaceholder}
                          className="min-h-8 w-full rounded-md border py-1 pl-8 pr-7 text-xs"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            aria-label={t.sidebar.clearSearch}
                            onClick={() => void handleSearchChange("")}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 cursor-pointer"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            <X size={13} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span
                        className="text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {t.sidebar.recentDocuments}
                      </span>
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
                        style={{
                          backgroundColor: "var(--bg-accent-soft)",
                          color: "var(--text-accent)",
                        }}
                      >
                        {documents.length}
                      </span>
                    </div>

                    {documents.length === 0 ? (
                      <EmptyState
                        icon={<FileText size={18} />}
                        title={
                          searchQuery.trim() ? t.sidebar.emptySearchTitle : t.sidebar.emptyTitle
                        }
                        description={
                          searchQuery.trim()
                            ? t.sidebar.emptySearchDescription
                            : t.sidebar.emptyDescription
                        }
                      />
                    ) : (
                      <ul className="m-0 list-none space-y-1.5 p-0">
                        {documents.map((doc) => {
                          const isSelected = activeTab.docId === doc.id;
                          return (
                            <li
                              key={doc.id}
                              className="group flex items-start justify-between gap-1 rounded-md border p-2"
                              style={{
                                borderColor: isSelected
                                  ? "var(--brand-primary)"
                                  : "var(--border-subtle)",
                                backgroundColor: isSelected
                                  ? "var(--bg-accent-soft)"
                                  : "var(--bg-surface)",
                              }}
                            >
                              <button
                                type="button"
                                onClick={() => openDocumentInTab(doc)}
                                className="min-w-0 flex-1 text-left cursor-pointer bg-transparent border-0 p-0"
                                style={{ color: "var(--text-primary)" }}
                              >
                                <div className="truncate text-xs font-semibold">{doc.title}</div>
                                <div
                                  className="mt-0.5 text-[11px]"
                                  style={{ color: "var(--text-secondary)" }}
                                >
                                  {doc.language} •{" "}
                                  <span className="tabular-nums">{doc.wordCount}</span>{" "}
                                  {t.sidebar.wordsUnit}
                                </div>
                              </button>
                              <button
                                type="button"
                                aria-label={`${t.sidebar.deleteDocument}: ${doc.title}`}
                                onClick={() => void handleDeleteDocument(doc.id)}
                                className="inline-flex min-h-7 min-w-7 shrink-0 items-center justify-center rounded border-0 bg-transparent p-1 cursor-pointer"
                                style={{ color: "var(--error-text)" }}
                              >
                                <Trash2 size={13} aria-hidden="true" />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  <div className="border-t p-2.5" style={{ borderColor: "var(--border-subtle)" }}>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full justify-start"
                      onClick={() => setSettingsOpen(true)}
                    >
                      <Settings size={14} aria-hidden="true" />
                      {t.sidebar.settings}
                    </Button>
                  </div>
                </>
              )}
            </nav>
          )}

          {/* Center Academic Tiptap Editor Area */}
          <main
            id="main-editor"
            tabIndex={-1}
            className="flex min-w-0 flex-1 flex-col overflow-hidden"
            style={{ backgroundColor: "var(--bg-app)" }}
          >
            {/* Multi-Document Tabs Strip */}
            <div
              role="tablist"
              aria-label={t.tabsBar.regionLabel}
              className="flex shrink-0 items-center gap-1 overflow-x-auto border-b px-2 pt-1.5"
              style={{
                backgroundColor: "var(--bg-panel)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {tabs.map((tab) => {
                const isActive = tab.tabId === activeTab.tabId;
                const displayTitle = tab.title.trim() || t.tabsBar.untitledTab;
                return (
                  <div
                    key={tab.tabId}
                    className="flex max-w-52 shrink-0 items-center gap-1 rounded-t-md border border-b-0 px-2.5 py-1 text-xs"
                    style={{
                      backgroundColor: isActive ? "var(--bg-surface)" : "var(--bg-subtle)",
                      borderColor: isActive ? "var(--border-strong)" : "var(--border-subtle)",
                      color: isActive ? "var(--text-primary)" : "var(--text-secondary)",
                    }}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveTabId(tab.tabId)}
                      className="min-w-0 truncate border-0 bg-transparent p-0 text-left text-xs font-medium cursor-pointer"
                      style={{ color: "inherit" }}
                    >
                      {displayTitle}
                      {tab.dirty ? " •" : ""}
                    </button>
                    <button
                      type="button"
                      aria-label={`${t.tabsBar.closeTabLabel}: ${displayTitle}`}
                      onClick={() => closeTab(tab.tabId)}
                      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border-0 bg-transparent p-0 cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <X size={12} aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
              <Tooltip content={t.tabsBar.newTabLabel} shortcut="Ctrl+N">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t.tabsBar.newTabLabel}
                  onClick={openNewTab}
                >
                  <Plus size={14} aria-hidden="true" />
                </Button>
              </Tooltip>
            </div>

            {/* Compact Document Metadata & Save/Export Bar */}
            <div
              className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={activeTab.docId ? "brand" : "neutral"}>
                  {activeTab.docId ? t.workspace.viewingSavedBadge : t.workspace.draftBadge}
                </Badge>

                <label htmlFor={langSelectId} className="visually-hidden">
                  {t.workspace.languageLabel}
                </label>
                <select
                  id={langSelectId}
                  value={activeTab.language}
                  onChange={(e) =>
                    patchActiveTab((tab) => ({
                      ...tab,
                      language: e.target.value as AppLocale,
                      dirty: true,
                    }))
                  }
                  className="min-h-8 rounded border px-2 text-xs"
                  style={{
                    backgroundColor: "var(--bg-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <option value="tr-TR">Türkçe (tr-TR)</option>
                  <option value="en-US">English (en-US)</option>
                </select>

                <label htmlFor={profileSelectId} className="visually-hidden">
                  {t.workspace.profileLabel}
                </label>
                <select
                  id={profileSelectId}
                  value={activeTab.profile}
                  onChange={(e) =>
                    patchActiveTab((tab) => ({
                      ...tab,
                      profile: e.target.value as DocumentProfile,
                      dirty: true,
                    }))
                  }
                  className="min-h-8 rounded border px-2 text-xs"
                  style={{
                    backgroundColor: "var(--bg-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <option value="article">{t.workspace.profiles.article}</option>
                  <option value="thesis">{t.workspace.profiles.thesis}</option>
                  <option value="proposal">{t.workspace.profiles.proposal}</option>
                </select>

                <label htmlFor={fontSelectId} className="visually-hidden">
                  {t.fonts.label}
                </label>
                <select
                  id={fontSelectId}
                  value={prefs.fontProfile}
                  onChange={(e) =>
                    updatePrefs((p) => ({ ...p, fontProfile: e.target.value as FontProfile }))
                  }
                  className="min-h-8 rounded border px-2 text-xs"
                  style={{
                    backgroundColor: "var(--bg-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <option value="academic">{t.fonts.academic}</option>
                  <option value="thesis">{t.fonts.thesis}</option>
                  <option value="ui">{t.fonts.ui}</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="secondary" size="sm">
                      <Download size={13} aria-hidden="true" />
                      {t.editor.exportButton}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => void handleExport("docx")}>
                      {t.editor.exportDocx}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => void handleExport("md")}>
                      {t.editor.exportMarkdown}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => void handleExport("txt")}>
                      {t.editor.exportTxt}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <Button
                  variant="primary"
                  size="sm"
                  disabled={saving}
                  onClick={() => void persistTab(activeTab, { createSnapshot: true })}
                >
                  <Save size={13} aria-hidden="true" />
                  {saving ? t.workspace.savingButton : t.workspace.saveButton}
                </Button>
              </div>
            </div>

            {/* Paper-Centered Tiptap Canvas */}
            <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
              <div
                className="mx-auto flex max-w-3xl flex-col rounded-lg border p-6 sm:p-8"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {editorError && (
                  <div className="mb-4">
                    <ErrorAlert title={t.diagnostics.errorTitle} message={editorError} />
                  </div>
                )}

                <label htmlFor={titleInputId} className="visually-hidden">
                  {t.workspace.titleLabel}
                </label>
                <input
                  ref={titleInputRef}
                  id={titleInputId}
                  type="text"
                  value={activeTab.title}
                  onChange={(e) => {
                    setEditorError(null);
                    patchActiveTab((tab) => ({
                      ...tab,
                      title: e.target.value,
                      dirty: true,
                    }));
                  }}
                  placeholder={t.workspace.titlePlaceholder}
                  maxLength={200}
                  aria-invalid={editorError ? "true" : undefined}
                  className={`mb-4 w-full border-0 border-b bg-transparent pb-3 text-2xl font-semibold tracking-tight outline-none ${FONT_CLASS_MAP[prefs.fontProfile]}`}
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />

                <AcademicEditor
                  editorRef={editorHandleRef}
                  documentKey={`${activeTab.tabId}:${activeTab.revision}`}
                  initialHtml={activeTab.contentHtml}
                  fontClassName={FONT_CLASS_MAP[prefs.fontProfile]}
                  placeholder={t.workspace.contentPlaceholder}
                  findBarOpen={findBarOpen}
                  onFindBarOpenChange={setFindBarOpen}
                  onContentChange={({ html, text }) => {
                    patchActiveTab((tab) => ({
                      ...tab,
                      contentHtml: html,
                      contentText: text,
                      dirty: true,
                    }));
                  }}
                  onSelectionChange={setSelection}
                  aiHighlightConfig={aiHighlightConfig}
                  writingHighlightConfig={writingHighlightConfig}
                  scrollToSignalRequest={scrollSignalReq}
                  onSignalClick={handleSignalClickFromEditor}
                  onWritingSuggestionClick={handleWritingSuggestionClickFromEditor}
                  t={t}
                />
              </div>
            </div>
          </main>

          {/* Resizable Right Inspection Panel */}
          {showRightPanel && (
            <>
              <hr
                tabIndex={0}
                aria-orientation="vertical"
                aria-label={t.inspector.resizeHandleLabel}
                aria-valuemin={RIGHT_PANEL_MIN_WIDTH}
                aria-valuemax={RIGHT_PANEL_MAX_WIDTH}
                aria-valuenow={prefs.rightWidth}
                data-resizing={isResizing ? "true" : "false"}
                onPointerDown={(e) => {
                  e.preventDefault();
                  setIsResizing(true);
                }}
                onKeyDown={handleResizerKeyDown}
                className="panel-resizer m-0 h-full shrink-0 border-0"
              />
              <RightInspectorPanel
                width={prefs.rightWidth}
                activeTab={inspectorTab}
                onActiveTabChange={setInspectorTab}
                documentTitle={activeTab.title}
                contentText={debouncedAnalysisText}
                metrics={liveMetrics}
                selection={selection}
                activeDocId={activeTab.docId}
                docLanguage={activeTab.language}
                docProfile={activeTab.profile}
                versions={versions}
                onTakeSnapshot={() => void handleTakeSnapshot()}
                onRestoreVersion={(versionId) => void handleRestoreVersion(versionId)}
                diagnostics={diagnostics}
                loadingDiag={loadingDiag}
                diagError={diagError}
                onRefreshDiagnostics={() => void loadWorkspace(searchQuery)}
                isDesktopRuntime={client.isDesktopRuntime()}
                aiStatus={aiStatus}
                aiBusy={
                  aiBusy ||
                  aiDetectionRunning ||
                  llmReviewRunning ||
                  wordSynonymsRunning ||
                  integrityVerifierRunning ||
                  localSimilarityRunning ||
                  doiVerifyingRefId !== null
                }
                aiJobEvent={aiJobEvent}
                aiError={aiError}
                lastProbe={lastProbe}
                onSetAiProfile={(profile) => void handleSetAiProfile(profile)}
                onStartAiWorker={() => void handleStartAiWorker()}
                onStopAiWorker={() => void handleStopAiWorker()}
                onUnloadAiModels={() => void handleUnloadAiModels()}
                onRunAiProbe={(target) => void handleRunAiProbe(target)}
                onCancelAiJob={() => void handleCancelAiJob()}
                aiDetectionResult={activeDetectionResult}
                aiDetectionStale={activeDetectionStale}
                aiDetectionRunning={aiDetectionRunning}
                aiDetectionError={aiDetectionError}
                aiHighlightsEnabled={aiHighlightsEnabled}
                aiGranularity={aiGranularity}
                aiFilter={aiFilter}
                activeSignalFocus={activeSignalFocus}
                analysisRuns={analysisRuns}
                onRunAiDetection={() => void handleRunAiDetection()}
                onToggleAiHighlights={() => setAiHighlightsEnabled((prev) => !prev)}
                onAiGranularityChange={setAiGranularity}
                onAiFilterChange={setAiFilter}
                onFocusSignal={handleFocusSignalFromPanel}
                onExportAiReportSuccess={(filename) =>
                  setLiveStatus(`${t.aiDetector.exportSuccess} ${filename}`)
                }
                writingSuggestions={writingSuggestions}
                readability={deterministicAnalysis.readability}
                writingUnderlinesEnabled={writingUnderlinesEnabled}
                activeWritingSuggestionId={activeWritingSuggestionId}
                lastAppliedEdit={lastAppliedEdit}
                personalDictionary={personalDictionary}
                ignoredRules={ignoredRules}
                selectionSentence={selectionContext?.sentence ?? null}
                llmReviewResult={activeLlmReview?.result ?? null}
                llmReviewRunning={llmReviewRunning}
                llmReviewError={llmReviewError}
                wordSynonymsResult={wordSynonymsResult}
                wordSynonymsRunning={wordSynonymsRunning}
                wordSynonymsError={wordSynonymsError}
                onToggleWritingUnderlines={() => setWritingUnderlinesEnabled((prev) => !prev)}
                onFocusWritingSuggestion={handleFocusWritingSuggestion}
                onApplyWritingSuggestion={handleApplyWritingSuggestion}
                onUndoLastApply={handleUndoLastApply}
                onClearUndoBanner={() => setLastAppliedEdit(null)}
                onDismissWritingSuggestion={handleDismissWritingSuggestion}
                onIgnoreWritingSuggestion={(s) => void handleIgnoreWritingSuggestion(s)}
                onAddPersonalDictionaryTerm={(term) => void handleAddPersonalDictionaryTerm(term)}
                onRemovePersonalDictionaryTerm={(id) => void handleRemovePersonalDictionaryTerm(id)}
                onRestoreIgnoredRule={(id) => void handleRestoreIgnoredRule(id)}
                onRunLlmAcademicReview={() => void handleRunLlmAcademicReview()}
                onRunWordSynonyms={() => void handleRunWordSynonyms()}
                onApplyWordRecommendation={handleApplyWordRecommendation}
                protectedEntities={protectedEntities}
                blockedLlmSuggestions={blockedLlmSuggestions}
                rejectedPhantomCount={rejectedPhantomCount}
                integrityVerifierResult={integrityVerifierResult}
                integrityVerifierRunning={integrityVerifierRunning}
                integrityVerifierError={integrityVerifierError}
                onVerifyCandidateEdit={(orig, sugg) => void handleVerifyCandidateEdit(orig, sugg)}
                references={references}
                doiResultsByRefId={doiResultsByRefId}
                doiVerifyingRefId={doiVerifyingRefId}
                doiError={doiError}
                referenceImportError={referenceImportError}
                localSimilarityResult={localSimilarityByTab[activeTab.tabId] ?? null}
                localSimilarityRunning={localSimilarityRunning}
                localSimilarityError={localSimilarityError}
                onImportReferencesFile={(file) => void handleImportReferencesFile(file)}
                onDeleteReference={(id) => void handleDeleteReference(id)}
                onVerifyDoi={(ref, consent) => void handleVerifyDoi(ref, consent)}
                onInsertTextAtCursor={handleInsertTextAtCursor}
                onAppendBibliographyEntry={handleAppendBibliographyEntry}
                onFocusPlainRange={handleFocusPlainRange}
                onRunLocalSimilarity={() => void handleRunLocalSimilarity()}
                theme={prefs.theme}
                onThemeChange={(nextTheme) => updatePrefs((p) => ({ ...p, theme: nextTheme }))}
                t={t}
              />
            </>
          )}
        </div>

        {/* Bottom Status Bar (28px) */}
        <footer
          className="flex h-7 shrink-0 items-center justify-between gap-3 border-t px-3 text-[11px]"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <div className="flex items-center gap-3 overflow-hidden">
            <span>
              {t.metrics.words}:{" "}
              <strong className="tabular-nums" style={{ color: "var(--text-primary)" }}>
                {liveMetrics.words}
              </strong>
            </span>
            <span>
              {t.metrics.characters}:{" "}
              <strong className="tabular-nums" style={{ color: "var(--text-primary)" }}>
                {liveMetrics.characters}
              </strong>
            </span>
            <span className="hidden sm:inline">
              {t.metrics.sentences}:{" "}
              <strong className="tabular-nums" style={{ color: "var(--text-primary)" }}>
                {liveMetrics.sentences}
              </strong>
            </span>
            <span className="hidden md:inline">
              {t.metrics.paragraphs}:{" "}
              <strong className="tabular-nums" style={{ color: "var(--text-primary)" }}>
                {liveMetrics.paragraphs}
              </strong>
            </span>
            {selection.words > 0 && (
              <span
                className="rounded px-1.5 py-0.2 font-medium"
                style={{
                  backgroundColor: "var(--bg-accent-soft)",
                  color: "var(--text-accent)",
                }}
              >
                {t.statusBar.selectedPrefix}:{" "}
                <span className="tabular-nums">{selection.words}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden md:inline tabular-nums">{saveIndicatorText}</span>
            <span className="hidden sm:inline">{runtimeShort}</span>
            <span
              className="inline-flex items-center gap-1 font-medium"
              style={{ color: "var(--text-accent)" }}
            >
              <Lock size={11} aria-hidden="true" />
              {t.statusBar.localBadge}
            </span>
          </div>
        </footer>

        <CommandPalette
          open={paletteOpen}
          onOpenChange={setPaletteOpen}
          actions={paletteActions}
          t={t}
        />

        <SettingsDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          theme={prefs.theme}
          onThemeChange={(nextTheme) => updatePrefs((p) => ({ ...p, theme: nextTheme }))}
          locale={prefs.locale}
          onLocaleChange={(nextLocale) => updatePrefs((p) => ({ ...p, locale: nextLocale }))}
          fontProfile={prefs.fontProfile}
          onFontProfileChange={(nextFont) => updatePrefs((p) => ({ ...p, fontProfile: nextFont }))}
          onResetLayout={handleResetLayout}
          t={t}
        />
      </div>
    </TooltipProvider>
  );
}

export default App;
