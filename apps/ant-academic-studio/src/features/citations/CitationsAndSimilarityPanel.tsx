import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FileSearch,
  Globe,
  Library,
  Plus,
  Quote,
  Search,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { type ChangeEvent, useId, useMemo, useRef, useState } from "react";
import { normalizeTurkishForSearch } from "../../core/turkishLocale";
import { Badge, type BadgeVariant, Button, EmptyState, ErrorAlert } from "../../design-system";
import type { TranslationCatalog } from "../../i18n/types";
import type {
  AiJobEvent,
  AppLocale,
  DocumentProfile,
  LocalSimilarityMatch,
  LocalSimilarityResult,
  ReferenceRecord,
  VerifyDoiResult,
} from "../../lib/ipc/schemas";
import { filterAcademicPhrases, type PhraseCategory } from "./academicPhrasebank";
import { analyzeApa7AndStructure } from "./apa7Checker";
import {
  formatInTextApa7,
  formatReferenceApa7,
  isValidDoiSyntax,
  parseAuthorsList,
} from "./zoteroParsers";

type CitationsSubTab = "apa7" | "library" | "similarity";

const PHRASE_CATEGORIES: readonly PhraseCategory[] = [
  "purpose",
  "literature",
  "hypothesis",
  "methodology",
  "results",
  "discussion",
  "limitations",
  "conclusion",
  "transitions",
];

export interface CitationsAndSimilarityPanelProps {
  isDesktopRuntime: boolean;
  docLanguage: AppLocale;
  docProfile: DocumentProfile;
  contentText: string;
  references: ReferenceRecord[];
  doiResultsByRefId: Record<string, VerifyDoiResult>;
  doiVerifyingRefId: string | null;
  doiError: string | null;
  importError: string | null;
  similarityResult: LocalSimilarityResult | null;
  similarityRunning: boolean;
  similarityError: string | null;
  aiJobEvent: AiJobEvent | null;
  aiBusy: boolean;
  onImportReferencesFile: (file: File) => void;
  onDeleteReference: (id: string) => void;
  onVerifyDoi: (ref: ReferenceRecord, explicitConsent: boolean) => void;
  onInsertTextAtCursor: (text: string) => void;
  onAppendBibliographyEntry: (entryText: string, headingIfMissing: string | null) => void;
  onFocusPlainRange: (startChar: number, endChar: number) => void;
  onRunLocalSimilarity: () => void;
  onCancelAiJob: () => void;
  t: TranslationCatalog;
}

function matchBadgeVariant(type: LocalSimilarityMatch["match_type"]): BadgeVariant {
  switch (type) {
    case "uncited_high_similarity":
      return "danger";
    case "duplicate_paragraph":
      return "mixed";
    case "direct_quote_overlap":
      return "brand";
    default:
      return "neutral";
  }
}

function doiStatusVariant(status: string): BadgeVariant {
  if (status === "verified_crossref" || status === "verified_openalex") return "brand";
  if (status === "not_found") return "mixed";
  if (status === "network_error") return "danger";
  return "neutral";
}

function doiStatusLabel(status: string, t: TranslationCatalog): string {
  switch (status) {
    case "verified_crossref":
      return t.citations.doiStatuses.verified_crossref;
    case "verified_openalex":
      return t.citations.doiStatuses.verified_openalex;
    case "not_found":
      return t.citations.doiStatuses.not_found;
    case "network_error":
      return t.citations.doiStatuses.network_error;
    default:
      return t.citations.doiStatuses.unverified;
  }
}

