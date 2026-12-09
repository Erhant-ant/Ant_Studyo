import { AlertTriangle, CheckCircle2, Lock, ShieldAlert, ShieldCheck, Square } from "lucide-react";
import { useId, useState } from "react";
import { Badge, Button, EmptyState, ErrorAlert } from "../../design-system";
import type { EditorSelectionInfo } from "../../editor/AcademicEditor";
import type { TranslationCatalog } from "../../i18n/types";
import type {
  AiJobEvent,
  IntegrityStatus,
  LlmAcademicSuggestion,
  VerifyIntegrityResponse,
} from "../../lib/ipc/schemas";
import type { WritingSuggestion } from "../writing-assistant/deterministicRules";
import type { ManuscriptProtectedEntities } from "./deterministicIntegrityGuard";

export interface IntegrityGuardPanelProps {
  isDesktopRuntime: boolean;
  protectedEntities: ManuscriptProtectedEntities;
  activeSuggestions: WritingSuggestion[];
  blockedLlmSuggestions: LlmAcademicSuggestion[];
  rejectedPhantomCount: number;
  selection: EditorSelectionInfo;
  verifierResult: VerifyIntegrityResponse | null;
  verifierRunning: boolean;
  verifierError: string | null;
  aiJobEvent: AiJobEvent | null;
  aiBusy: boolean;
  onVerifyCandidateEdit: (original: string, suggested: string) => void;
  onCancelAiJob: () => void;
  t: TranslationCatalog;
}

function integrityBadgeVariant(status: IntegrityStatus): "brand" | "mixed" | "danger" {
  if (status === "blocked") return "danger";
  if (status === "warn") return "mixed";
  return "brand";
}

function integrityStatusLabel(status: IntegrityStatus, t: TranslationCatalog): string {
  if (status === "blocked") return t.integrityGuard.statusBlocked;
  if (status === "warn") return t.integrityGuard.statusWarn;
  return t.integrityGuard.statusPass;
}

