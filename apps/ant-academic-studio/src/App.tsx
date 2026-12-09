import {
  Command,
  FilePlus2,
  FileText,
  Lock,
  Maximize2,
  Minimize2,
  Palette,
  PanelLeft,
  PanelRight,
  Search,
  Settings,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import {
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { CommandPalette, type PaletteAction } from "./app/CommandPalette";
import { RightInspectorPanel } from "./app/RightInspectorPanel";
import { SettingsDialog } from "./app/SettingsDialog";
import { BRAND } from "./config/brand";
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
  Tooltip,
  TooltipProvider,
} from "./design-system";
import { getCatalog } from "./i18n";
import { createWorkspaceClient, type WorkspaceClient } from "./lib/ipc/client";
import type {
  AppDiagnostics,
  AppLocale,
  DocumentProfile,
  DocumentSummary,
  ThemeId,
} from "./lib/ipc/schemas";

export interface AppProps {
  client?: WorkspaceClient;
  initialPreferences?: Partial<UiPreferences>;
}

const FONT_CLASS_MAP: Record<FontProfile, string> = {
  academic: "doc-font-academic",
  thesis: "doc-font-thesis",
  ui: "doc-font-ui",
};

export function App({ client: injectedClient, initialPreferences }: AppProps = {}) {
  const client = useMemo(() => injectedClient ?? createWorkspaceClient(), [injectedClient]);

  const [prefs, setPrefs] = useState<UiPreferences>(() => ({
    ...loadPreferences(),
    ...initialPreferences,
  }));
  const [focusMode, setFocusMode] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isResizing, setIsResizing] = useState(false);

  const [diagnostics, setDiagnostics] = useState<AppDiagnostics | null>(null);
  const [diagError, setDiagError] = useState<string | null>(null);
  const [loadingDiag, setLoadingDiag] = useState(true);

  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [docLanguage, setDocLanguage] = useState<AppLocale>("tr-TR");
  const [profile, setProfile] = useState<DocumentProfile>("article");
  const [contentText, setContentText] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState("");

  const titleInputRef = useRef<HTMLInputElement>(null);
  const t = getCatalog(prefs.locale);
  const liveMetrics = useMemo(() => computeTextMetrics(contentText), [contentText]);

  const titleInputId = useId();
  const langSelectId = useId();
  const profileSelectId = useId();
  const fontSelectId = useId();
  const contentInputId = useId();
  const searchInputId = useId();

  const updatePrefs = useCallback((updater: (prev: UiPreferences) => UiPreferences) => {
    setPrefs((prev) => {
      const next = updater(prev);
      savePreferences(next);
      return next;
    });
  }, []);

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
        const [diag, docs] = await Promise.all([
          client.getAppDiagnostics(),
          activeQuery.trim() ? client.searchDocuments(activeQuery) : client.listDocuments(),
        ]);
        setDiagnostics(diag);
        setDocuments(docs);
      } catch (err) {
        setDiagError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoadingDiag(false);
      }
    },
    [client],
  );

  useEffect(() => {
    void loadWorkspace("");
  }, [loadWorkspace]);

  const startNewDraft = useCallback(() => {
    setActiveDocId(null);
    setTitle("");
    setContentText("");
    setFormError(null);
    window.setTimeout(() => titleInputRef.current?.focus(), 0);
  }, []);

  const selectDocument = useCallback((doc: DocumentSummary) => {
    setActiveDocId(doc.id);
    setTitle(doc.title);
    setDocLanguage(doc.language);
    setProfile(doc.profile);
    setContentText(doc.contentText);
    setFormError(null);
  }, []);

  // Global keyboard shortcuts (Ctrl+K, Ctrl+\, Ctrl+Shift+\, Ctrl+Shift+F, Escape)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (mod && !event.shiftKey && event.key === "\\") {
        event.preventDefault();
        setFocusMode(false);
        updatePrefs((prev) => ({ ...prev, leftCollapsed: !prev.leftCollapsed }));
      } else if (mod && event.shiftKey && (event.key === "|" || event.key === "\\")) {
        event.preventDefault();
        setFocusMode(false);
        updatePrefs((prev) => ({ ...prev, rightCollapsed: !prev.rightCollapsed }));
      } else if (mod && event.shiftKey && event.key.toLowerCase() === "f") {
        event.preventDefault();
        setFocusMode((prev) => !prev);
      } else if (event.key === "Escape" && focusMode && !paletteOpen && !settingsOpen) {
        setFocusMode(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [focusMode, paletteOpen, settingsOpen, updatePrefs]);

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

  const handleCreateDocument = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError(t.workspace.validationTitleRequired);
      return;
    }

    setSaving(true);
    try {
      const created = await client.createDocument({
        title: trimmedTitle,
        language: docLanguage,
        profile,
        contentText,
      });
      setActiveDocId(created.id);
      setLiveStatus(t.workspace.statusSaved);
      await loadWorkspace(searchQuery);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDocument = async (id: string) => {
    try {
      await client.deleteDocument(id);
      if (activeDocId === id) {
        startNewDraft();
      }
      setLiveStatus(t.workspace.statusDeleted);
      await loadWorkspace(searchQuery);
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
        keywords: "new yeni belge taslak",
        onSelect: startNewDraft,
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
    [loadWorkspace, searchQuery, startNewDraft, t.commandPalette.commands, updatePrefs],
  );

  const showLeftPanel = !focusMode;
  const showRightPanel = !focusMode && !prefs.rightCollapsed;
  const runtimeShort =
    diagnostics?.runtime === "tauri-desktop"
      ? t.runtimeLabels.tauriShort
      : t.runtimeLabels.browserShort;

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
              className="flex shrink-0 flex-col border-r transition-[width] duration-150"
              style={{
                width: prefs.leftCollapsed ? "52px" : "248px",
                backgroundColor: "var(--bg-panel)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {prefs.leftCollapsed ? (
                <div className="flex flex-1 flex-col items-center justify-between py-3">
                  <Tooltip content={t.sidebar.newDocument} side="right">
                    <Button
                      variant="primary"
                      size="icon"
                      aria-label={t.sidebar.newDocument}
                      onClick={startNewDraft}
                    >
                      <FilePlus2 size={16} aria-hidden="true" />
                    </Button>
                  </Tooltip>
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
                    className="space-y-2.5 border-b p-3"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <Button
                      variant="primary"
                      size="sm"
                      className="w-full justify-center"
                      onClick={startNewDraft}
                    >
                      <FilePlus2 size={14} aria-hidden="true" />
                      {t.sidebar.newDocument}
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
                          const isSelected = activeDocId === doc.id;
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
                                onClick={() => selectDocument(doc)}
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

          {/* Center Academic Document Canvas */}
          <main
            id="main-editor"
            tabIndex={-1}
            className="flex min-w-0 flex-1 flex-col overflow-y-auto"
            style={{ backgroundColor: "var(--bg-app)" }}
          >
            {/* Compact Editor Format / Metadata Bar */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={activeDocId ? "brand" : "neutral"}>
                  {activeDocId ? t.workspace.viewingSavedBadge : t.workspace.draftBadge}
                </Badge>

                <label htmlFor={langSelectId} className="visually-hidden">
                  {t.workspace.languageLabel}
                </label>
                <select
                  id={langSelectId}
                  value={docLanguage}
                  onChange={(e) => setDocLanguage(e.target.value as AppLocale)}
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
                  value={profile}
                  onChange={(e) => setProfile(e.target.value as DocumentProfile)}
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

              <Button
                type="submit"
                form="academic-draft-form"
                variant="primary"
                size="sm"
                disabled={saving}
              >
                {saving ? t.workspace.savingButton : t.workspace.saveButton}
              </Button>
            </div>

            {/* Paper-Centered Academic Surface */}
            <div className="flex-1 px-4 py-6 sm:px-8">
              <form
                id="academic-draft-form"
                onSubmit={(e) => void handleCreateDocument(e)}
                noValidate
                className="mx-auto flex max-w-3xl flex-col rounded-lg border p-6 sm:p-8"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <label htmlFor={titleInputId} className="visually-hidden">
                  {t.workspace.titleLabel}
                </label>
                <input
                  ref={titleInputRef}
                  id={titleInputId}
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t.workspace.titlePlaceholder}
                  maxLength={200}
                  required
                  aria-invalid={formError ? "true" : undefined}
                  className={`w-full border-0 border-b bg-transparent pb-3 text-xl font-semibold tracking-tight outline-none ${FONT_CLASS_MAP[prefs.fontProfile]}`}
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />

                {formError && (
                  <p
                    role="alert"
                    className="mb-0 mt-2.5 text-xs font-medium"
                    style={{ color: "var(--error-text)" }}
                  >
                    {formError}
                  </p>
                )}

                <label htmlFor={contentInputId} className="visually-hidden">
                  {t.workspace.contentLabel}
                </label>
                <textarea
                  id={contentInputId}
                  rows={14}
                  value={contentText}
                  onChange={(e) => setContentText(e.target.value)}
                  placeholder={t.workspace.contentPlaceholder}
                  className={`mt-4 min-h-80 w-full resize-y border-0 bg-transparent text-base leading-8 outline-none ${FONT_CLASS_MAP[prefs.fontProfile]}`}
                  style={{ color: "var(--text-primary)" }}
                />
              </form>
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
                metrics={liveMetrics}
                activeDocId={activeDocId}
                docLanguage={docLanguage}
                docProfile={profile}
                diagnostics={diagnostics}
                loadingDiag={loadingDiag}
                diagError={diagError}
                onRefreshDiagnostics={() => void loadWorkspace(searchQuery)}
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
          </div>

          <div className="flex items-center gap-3">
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