export function CitationsAndSimilarityPanel({
  isDesktopRuntime,
  docLanguage,
  docProfile,
  contentText,
  references,
  doiResultsByRefId,
  doiVerifyingRefId,
  doiError,
  importError,
  similarityResult,
  similarityRunning,
  similarityError,
  aiJobEvent,
  aiBusy,
  onImportReferencesFile,
  onDeleteReference,
  onVerifyDoi,
  onInsertTextAtCursor,
  onAppendBibliographyEntry,
  onFocusPlainRange,
  onRunLocalSimilarity,
  onCancelAiJob,
  t,
}: CitationsAndSimilarityPanelProps) {
  const [subTab, setSubTab] = useState<CitationsSubTab>("apa7");
  const [refSearch, setRefSearch] = useState("");
  const [doiOptInEnabled, setDoiOptInEnabled] = useState(false);
  const [phraseLang, setPhraseLang] = useState<AppLocale>(docLanguage);
  const [phraseCategory, setPhraseCategory] = useState<PhraseCategory | "all">("all");
  const [phraseSearch, setPhraseSearch] = useState("");

  const refFileInputRef = useRef<HTMLInputElement>(null);
  const refFileInputId = useId();
  const refSearchId = useId();
  const doiOptInId = useId();
  const phraseSearchId = useId();

  const uiLocale: AppLocale = t.metrics.words === "Kelime" ? "tr-TR" : "en-US";

  const apa7Report = useMemo(
    () =>
      analyzeApa7AndStructure({
        text: contentText,
        docLanguage,
        uiLocale,
        profile: docProfile,
        libraryReferences: references,
      }),
    [contentText, docLanguage, docProfile, references, uiLocale],
  );

  const filteredReferences = useMemo(() => {
    const needle = normalizeTurkishForSearch(refSearch);
    if (!needle) return references;
    return references.filter((ref) => {
      const hay = normalizeTurkishForSearch(
        `${ref.title} ${ref.authorsJson} ${ref.year} ${ref.venue} ${ref.doi} ${ref.citekey}`,
      );
      return hay.includes(needle);
    });
  }, [refSearch, references]);

  const filteredPhrases = useMemo(
    () =>
      filterAcademicPhrases({
        language: phraseLang,
        category: phraseCategory,
        query: phraseSearch,
      }),
    [phraseCategory, phraseLang, phraseSearch],
  );

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) {
      onImportReferencesFile(file);
    }
  };

  const bibHeadingToUse = apa7Report.hasBibliographyHeader
    ? null
    : docLanguage === "tr-TR"
      ? "Kaynakça"
      : "References";

  return (
    <div className="space-y-3 text-xs">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Library
            size={15}
            aria-hidden="true"
            className="shrink-0"
            style={{ color: "var(--brand-primary)" }}
          />
          <h2 className="m-0 truncate text-xs font-semibold uppercase tracking-wide">
            {t.citations.heading}
          </h2>
        </div>
        <Badge variant="neutral" className="shrink-0 tabular-nums">
          {references.length}
        </Badge>
      </div>

      {/* Compact 3-way sub-tab switcher */}
      <fieldset className="m-0 border-0 p-0">
        <legend className="visually-hidden">{t.citations.heading}</legend>
        <div className="grid grid-cols-3 gap-1">
          {(["apa7", "library", "similarity"] as const).map((tabKey) => {
            const active = subTab === tabKey;
            return (
              <Button
                key={tabKey}
                size="sm"
                variant={active ? "primary" : "secondary"}
                aria-pressed={active}
                onClick={() => setSubTab(tabKey)}
                className="px-1.5 text-[11px]"
              >
                {t.citations.subtabs[tabKey]}
              </Button>
            );
          })}
        </div>
      </fieldset>

      {/* SUB-TAB 1: APA 7 & MANUSCRIPT STRUCTURE */}
      {subTab === "apa7" && (
        <div className="space-y-3">
          {/* Summary counts */}
          <dl className="m-0 grid grid-cols-3 gap-1.5">
            {(
              [
                [t.citations.inTextCount, apa7Report.inTextCitations.length, false],
                [t.citations.bibCount, apa7Report.bibliographyEntries.length, false],
                [
                  t.citations.missingCount,
                  apa7Report.missingInBibliography.length,
                  apa7Report.missingInBibliography.length > 0,
                ],
                [
                  t.citations.uncitedCount,
                  apa7Report.uncitedInBody.length,
                  apa7Report.uncitedInBody.length > 0,
                ],
                [
                  t.citations.duplicateCount,
                  apa7Report.duplicateEntries.length,
                  apa7Report.duplicateEntries.length > 0,
                ],
                [t.citations.doiValidCount, apa7Report.validDoisCount, false],
              ] as const
            ).map(([label, val, warn]) => (
              <div
                key={label}
                className="rounded-md border p-2"
                style={{
                  borderColor: warn ? "var(--signal-mixed-border)" : "var(--border-subtle)",
                  backgroundColor: "var(--bg-surface)",
                }}
              >
                <dt
                  className="truncate text-[10px]"
                  style={{ color: "var(--text-secondary)" }}
                  title={label}
                >
                  {label}
                </dt>
                <dd className="m-0 mt-0.5 text-sm font-semibold tabular-nums">{val}</dd>
              </div>
            ))}
          </dl>

          {/* Missing citations in bibliography */}
          <section
            aria-labelledby="apa7-missing-heading"
            className="space-y-2 rounded-md border p-2.5"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3
                id="apa7-missing-heading"
                className="m-0 text-[11px] font-semibold uppercase tracking-wide"
                style={{ color: "var(--text-secondary)" }}
              >
                {t.citations.missingHeading}
              </h3>
              <Badge variant={apa7Report.missingInBibliography.length > 0 ? "mixed" : "brand"}>
                {apa7Report.missingInBibliography.length}
              </Badge>
            </div>

            {apa7Report.missingInBibliography.length === 0 ? (
              <p
                className="m-0 flex items-center gap-1.5 text-[11px]"
                style={{ color: "var(--text-secondary)" }}
              >
                <CheckCircle2
                  size={13}
                  aria-hidden="true"
                  style={{ color: "var(--brand-primary)" }}
                />
                {t.citations.missingClean}
              </p>
            ) : (
              <ul className="m-0 list-none space-y-1.5 p-0">
                {apa7Report.missingInBibliography.map((item) => (
                  <li
                    key={`${item.citation.normalizedKey}-${item.citation.startChar}`}
                    className="space-y-1.5 rounded border p-2"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-subtle)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-medium break-words">{item.citation.raw}</span>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          onFocusPlainRange(item.citation.startChar, item.citation.endChar)
                        }
                        className="h-6 px-1.5 text-[10px]"
                      >
                        {t.citations.jumpToCitation}
                      </Button>
                    </div>
                    {item.matchedLibraryRef && (
                      <div
                        className="space-y-1 border-t pt-1.5"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <p
                          className="m-0 line-clamp-2 text-[10px]"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {formatReferenceApa7(item.matchedLibraryRef, docLanguage)}
                        </p>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            if (!item.matchedLibraryRef) return;
                            onAppendBibliographyEntry(
                              formatReferenceApa7(item.matchedLibraryRef, docLanguage),
                              bibHeadingToUse,
                            );
                          }}
                          className="h-6 text-[10px]"
                        >
                          <Plus size={11} aria-hidden="true" />
                          {t.citations.addMatchedToBib}
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Uncited in body */}
          {apa7Report.uncitedInBody.length > 0 && (
            <section
              aria-labelledby="apa7-uncited-heading"
              className="space-y-1.5 rounded-md border p-2.5"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface)",
              }}
            >
              <h3
                id="apa7-uncited-heading"
                className="m-0 text-[11px] font-semibold uppercase tracking-wide"
                style={{ color: "var(--text-secondary)" }}
              >
                {t.citations.uncitedHeading}
              </h3>
              <ul className="m-0 list-none space-y-1 p-0">
                {apa7Report.uncitedInBody.map((entry) => (
                  <li
                    key={`${entry.normalizedKey}-${entry.index}`}
                    className="rounded border p-1.5 text-[11px] leading-snug"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-subtle)",
                    }}
                  >
                    <span className="line-clamp-2">{entry.raw}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Duplicates & Invalid DOIs */}
          {(apa7Report.duplicateEntries.length > 0 || apa7Report.invalidDois.length > 0) && (
            <section
              className="space-y-2 rounded-md border p-2.5"
              style={{
                borderColor: "var(--signal-mixed-border)",
                backgroundColor: "var(--bg-surface)",
              }}
            >
              {apa7Report.duplicateEntries.length > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center gap-1 text-[11px] font-semibold">
                    <AlertTriangle size={12} aria-hidden="true" />
                    {t.citations.duplicatesHeading} ({apa7Report.duplicateEntries.length})
                  </div>
                  {apa7Report.duplicateEntries.map((dup) => (
                    <p
                      key={`dup-${dup.index}-${dup.normalizedKey}`}
                      className="m-0 line-clamp-1 text-[11px]"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {dup.raw}
                    </p>
                  ))}
                </div>
              )}

              {apa7Report.invalidDois.length > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center gap-1 text-[11px] font-semibold">
                    <AlertTriangle size={12} aria-hidden="true" />
                    {t.citations.invalidDoiHeading}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {apa7Report.invalidDois.map((bad) => (
                      <Badge key={bad} variant="danger">
                        {bad}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* APA 7 Format Hints */}
          {apa7Report.formatHints.length > 0 && (
            <section
              aria-labelledby="apa7-hints-heading"
              className="space-y-1.5 rounded-md border p-2.5"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface)",
              }}
            >
              <h3
                id="apa7-hints-heading"
                className="m-0 text-[11px] font-semibold uppercase tracking-wide"
                style={{ color: "var(--text-secondary)" }}
              >
                {t.citations.formatHintsHeading}
              </h3>
              <ul className="m-0 list-none space-y-1.5 p-0">
                {apa7Report.formatHints.map((hint) => (
                  <li
                    key={`${hint.code}-${hint.excerpt}`}
                    className="rounded border p-2 text-[11px] leading-snug"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-subtle)",
                    }}
                  >
                    <div className="font-mono text-[10px] font-semibold">{hint.excerpt}</div>
                    <div className="mt-0.5" style={{ color: "var(--text-secondary)" }}>
                      {hint.message}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Abstract Consistency (when both Özet & Abstract exist) */}
          {apa7Report.abstractConsistency.hasTrAbstract &&
            apa7Report.abstractConsistency.hasEnAbstract && (
              <section
                aria-labelledby="abstract-check-heading"
                className="space-y-1.5 rounded-md border p-2.5"
                style={{
                  borderColor:
                    apa7Report.abstractConsistency.numericMismatch ||
                    apa7Report.abstractConsistency.wordRatioWarning
                      ? "var(--signal-mixed-border)"
                      : "var(--border-subtle)",
                  backgroundColor: "var(--bg-surface)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3
                    id="abstract-check-heading"
                    className="m-0 text-[11px] font-semibold uppercase tracking-wide"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {t.citations.abstractHeading}
                  </h3>
                  <span
                    className="text-[10px] tabular-nums"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    TR {apa7Report.abstractConsistency.trWords} / EN{" "}
                    {apa7Report.abstractConsistency.enWords}
                  </span>
                </div>
                {!apa7Report.abstractConsistency.numericMismatch &&
                !apa7Report.abstractConsistency.wordRatioWarning ? (
                  <p className="m-0 text-[11px]" style={{ color: "var(--text-secondary)" }}>
                    {t.citations.abstractMatchOk}
                  </p>
                ) : (
                  <div className="space-y-1 text-[11px]">
                    {apa7Report.abstractConsistency.numericMismatch && (
                      <p className="m-0 font-medium">{t.citations.abstractNumericWarn}</p>
                    )}
                    {apa7Report.abstractConsistency.wordRatioWarning && (
                      <p className="m-0" style={{ color: "var(--text-secondary)" }}>
                        {t.citations.abstractRatioWarn}
                      </p>
                    )}
                  </div>
                )}
              </section>
            )}

          {/* Structural section checklist */}
          <section
            aria-labelledby="structure-check-heading"
            className="space-y-1.5 rounded-md border p-2.5"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3
                id="structure-check-heading"
                className="m-0 text-[11px] font-semibold uppercase tracking-wide"
                style={{ color: "var(--text-secondary)" }}
              >
                {t.citations.structureHeading}
              </h3>
              <Badge variant="neutral">{t.workspace.profiles[docProfile]}</Badge>
            </div>
            <ul className="m-0 list-none space-y-1 p-0">
              {apa7Report.structuralSections.map((sec) => (
                <li
                  key={sec.key}
                  className="flex items-center justify-between gap-2 rounded px-1.5 py-1 text-[11px]"
                  style={{ backgroundColor: "var(--bg-subtle)" }}
                >
                  <span className="min-w-0 truncate">
                    {uiLocale === "tr-TR" ? sec.labelTr : sec.labelEn}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    {sec.required && (
                      <span className="text-[10px]" style={{ color: "var(--text-secondary)" }}>
                        {t.citations.requiredBadge}
                      </span>
                    )}
                    <Badge variant={sec.present ? "brand" : sec.required ? "mixed" : "neutral"}>
                      {sec.present ? t.citations.presentBadge : t.citations.missingBadge}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* SUB-TAB 2: ZOTERO LIBRARY & LOCAL ACADEMIC PHRASEBANK */}
      {subTab === "library" && (
        <div className="space-y-3">
          {/* Zotero / Local Reference Library */}
          <section
            aria-labelledby="zotero-library-heading"
            className="space-y-2 rounded-md border p-2.5"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3
                id="zotero-library-heading"
                className="m-0 text-[11px] font-semibold uppercase tracking-wide"
                style={{ color: "var(--text-secondary)" }}
              >
                {t.citations.zoteroHeading}
              </h3>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => refFileInputRef.current?.click()}
              >
                <Upload size={12} aria-hidden="true" />
                {t.citations.importButton}
              </Button>
            </div>

            <label htmlFor={refFileInputId} className="visually-hidden">
              {t.citations.importButton}
            </label>
            <input
              ref={refFileInputRef}
              id={refFileInputId}
              type="file"
              accept=".bib,.bibtex,.ris,.json"
              className="visually-hidden"
              onChange={handleFileChange}
            />

            <p className="m-0 text-[10px]" style={{ color: "var(--text-secondary)" }}>
              {t.citations.importFormatsHint}
            </p>

            {importError && <ErrorAlert title={t.diagnostics.errorTitle} message={importError} />}
            {doiError && <ErrorAlert title={t.diagnostics.errorTitle} message={doiError} />}

            {/* Strict Opt-in DOI Lookup Consent Toggle */}
            <div
              className="space-y-1 rounded border p-2 text-[10px]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-subtle)",
              }}
            >
              <label
                htmlFor={doiOptInId}
                className="flex cursor-pointer items-start gap-1.5 font-medium"
              >
                <input
                  id={doiOptInId}
                  type="checkbox"
                  checked={doiOptInEnabled}
                  onChange={(e) => setDoiOptInEnabled(e.target.checked)}
                  className="mt-0.5"
                />
                <span>{t.citations.doiOptInToggleLabel}</span>
              </label>
              <p className="m-0 leading-snug" style={{ color: "var(--text-secondary)" }}>
                {t.citations.doiOptInRequiredNote}
              </p>
            </div>

            {/* Search references */}
            <div className="relative">
              <label htmlFor={refSearchId} className="visually-hidden">
                {t.citations.searchRefPlaceholder}
              </label>
              <Search
                size={12}
                aria-hidden="true"
                className="pointer-events-none absolute left-2 top-2.5"
                style={{ color: "var(--text-secondary)" }}
              />
              <input
                id={refSearchId}
                type="search"
                value={refSearch}
                onChange={(e) => setRefSearch(e.target.value)}
                placeholder={t.citations.searchRefPlaceholder}
                className="min-h-8 w-full rounded border pl-7 pr-2 text-xs"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            {filteredReferences.length === 0 ? (
              <p
                className="m-0 text-[11px] leading-relaxed"
                style={{ color: "var(--text-secondary)" }}
              >
                {t.citations.emptyLibrary}
              </p>
            ) : (
              <ul className="m-0 max-h-64 list-none space-y-1.5 overflow-y-auto p-0">
                {filteredReferences.map((ref) => {
                  const authors = parseAuthorsList(ref.authorsJson);
                  const validDoi = Boolean(ref.doi && isValidDoiSyntax(ref.doi));
                  const doiRes = doiResultsByRefId[ref.id];
                  const statusStr = doiRes?.status ?? ref.verifiedStatus;
                  return (
                    <li
                      key={ref.id}
                      className="space-y-1.5 rounded border p-2 text-[11px]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-subtle)",
                      }}
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="min-w-0">
                          <div className="font-semibold leading-snug">{ref.title}</div>
                          <div
                            className="mt-0.5 text-[10px]"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            {authors.slice(0, 3).join("; ") || ref.citekey}
                            {ref.year ? ` (${ref.year})` : ""}
                            {ref.venue ? ` • ${ref.venue}` : ""}
                          </div>
                        </div>
                        <Badge variant={doiStatusVariant(statusStr)} className="shrink-0">
                          {doiStatusLabel(statusStr, t)}
                        </Badge>
                      </div>

                      {ref.doi && (
                        <div
                          className="truncate font-mono text-[10px]"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          DOI: {ref.doi}
                        </div>
                      )}

                      {doiRes && (
                        <p
                          className="m-0 rounded border p-1.5 text-[10px] leading-snug"
                          style={{
                            borderColor: "var(--border-subtle)",
                            backgroundColor: "var(--bg-surface)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {doiRes.metadata?.title
                            ? `${doiRes.provider_used ?? "DOI"}: ${doiRes.metadata.title} (${doiRes.metadata.year})`
                            : t.citations.doiHonestyNote}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => onInsertTextAtCursor(formatInTextApa7(ref, docLanguage))}
                          className="h-6 px-1.5 text-[10px]"
                        >
                          <Quote size={10} aria-hidden="true" />
                          {t.citations.insertCiteAction}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            onAppendBibliographyEntry(
                              formatReferenceApa7(ref, docLanguage),
                              bibHeadingToUse,
                            )
                          }
                          className="h-6 px-1.5 text-[10px]"
                        >
                          <Plus size={10} aria-hidden="true" />
                          {t.citations.insertBibAction}
                        </Button>
                        {validDoi && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={
                              !doiOptInEnabled ||
                              !isDesktopRuntime ||
                              doiVerifyingRefId !== null ||
                              aiBusy
                            }
                            onClick={() => onVerifyDoi(ref, doiOptInEnabled)}
                            className="h-6 px-1.5 text-[10px]"
                          >
                            <Globe size={10} aria-hidden="true" />
                            {doiVerifyingRefId === ref.id ? "..." : t.citations.verifyDoiAction}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={t.citations.deleteRefAction}
                          onClick={() => onDeleteReference(ref.id)}
                          className="ml-auto h-6 w-6 p-0"
                        >
                          <Trash2 size={11} aria-hidden="true" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Local Academic Phrasebank (TR/EN) */}
          <section
            aria-labelledby="phrasebank-heading"
            className="space-y-2 rounded-md border p-2.5"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <BookOpen size={13} aria-hidden="true" style={{ color: "var(--brand-primary)" }} />
                <h3
                  id="phrasebank-heading"
                  className="m-0 truncate text-[11px] font-semibold uppercase tracking-wide"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {t.citations.phrasebankHeading}
                </h3>
              </div>
              <div className="flex shrink-0 gap-1">
                {(["tr-TR", "en-US"] as const).map((lang) => (
                  <Button
                    key={lang}
                    size="sm"
                    variant={phraseLang === lang ? "primary" : "secondary"}
                    aria-pressed={phraseLang === lang}
                    onClick={() => setPhraseLang(lang)}
                    className="h-6 px-1.5 text-[10px]"
                  >
                    {lang === "tr-TR" ? "TR" : "EN"}
                  </Button>
                ))}
              </div>
            </div>

            <label htmlFor={phraseSearchId} className="visually-hidden">
              {t.citations.phraseSearchPlaceholder}
            </label>
            <input
              id={phraseSearchId}
              type="search"
              value={phraseSearch}
              onChange={(e) => setPhraseSearch(e.target.value)}
              placeholder={t.citations.phraseSearchPlaceholder}
              className="min-h-8 w-full rounded border px-2 text-xs"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />

            <div className="flex flex-wrap gap-1">
              <Button
                size="sm"
                variant={phraseCategory === "all" ? "primary" : "secondary"}
                aria-pressed={phraseCategory === "all"}
                onClick={() => setPhraseCategory("all")}
                className="h-6 px-1.5 text-[10px]"
              >
                {t.citations.phraseAllCategories}
              </Button>
              {PHRASE_CATEGORIES.map((cat) => (
                <Button
                  key={cat}
                  size="sm"
                  variant={phraseCategory === cat ? "primary" : "secondary"}
                  aria-pressed={phraseCategory === cat}
                  onClick={() => setPhraseCategory(cat)}
                  className="h-6 px-1.5 text-[10px]"
                >
                  {t.citations.phraseCategories[cat]}
                </Button>
              ))}
            </div>

            {filteredPhrases.length === 0 ? (
              <p className="m-0 text-[11px]" style={{ color: "var(--text-secondary)" }}>
                {t.citations.phraseEmpty}
              </p>
            ) : (
              <ul className="m-0 max-h-64 list-none space-y-1.5 overflow-y-auto p-0">
                {filteredPhrases.map((phrase) => (
                  <li
                    key={phrase.id}
                    className="space-y-1 rounded border p-2 text-[11px]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-subtle)",
                    }}
                  >
                    <p className="m-0 leading-snug">{phrase.template}</p>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span
                        className="min-w-0 truncate text-[10px]"
                        style={{ color: "var(--text-secondary)" }}
                        title={phrase.usageHint}
                      >
                        {phrase.usageHint}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => onInsertTextAtCursor(phrase.template)}
                        className="h-6 shrink-0 px-1.5 text-[10px]"
                      >
                        <Plus size={10} aria-hidden="true" />
                        {t.citations.insertPhraseAction}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB 3: LOCAL DOCUMENT SIMILARITY */}
      {subTab === "similarity" && (
        <div className="space-y-3">
          {/* Mandatory Scientific Honesty Scope Banner */}
          <div
            className="space-y-1 rounded-md border p-2.5 text-[11px]"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--bg-surface)",
            }}
          >
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle
                size={13}
                aria-hidden="true"
                style={{ color: "var(--signal-mixed-text)" }}
              />
              <span>{t.citations.scopeNoticeTitle}</span>
            </div>
            <p className="m-0 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              {t.citations.scopeNoticeBody}
            </p>
            {!isDesktopRuntime && (
              <p className="m-0 pt-1 text-[10px]" style={{ color: "var(--text-secondary)" }}>
                {t.citations.desktopMinilmHint}
              </p>
            )}
          </div>

          {/* Action bar */}
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              disabled={!contentText.trim() || similarityRunning || aiBusy}
              onClick={onRunLocalSimilarity}
              className="flex-1"
            >
              <FileSearch size={13} aria-hidden="true" />
              {similarityResult ? t.citations.rescanButton : t.citations.scanButton}
            </Button>
            {similarityRunning && (
              <Button size="sm" variant="secondary" onClick={onCancelAiJob}>
                <Square size={11} aria-hidden="true" />
                {t.aiEngine.cancelJob}
              </Button>
            )}
          </div>

          {similarityRunning && aiJobEvent && (
            <div
              className="rounded border p-2 text-[11px]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate">{aiJobEvent.message}</span>
                <span className="tabular-nums">{aiJobEvent.percent}%</span>
              </div>
            </div>
          )}

          {similarityError && (
            <ErrorAlert title={t.diagnostics.errorTitle} message={similarityError} />
          )}

          {!similarityResult ? (
            <EmptyState
              icon={<FileSearch size={18} />}
              title={t.citations.similarityHeading}
              description={t.citations.emptyPromptDesc}
            />
          ) : (
            <div className="space-y-2.5">
              {/* Scan Stats */}
              <dl className="m-0 grid grid-cols-2 gap-1.5">
                {(
                  [
                    [t.citations.statsActiveParas, similarityResult.active_paragraphs],
                    [t.citations.statsCorpusDocs, similarityResult.corpus_documents_scanned],
                    [t.citations.statsDirectQuotes, similarityResult.direct_quote_paragraphs],
                    [t.citations.statsMatches, similarityResult.matches.length],
                  ] as const
                ).map(([label, val]) => (
                  <div
                    key={label}
                    className="rounded-md border p-2"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                    }}
                  >
                    <dt className="text-[10px]" style={{ color: "var(--text-secondary)" }}>
                      {label}
                    </dt>
                    <dd className="m-0 mt-0.5 text-sm font-semibold tabular-nums">{val}</dd>
                  </div>
                ))}
              </dl>

              {similarityResult.matches.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 size={18} />}
                  title={t.citations.cleanResultTitle}
                  description={t.citations.cleanResultDesc}
                />
              ) : (
                <ul className="m-0 list-none space-y-2 p-0">
                  {similarityResult.matches.map((match) => (
                    <li
                      key={match.id}
                      className="space-y-1.5 rounded-md border p-2.5 text-[11px]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-surface)",
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <Badge variant={matchBadgeVariant(match.match_type)}>
                          {t.citations.matchTypes[match.match_type]}
                        </Badge>
                        <div className="flex items-center gap-1 tabular-nums text-[10px]">
                          {match.semantic_similarity !== null && (
                            <Badge variant="neutral">
                              {t.citations.semanticLabel}{" "}
                              {Math.round(match.semantic_similarity * 100)}%
                            </Badge>
                          )}
                          <Badge variant="neutral">
                            {t.citations.lexicalLabel} {Math.round(match.lexical_overlap * 100)}%
                          </Badge>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1 text-[10px]">
                        <span style={{ color: "var(--text-secondary)" }}>
                          {t.citations.targetDocLabel}
                        </span>
                        <span className="font-medium">{match.target_document_title}</span>
                        {match.is_direct_quote && (
                          <Badge variant="brand">{t.citations.directQuoteBadge}</Badge>
                        )}
                        <Badge variant={match.has_citation ? "brand" : "mixed"}>
                          {match.has_citation ? t.citations.citedBadge : t.citations.uncitedBadge}
                        </Badge>
                      </div>

                      <div
                        className="rounded border p-1.5 text-[11px] leading-snug"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-subtle)",
                        }}
                      >
                        <p className="m-0 line-clamp-2">{match.source_excerpt}</p>
                      </div>

                      <div className="flex justify-end">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            onFocusPlainRange(match.source_start_char, match.source_end_char)
                          }
                          className="h-6 text-[10px]"
                        >
                          {t.citations.jumpToPassage}
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