export function IntegrityGuardPanel({
  isDesktopRuntime,
  protectedEntities,
  activeSuggestions,
  blockedLlmSuggestions,
  rejectedPhantomCount,
  selection,
  verifierResult,
  verifierRunning,
  verifierError,
  aiJobEvent,
  aiBusy,
  onVerifyCandidateEdit,
  onCancelAiJob,
  t,
}: IntegrityGuardPanelProps) {
  const g = t.integrityGuard;
  const origId = useId();
  const suggId = useId();
  const [originalInput, setOriginalInput] = useState("");
  const [suggestedInput, setSuggestedInput] = useState("");

  const activeBlocked = activeSuggestions.filter((s) => s.integrity?.status === "blocked");
  const activeWarned = activeSuggestions.filter((s) => s.integrity?.status === "warn");
  const activePassed = activeSuggestions.filter(
    (s) => s.suggestedText !== null && s.integrity?.status === "pass",
  );
  const totalBlockedCount = activeBlocked.length + blockedLlmSuggestions.length;

  const overallBadgeVariant: "brand" | "mixed" | "danger" =
    totalBlockedCount > 0 ? "danger" : activeWarned.length > 0 ? "mixed" : "brand";
  const overallBadgeLabel =
    totalBlockedCount > 0
      ? `${totalBlockedCount} ${g.statusBlocked}`
      : activeWarned.length > 0
        ? `${activeWarned.length} ${g.statusWarn}`
        : g.statusPass;

  const auditItems = [
    ...blockedLlmSuggestions.map((item) => ({
      key: `blocked-llm-${item.id}`,
      status: "blocked" as IntegrityStatus,
      original: item.original,
      suggested: item.suggested,
      integrity: item.integrity ?? null,
      fallbackNote: item.validation_warning,
    })),
    ...activeBlocked.map((item) => ({
      key: `blocked-det-${item.id}`,
      status: "blocked" as IntegrityStatus,
      original: item.originalText,
      suggested: item.suggestedText ?? "",
      integrity: item.integrity ?? null,
      fallbackNote: item.validationWarning,
    })),
    ...activeWarned.map((item) => ({
      key: `warn-${item.id}`,
      status: "warn" as IntegrityStatus,
      original: item.originalText,
      suggested: item.suggestedText ?? "",
      integrity: item.integrity ?? null,
      fallbackNote: item.validationWarning,
    })),
  ];

  return (
    <div className="space-y-3 text-xs">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <ShieldCheck
            size={15}
            aria-hidden="true"
            className="shrink-0"
            style={{ color: "var(--brand-primary)" }}
          />
          <h2 className="m-0 truncate text-xs font-semibold uppercase tracking-wide">
            {g.heading}
          </h2>
        </div>
        <Badge variant={overallBadgeVariant} className="shrink-0 whitespace-nowrap">
          {overallBadgeLabel}
        </Badge>
      </div>

      {/* Live Manuscript Protected Entities Inventory */}
      <section
        aria-label={g.entitiesHeading}
        className="space-y-2 rounded-md border p-2.5"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        <div>
          <div className="text-[11px] font-semibold" style={{ color: "var(--text-primary)" }}>
            {g.entitiesHeading}
          </div>
          <p className="m-0 mt-0.5 text-[10px]" style={{ color: "var(--text-secondary)" }}>
            {g.entitiesSubtitle}
          </p>
        </div>

        <dl className="m-0 grid grid-cols-2 gap-1.5 text-[11px]">
          {(
            [
              [g.entityNumbers, protectedEntities.numbersCount],
              [g.entityStats, protectedEntities.statisticsCount],
              [g.entityCitations, protectedEntities.citationsCount],
              [g.entityDoisUrls, protectedEntities.doisUrlsCount],
              [g.entityNegations, protectedEntities.negationsCount],
              [g.entityCorrelations, protectedEntities.correlationsCount],
            ] as const
          ).map(([label, count]) => (
            <div
              key={label}
              className="flex items-center justify-between gap-1 rounded border px-2 py-1"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-subtle)",
              }}
            >
              <dt className="truncate text-[10px]" style={{ color: "var(--text-secondary)" }}>
                {label}
              </dt>
              <dd className="m-0 font-semibold tabular-nums">{count}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Suggestion Audit Summary & Blocked/Warned List */}
      <section
        aria-label={g.auditHeading}
        className="space-y-2 rounded-md border p-2.5"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        <div className="text-[11px] font-semibold" style={{ color: "var(--text-primary)" }}>
          {g.auditHeading}
        </div>

        <div className="grid grid-cols-4 gap-1 text-center text-[10px]">
          <div className="rounded border p-1.5" style={{ borderColor: "var(--border-subtle)" }}>
            <div className="font-bold tabular-nums">{activePassed.length}</div>
            <div style={{ color: "var(--text-secondary)" }}>{g.auditSummaryPass}</div>
          </div>
          <div className="rounded border p-1.5" style={{ borderColor: "var(--border-subtle)" }}>
            <div className="font-bold tabular-nums">{activeWarned.length}</div>
            <div style={{ color: "var(--text-secondary)" }}>{g.auditSummaryWarn}</div>
          </div>
          <div className="rounded border p-1.5" style={{ borderColor: "var(--border-subtle)" }}>
            <div className="font-bold tabular-nums" style={{ color: "var(--error-text)" }}>
              {totalBlockedCount}
            </div>
            <div style={{ color: "var(--text-secondary)" }}>{g.auditSummaryBlocked}</div>
          </div>
          <div className="rounded border p-1.5" style={{ borderColor: "var(--border-subtle)" }}>
            <div className="font-bold tabular-nums">{rejectedPhantomCount}</div>
            <div style={{ color: "var(--text-secondary)" }}>{g.auditSummaryPhantom}</div>
          </div>
        </div>

        {auditItems.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 size={16} />}
            title={g.auditCleanTitle}
            description={g.auditCleanDesc}
          />
        ) : (
          <ul className="m-0 list-none space-y-2 p-0">
            {auditItems.map((entry) => (
              <li
                key={entry.key}
                className="space-y-1.5 rounded border p-2 text-[11px]"
                style={{
                  borderColor:
                    entry.status === "blocked"
                      ? "var(--error-border)"
                      : "var(--signal-mixed-border)",
                  backgroundColor:
                    entry.status === "blocked" ? "var(--error-bg)" : "var(--signal-mixed-bg)",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <Badge
                    variant={integrityBadgeVariant(entry.status)}
                    icon={
                      entry.status === "blocked" ? (
                        <ShieldAlert size={11} />
                      ) : (
                        <AlertTriangle size={11} />
                      )
                    }
                  >
                    {integrityStatusLabel(entry.status, t)}
                  </Badge>
                  {entry.integrity?.minilm_used && entry.integrity.semantic_similarity != null && (
                    <Badge variant="neutral" className="tabular-nums">
                      {g.minilmSimilarityLabel}: {entry.integrity.semantic_similarity.toFixed(2)}
                    </Badge>
                  )}
                </div>

                <div className="space-y-0.5 text-[10px]">
                  <div className="line-through opacity-80">“{entry.original}”</div>
                  <div className="font-medium">→ “{entry.suggested}”</div>
                </div>

                {entry.integrity && entry.integrity.violations.length > 0 ? (
                  <ul className="m-0 list-disc space-y-0.5 pl-4 text-[10px]">
                    {entry.integrity.violations.map((v) => (
                      <li key={`${entry.key}-${v.code}-${v.message}`}>
                        {v.message}
                        {v.detail ? <span className="ml-1 font-mono">({v.detail})</span> : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  entry.fallbackNote && <p className="m-0 text-[10px]">{entry.fallbackNote}</p>
                )}

                {entry.status === "blocked" && (
                  <div className="flex items-center gap-1 pt-0.5 text-[10px] font-medium">
                    <Lock size={10} aria-hidden="true" />
                    <span>{g.blockedBadgeNote}</span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Interactive Candidate Edit Verifier (Deterministic + Offline MiniLM) */}
      <section
        aria-label={g.verifierHeading}
        className="space-y-2 rounded-md border p-2.5"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold">{g.verifierHeading}</span>
          {selection.text && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setOriginalInput(selection.text)}
              className="px-1.5 text-[10px]"
            >
              {g.verifierUseSelection}
            </Button>
          )}
        </div>

        <div className="space-y-1">
          <label
            htmlFor={origId}
            className="block text-[10px] font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            {g.verifierOriginalLabel}
          </label>
          <textarea
            id={origId}
            rows={2}
            value={originalInput}
            onChange={(e) => setOriginalInput(e.target.value)}
            placeholder={g.verifierOriginalPlaceholder}
            className="w-full resize-y rounded border p-1.5 text-[11px]"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor={suggId}
            className="block text-[10px] font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            {g.verifierSuggestedLabel}
          </label>
          <textarea
            id={suggId}
            rows={2}
            value={suggestedInput}
            onChange={(e) => setSuggestedInput(e.target.value)}
            placeholder={g.verifierSuggestedPlaceholder}
            className="w-full resize-y rounded border p-1.5 text-[11px]"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="primary"
            disabled={aiBusy || !originalInput.trim() || !suggestedInput.trim()}
            onClick={() => onVerifyCandidateEdit(originalInput.trim(), suggestedInput.trim())}
          >
            <ShieldCheck size={12} aria-hidden="true" />
            {g.verifierButton}
          </Button>
          {verifierRunning && (
            <Button size="sm" variant="danger" onClick={onCancelAiJob}>
              <Square size={11} aria-hidden="true" />
              {t.aiEngine.cancelJob}
            </Button>
          )}
        </div>

        {verifierRunning && aiJobEvent && (
          <div className="flex items-center justify-between gap-2 text-[10px]">
            <span className="truncate" style={{ color: "var(--text-secondary)" }}>
              {aiJobEvent.message}
            </span>
            <span className="tabular-nums">{aiJobEvent.percent}%</span>
          </div>
        )}

        {!isDesktopRuntime && (
          <p className="m-0 text-[10px] leading-snug" style={{ color: "var(--text-secondary)" }}>
            {g.minilmDesktopOnlyNote}
          </p>
        )}

        {verifierError && <ErrorAlert title={t.diagnostics.errorTitle} message={verifierError} />}

        {verifierResult && (
          <div
            className="space-y-1.5 rounded border p-2 text-[11px]"
            style={{
              borderColor:
                verifierResult.status === "blocked"
                  ? "var(--error-border)"
                  : verifierResult.status === "warn"
                    ? "var(--signal-mixed-border)"
                    : "var(--brand-primary)",
              backgroundColor: "var(--bg-subtle)",
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-1">
              <Badge variant={integrityBadgeVariant(verifierResult.status)}>
                {integrityStatusLabel(verifierResult.status, t)}
              </Badge>
              {verifierResult.minilm_used && verifierResult.semantic_similarity != null && (
                <Badge variant="neutral" className="tabular-nums">
                  {g.minilmSimilarityLabel}: {verifierResult.semantic_similarity.toFixed(3)}
                </Badge>
              )}
            </div>

            {verifierResult.violations.length > 0 && (
              <ul className="m-0 list-disc space-y-0.5 pl-4 text-[10px]">
                {verifierResult.violations.map((v) => (
                  <li key={`ver-${v.code}-${v.message}`}>
                    {v.message}
                    {v.detail ? <span className="ml-1 font-mono">({v.detail})</span> : null}
                  </li>
                ))}
              </ul>
            )}

            <p className="m-0 text-[10px] leading-snug" style={{ color: "var(--text-secondary)" }}>
              {g.minilmNotStandaloneNote}
            </p>
          </div>
        )}
      </section>

      {/* Anti-Evasion & Honesty Footer */}
      <p
        className="m-0 rounded border p-2 text-[10px] leading-snug"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-subtle)",
          color: "var(--text-secondary)",
        }}
      >
        {g.antiEvasionNotice}
      </p>
    </div>
  );
}
