import {
  CheckCircle2,
  Database,
  FileText,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { type FormEvent, useCallback, useEffect, useId, useMemo, useState } from "react";
import { BRAND } from "./config/brand";
import { computeTextMetrics } from "./core/textMetrics";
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
}

export function App({ client: injectedClient }: AppProps = {}) {
  const client = useMemo(() => injectedClient ?? createWorkspaceClient(), [injectedClient]);

  const [locale, setLocale] = useState<AppLocale>("tr-TR");
  const [theme, setTheme] = useState<ThemeId>("emerald-desk");
  const [diagnostics, setDiagnostics] = useState<AppDiagnostics | null>(null);
  const [diagError, setDiagError] = useState<string | null>(null);
  const [loadingDiag, setLoadingDiag] = useState<boolean>(true);

  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [title, setTitle] = useState<string>("");
  const [docLanguage, setDocLanguage] = useState<AppLocale>("tr-TR");
  const [profile, setProfile] = useState<DocumentProfile>("article");
  const [contentText, setContentText] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [saving, setSaving] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<string>("");

  const t = getCatalog(locale);
  const liveMetrics = useMemo(() => computeTextMetrics(contentText), [contentText]);

  const titleInputId = useId();
  const langSelectId = useId();
  const profileSelectId = useId();
  const contentInputId = useId();
  const searchInputId = useId();
  const themeSelectId = useId();

  useEffect(() => {
    document.documentElement.lang = locale === "tr-TR" ? "tr" : "en";
  }, [locale]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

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
      await client.createDocument({
        title: trimmedTitle,
        language: docLanguage,
        profile,
        contentText,
      });
      setTitle("");
      setContentText("");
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
      setLiveStatus(t.workspace.statusDeleted);
      await loadWorkspace(searchQuery);
    } catch (err) {
      setDiagError(err instanceof Error ? err.message : String(err));
    }
  };

  const runtimeLabel =
    diagnostics?.runtime === "tauri-desktop"
      ? t.runtimeLabels.tauriDesktop
      : t.runtimeLabels.browserPreview;

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: "var(--bg-app)", color: "var(--text-primary)" }}
    >
      <a
        href="#main-content"
        className="visually-hidden fixed top-2 left-2 z-50 rounded px-3 py-2 text-sm font-medium"
        style={{ backgroundColor: "var(--brand-primary)", color: "var(--brand-on-primary)" }}
      >
        {t.skipToMain}
      </a>

      <header
        className="border-b px-5 py-3"
        style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-md text-sm font-bold"
              style={{
                backgroundColor: "var(--brand-primary)",
                color: "var(--brand-on-primary)",
              }}
              aria-hidden="true"
            >
              A
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight m-0">{BRAND.name}</h1>
                <span
                  className="rounded px-2 py-0.5 text-xs font-medium"
                  style={{
                    backgroundColor: "var(--bg-accent-soft)",
                    color: "var(--text-accent)",
                  }}
                >
                  {t.phaseBadge}
                </span>
              </div>
              <p className="m-0 text-xs" style={{ color: "var(--text-secondary)" }}>
                {t.appTagline}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <label
                htmlFor={themeSelectId}
                className="text-xs font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                {t.themeLabel}
              </label>
              <select
                id={themeSelectId}
                value={theme}
                onChange={(e) => setTheme(e.target.value as ThemeId)}
                className="min-h-8 rounded border px-2 py-1 text-xs"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="emerald-desk">{t.themes.emeraldDesk}</option>
                <option value="obsidian-slate">{t.themes.obsidianSlate}</option>
                <option value="scholarly-paper">{t.themes.scholarlyPaper}</option>
              </select>
            </div>

            <fieldset
              className="flex items-center rounded border p-0.5"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-subtle)",
              }}
            >
              <legend className="visually-hidden">{t.languageSwitchLabel}</legend>
              <button
                type="button"
                aria-pressed={locale === "tr-TR"}
                onClick={() => setLocale("tr-TR")}
                className="min-h-7 min-w-9 rounded px-2 text-xs font-medium cursor-pointer"
                style={
                  locale === "tr-TR"
                    ? {
                        backgroundColor: "var(--brand-primary)",
                        color: "var(--brand-on-primary)",
                      }
                    : { backgroundColor: "transparent", color: "var(--text-secondary)" }
                }
              >
                TR
              </button>
              <button
                type="button"
                aria-pressed={locale === "en-US"}
                onClick={() => setLocale("en-US")}
                className="min-h-7 min-w-9 rounded px-2 text-xs font-medium cursor-pointer"
                style={
                  locale === "en-US"
                    ? {
                        backgroundColor: "var(--brand-primary)",
                        color: "var(--brand-on-primary)",
                      }
                    : { backgroundColor: "transparent", color: "var(--text-secondary)" }
                }
              >
                EN
              </button>
            </fieldset>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-5 py-6">
        <div role="status" aria-live="polite" className="visually-hidden">
          {liveStatus}
        </div>

        <section
          aria-labelledby="diagnostics-heading"
          className="mb-6 rounded-lg border p-4"
          style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} aria-hidden="true" style={{ color: "var(--brand-primary)" }} />
              <h2 id="diagnostics-heading" className="m-0 text-sm font-semibold">
                {t.diagnostics.heading}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => void loadWorkspace(searchQuery)}
              className="inline-flex min-h-8 items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium cursor-pointer"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <RefreshCw size={14} aria-hidden="true" />
              {t.diagnostics.refresh}
            </button>
          </div>

          {diagError && (
            <div
              role="alert"
              className="mb-3 rounded border px-3 py-2 text-xs"
              style={{
                backgroundColor: "var(--error-bg)",
                color: "var(--error-text)",
                borderColor: "var(--error-text)",
              }}
            >
              {t.diagnostics.errorPrefix} {diagError}
            </div>
          )}

          {loadingDiag && !diagnostics ? (
            <p className="m-0 text-xs" style={{ color: "var(--text-secondary)" }}>
              {t.diagnostics.loading}
            </p>
          ) : (
            diagnostics && (
              <dl className="m-0 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                <div
                  className="rounded border p-2.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-subtle)",
                  }}
                >
                  <dt className="font-medium" style={{ color: "var(--text-secondary)" }}>
                    {t.diagnostics.runtime}
                  </dt>
                  <dd className="m-0 mt-1 font-semibold">{runtimeLabel}</dd>
                </div>

                <div
                  className="rounded border p-2.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-subtle)",
                  }}
                >
                  <dt className="font-medium" style={{ color: "var(--text-secondary)" }}>
                    {t.diagnostics.database}
                  </dt>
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
                  className="rounded border p-2.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-subtle)",
                  }}
                >
                  <dt className="font-medium" style={{ color: "var(--text-secondary)" }}>
                    {t.diagnostics.fts5} / {t.diagnostics.schema}
                  </dt>
                  <dd className="m-0 mt-1 font-semibold">
                    {diagnostics.database.fts5Enabled
                      ? t.diagnostics.enabled
                      : t.diagnostics.disabled}{" "}
                    • <span className="tabular-nums">v{diagnostics.database.schemaVersion}</span>
                  </dd>
                </div>

                <div
                  className="rounded border p-2.5 sm:col-span-2"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-subtle)",
                  }}
                >
                  <dt className="font-medium" style={{ color: "var(--text-secondary)" }}>
                    {t.diagnostics.privacy}
                  </dt>
                  <dd className="m-0 mt-1 font-semibold">{t.diagnostics.localOnlyValue}</dd>
                </div>

                <div
                  className="rounded border p-2.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-subtle)",
                  }}
                >
                  <dt className="font-medium" style={{ color: "var(--text-secondary)" }}>
                    {t.diagnostics.ollamaEndpoint}
                  </dt>
                  <dd className="m-0 mt-1 font-semibold tabular-nums">
                    {diagnostics.security.ollamaEndpoint}
                  </dd>
                </div>
              </dl>
            )
          )}
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section
            aria-labelledby="new-doc-heading"
            className="rounded-lg border p-5 lg:col-span-7"
            style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
          >
            <div className="mb-3 flex items-center gap-2">
              <FileText size={18} aria-hidden="true" style={{ color: "var(--brand-primary)" }} />
              <h2 id="new-doc-heading" className="m-0 text-sm font-semibold">
                {t.workspace.heading}
              </h2>
            </div>
            <p
              className="mb-4 mt-0 text-xs leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              {t.workspace.description}
            </p>

            <form onSubmit={(e) => void handleCreateDocument(e)} noValidate className="space-y-3">
              <div>
                <label
                  htmlFor={titleInputId}
                  className="mb-1 block text-xs font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  {t.workspace.titleLabel}
                </label>
                <input
                  id={titleInputId}
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t.workspace.titlePlaceholder}
                  maxLength={200}
                  required
                  aria-invalid={formError ? "true" : undefined}
                  className="w-full rounded border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: "var(--bg-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor={langSelectId}
                    className="mb-1 block text-xs font-medium"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {t.workspace.languageLabel}
                  </label>
                  <select
                    id={langSelectId}
                    value={docLanguage}
                    onChange={(e) => setDocLanguage(e.target.value as AppLocale)}
                    className="min-h-9 w-full rounded border px-2.5 py-1.5 text-sm"
                    style={{
                      backgroundColor: "var(--bg-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <option value="tr-TR">Türkçe (tr-TR)</option>
                    <option value="en-US">English (en-US)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={profileSelectId}
                    className="mb-1 block text-xs font-medium"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {t.workspace.profileLabel}
                  </label>
                  <select
                    id={profileSelectId}
                    value={profile}
                    onChange={(e) => setProfile(e.target.value as DocumentProfile)}
                    className="min-h-9 w-full rounded border px-2.5 py-1.5 text-sm"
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
                </div>
              </div>

              <div>
                <label
                  htmlFor={contentInputId}
                  className="mb-1 block text-xs font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  {t.workspace.contentLabel}
                </label>
                <textarea
                  id={contentInputId}
                  rows={5}
                  value={contentText}
                  onChange={(e) => setContentText(e.target.value)}
                  placeholder={t.workspace.contentPlaceholder}
                  className="w-full rounded border px-3 py-2 text-sm leading-relaxed"
                  style={{
                    backgroundColor: "var(--bg-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-2 text-xs"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <div className="flex flex-wrap items-center gap-3">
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
                  <span>
                    {t.metrics.sentences}:{" "}
                    <strong className="tabular-nums" style={{ color: "var(--text-primary)" }}>
                      {liveMetrics.sentences}
                    </strong>
                  </span>
                  <span>
                    {t.metrics.paragraphs}:{" "}
                    <strong className="tabular-nums" style={{ color: "var(--text-primary)" }}>
                      {liveMetrics.paragraphs}
                    </strong>
                  </span>
                </div>
              </div>

              {formError && (
                <p
                  role="alert"
                  className="m-0 text-xs font-medium"
                  style={{ color: "var(--error-text)" }}
                >
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-9 items-center justify-center rounded px-4 py-2 text-sm font-medium cursor-pointer disabled:opacity-60"
                style={{
                  backgroundColor: "var(--brand-primary)",
                  color: "var(--brand-on-primary)",
                }}
              >
                {saving ? t.workspace.savingButton : t.workspace.saveButton}
              </button>
            </form>
          </section>

          <section
            aria-labelledby="stored-docs-heading"
            className="rounded-lg border p-5 lg:col-span-5"
            style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database size={18} aria-hidden="true" style={{ color: "var(--brand-primary)" }} />
                <h2 id="stored-docs-heading" className="m-0 text-sm font-semibold">
                  {t.workspace.documentsHeading}
                </h2>
              </div>
              <span
                className="rounded px-2 py-0.5 text-xs font-medium tabular-nums"
                style={{ backgroundColor: "var(--bg-accent-soft)", color: "var(--text-accent)" }}
              >
                {documents.length}
              </span>
            </div>

            <div className="mb-3">
              <label
                htmlFor={searchInputId}
                className="mb-1 block text-xs font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                {t.workspace.searchLabel}
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search
                    size={14}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2"
                    style={{ color: "var(--text-secondary)" }}
                  />
                  <input
                    id={searchInputId}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => void handleSearchChange(e.target.value)}
                    placeholder={t.workspace.searchPlaceholder}
                    className="min-h-9 w-full rounded border py-1.5 pl-8 pr-3 text-xs"
                    style={{
                      backgroundColor: "var(--bg-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => void handleSearchChange("")}
                    className="min-h-9 rounded border px-2.5 text-xs font-medium cursor-pointer"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-subtle)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {t.workspace.clearSearch}
                  </button>
                )}
              </div>
            </div>

            {documents.length === 0 ? (
              <p
                className="rounded border border-dashed p-4 text-xs"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                {searchQuery.trim() ? t.workspace.emptySearch : t.workspace.emptyList}
              </p>
            ) : (
              <ul className="m-0 list-none space-y-2 p-0">
                {documents.map((doc) => (
                  <li
                    key={doc.id}
                    className="rounded border p-3"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-subtle)",
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="m-0 truncate text-sm font-semibold">{doc.title}</h3>
                        <p
                          className="m-0 mt-0.5 text-xs"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {doc.language} • {t.workspace.profiles[doc.profile]} •{" "}
                          <span className="tabular-nums">{doc.wordCount}</span>{" "}
                          {t.workspace.wordsUnit}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteDocument(doc.id)}
                        aria-label={`${t.workspace.deleteDocument}: ${doc.title}`}
                        className="inline-flex min-h-8 min-w-8 items-center justify-center rounded border px-2 text-xs cursor-pointer"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-surface)",
                          color: "var(--error-text)",
                        }}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </div>
                    {doc.contentText && (
                      <p
                        className="m-0 mt-2 line-clamp-2 text-xs leading-relaxed"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {doc.contentText}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>

      <footer
        className="border-t px-5 py-3 text-xs"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <span>{t.footer.privacyNotice}</span>
          <span>{t.footer.nextPhaseNote}</span>
        </div>
      </footer>
    </div>
  );
}
export default App;
