import {
  AlertTriangle,
  CheckCircle2,
  GitMerge,
  HelpCircle,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import {
  Badge,
  Button,
  ErrorAlert,
  LoadingState,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../design-system";
import type { TranslationCatalog } from "../i18n/types";
import type {
  AppDiagnostics,
  AppLocale,
  DocumentProfile,
  TextMetrics,
  ThemeId,
} from "../lib/ipc/schemas";

export interface RightInspectorPanelProps {
  width: number;
  metrics: TextMetrics;
  activeDocId: string | null;
  docLanguage: AppLocale;
  docProfile: DocumentProfile;
  diagnostics: AppDiagnostics | null;
  loadingDiag: boolean;
  diagError: string | null;
  onRefreshDiagnostics: () => void;
  theme: ThemeId;
  onThemeChange: (theme: ThemeId) => void;
  t: TranslationCatalog;
}

export function RightInspectorPanel({
  width,
  metrics,
  activeDocId,
  docLanguage,
  docProfile,
  diagnostics,
  loadingDiag,
  diagError,
  onRefreshDiagnostics,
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
      <Tabs defaultValue="stats" className="flex h-full flex-col">
        <TabsList>
          <TabsTrigger value="stats">{t.inspector.tabs.stats}</TabsTrigger>
          <TabsTrigger value="system">{t.inspector.tabs.system}</TabsTrigger>
          <TabsTrigger value="design">{t.inspector.tabs.design}</TabsTrigger>
        </TabsList>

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
        </TabsContent>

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
