import { toTurkishLower } from "../../core/turkishLocale";
import type { AppLocale, DocumentProfile, ReferenceRecord } from "../../lib/ipc/schemas";
import { isValidDoiSyntax, normalizeDoi, parseAuthorsList } from "./zoteroParsers";

export interface InTextCitationItem {
  raw: string;
  surname: string;
  normalizedKey: string;
  year: string;
  startChar: number;
  endChar: number;
  style: "parenthetical" | "narrative";
}

export interface BibliographyEntryItem {
  index: number;
  raw: string;
  surname: string;
  normalizedKey: string;
  year: string;
  doi: string | null;
}

export interface Apa7MissingCitation {
  citation: InTextCitationItem;
  matchedLibraryRef: ReferenceRecord | null;
}

export interface Apa7FormatHint {
  code: string;
  message: string;
  excerpt: string;
}

export interface StructuralSectionCheck {
  key: string;
  labelTr: string;
  labelEn: string;
  required: boolean;
  present: boolean;
}

export interface AbstractConsistencyCheck {
  hasTrAbstract: boolean;
  hasEnAbstract: boolean;
  trWords: number;
  enWords: number;
  numericMismatch: boolean;
  wordRatioWarning: boolean;
}

export interface Apa7AnalysisReport {
  inTextCitations: InTextCitationItem[];
  bibliographyEntries: BibliographyEntryItem[];
  hasBibliographyHeader: boolean;
  missingInBibliography: Apa7MissingCitation[];
  uncitedInBody: BibliographyEntryItem[];
  duplicateEntries: BibliographyEntryItem[];
  invalidDois: string[];
  validDoisCount: number;
  formatHints: Apa7FormatHint[];
  structuralSections: StructuralSectionCheck[];
  abstractConsistency: AbstractConsistencyCheck;
}

const BIB_HEADER_RE = /^(?:#{1,3}\s*)?(?:kaynakça|kaynaklar|references|bibliography)\s*$/iu;

const PAREN_GROUP_RE = /\(([^()]{3,140}?\b(?:19\d{2}|20\d{2})[a-z]?[^()]*)\)/gu;
const NARRATIVE_CITE_RE =
  /\b([A-ZÇĞİÖŞÜ][\p{L}'-]{1,28})(?:\s+(?:ve|&|and)\s+[A-ZÇĞİÖŞÜ][\p{L}'-]{1,28}|\s+(?:vd\.|et\s+al\.))?\s*\(((?:19\d{2}|20\d{2})[a-z]?)(?:,\s*(?:s\.|ss\.|p\.|pp\.)\s*\d+(?:[-–]\d+)?)?\)/gu;

const DOI_CANDIDATE_RE = /(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*|\b10\.\d{1,9}\/)[^\s,;)"']+/giu;

function normSurname(raw: string): string {
  return toTurkishLower(raw.normalize("NFC"))
    .replace(/[^a-zçğıöşü0-9]/gu, "")
    .trim();
}

function makeCiteKey(surname: string, year: string): string {
  return `${normSurname(surname)}::${year.toLowerCase()}`;
}

function splitBodyAndBibliography(text: string): {
  body: string;
  bibText: string;
  hasHeader: boolean;
} {
  const lines = text.split("\n");
  let headerIdx = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (BIB_HEADER_RE.test((lines[i] ?? "").trim())) {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx < 0) {
    return { body: text, bibText: "", hasHeader: false };
  }
  return {
    body: lines.slice(0, headerIdx).join("\n"),
    bibText: lines.slice(headerIdx + 1).join("\n"),
    hasHeader: true,
  };
}

function extractInTextCitations(
  body: string,
  docLanguage: AppLocale,
  uiLocale: AppLocale,
): { citations: InTextCitationItem[]; hints: Apa7FormatHint[] } {
  const citations: InTextCitationItem[] = [];
  const hints: Apa7FormatHint[] = [];
  const isTrUi = uiLocale === "tr-TR";

  // 1. Parenthetical citations: supports multi-cite "(Yılmaz, 2024; Demir & Kaya, 2023)"
  PAREN_GROUP_RE.lastIndex = 0;
  let m = PAREN_GROUP_RE.exec(body);
  while (m !== null) {
    const inner = m[1] ?? "";
    const fullRaw = m[0];
    const groupStart = m.index;
    const groupEnd = groupStart + fullRaw.length;

    // Skip pure statistical parentheses without author words
    if (/^[nNpPrRtFBz]\s*[<>=≤≥]/u.test(inner.trim())) {
      m = PAREN_GROUP_RE.exec(body);
      continue;
    }

    const parts = inner
      .split(";")
      .map((p) => p.trim())
      .filter(Boolean);
    for (const part of parts) {
      const yearMatch = /\b((?:19\d{2}|20\d{2})[a-z]?)\b/u.exec(part);
      if (!yearMatch) continue;
      const year = yearMatch[1] ?? "";
      const beforeYear = part.slice(0, yearMatch.index).trim();
      const firstSurnameMatch = /([A-ZÇĞİÖŞÜ][\p{L}'-]{1,28})/u.exec(beforeYear);
      if (!firstSurnameMatch) continue;
      const surname = firstSurnameMatch[1] ?? "";

      citations.push({
        raw: `(${part})`,
        surname,
        normalizedKey: makeCiteKey(surname, year),
        year,
        startChar: groupStart,
        endChar: groupEnd,
        style: "parenthetical",
      });

      // APA 7 style hints
      if (docLanguage === "en-US" && /\band\b/u.test(beforeYear)) {
        hints.push({
          code: "apa7_ampersand_in_parens",
          excerpt: `(${part})`,
          message: isTrUi
            ? 'APA 7 İngilizce parantez içi atıflarda "and" yerine "&" kullanılmalıdır.'
            : 'APA 7 uses "&" instead of "and" inside parenthetical citations.',
        });
      }
      if (docLanguage === "tr-TR" && /\bet\s+al\.?/iu.test(beforeYear)) {
        hints.push({
          code: "apa7_tr_vd_preferred",
          excerpt: `(${part})`,
          message: isTrUi
            ? 'Türkçe APA 7 metinlerde "et al." yerine "vd." kullanımı tutarlılığı artırır.'
            : 'Turkish APA 7 manuscripts typically use "vd." rather than "et al.".',
        });
      }
    }
    m = PAREN_GROUP_RE.exec(body);
  }

  // 2. Narrative citations: "Yılmaz ve Kaya (2024)", "Smith et al. (2023)"
  NARRATIVE_CITE_RE.lastIndex = 0;
  m = NARRATIVE_CITE_RE.exec(body);
  while (m !== null) {
    const surname = m[1] ?? "";
    const year = m[2] ?? "";
    const raw = m[0];
    const startChar = m.index;
    const endChar = startChar + raw.length;

    citations.push({
      raw,
      surname,
      normalizedKey: makeCiteKey(surname, year),
      year,
      startChar,
      endChar,
      style: "narrative",
    });

    if (raw.includes("&")) {
      hints.push({
        code: "apa7_narrative_conjunction",
        excerpt: raw,
        message: isTrUi
          ? 'APA 7 anlatı içi atıflarda "&" yerine "ve" (İngilizcede "and") bağlacı kullanılır.'
          : 'APA 7 narrative citations use "and" (Turkish: "ve") rather than "&".',
      });
    }
    m = NARRATIVE_CITE_RE.exec(body);
  }

  citations.sort((a, b) => a.startChar - b.startChar);
  return { citations, hints };
}

function extractBibliographyEntries(bibText: string): BibliographyEntryItem[] {
  const entries: BibliographyEntryItem[] = [];
  const rawBlocks = bibText
    .split(/\n+/u)
    .map((line) => line.trim())
    .filter((line) => line.length >= 12);

  for (const raw of rawBlocks) {
    const yearMatch =
      /\(((?:19\d{2}|20\d{2})[a-z]?)\)/u.exec(raw) ?? /\b((?:19\d{2}|20\d{2})[a-z]?)\b/u.exec(raw);
    const year = yearMatch?.[1] ?? "";
    const leadSurnameMatch = /^([A-ZÇĞİÖŞÜ][\p{L}'-]{1,28})/u.exec(raw);
    const surname = leadSurnameMatch?.[1] ?? "";
    if (!surname || !year) continue;

    const doiMatch = /\b10\.\d{4,9}\/[^\s,;)"']+/iu.exec(raw);
    entries.push({
      index: entries.length,
      raw,
      surname,
      normalizedKey: makeCiteKey(surname, year),
      year,
      doi: doiMatch ? normalizeDoi(doiMatch[0]) : null,
    });
  }

  return entries;
}

function checkStructuralSections(
  text: string,
  profile: DocumentProfile,
): { sections: StructuralSectionCheck[]; abstractConsistency: AbstractConsistencyCheck } {
  const defs: Array<{
    key: string;
    labelTr: string;
    labelEn: string;
    profiles: DocumentProfile[];
    re: RegExp;
  }> = [
    {
      key: "abstract",
      labelTr: "Özet / Abstract",
      labelEn: "Abstract",
      profiles: ["article", "thesis", "proposal"],
      re: /(?:^|\n)\s*(?:#{1,3}\s*)?(?:özet|abstract)\b/iu,
    },
    {
      key: "intro",
      labelTr: "Giriş / Amaç",
      labelEn: "Introduction / Purpose",
      profiles: ["article", "thesis", "proposal"],
      re: /(?:^|\n)\s*(?:#{1,3}\s*)?(?:giriş|amaç|araştırma(?:nın)?\s+amacı|introduction|background|purpose)\b/iu,
    },
    {
      key: "hypothesis",
      labelTr: "Araştırma Sorusu / Hipotez",
      labelEn: "Research Question / Hypothesis",
      profiles: ["thesis", "proposal"],
      re: /\b(?:araştırma\s+soru\w*|hipotez\w*|problem\s+cümle\w*|research\s+question\w*|hypothes(?:is|es))\b/iu,
    },
    {
      key: "method",
      labelTr: "Yöntem / Örneklem",
      labelEn: "Methodology / Sample",
      profiles: ["article", "thesis", "proposal"],
      re: /(?:^|\n)\s*(?:#{1,3}\s*)?(?:yöntem|metodoloji|gereç\s+ve\s+yöntem|method(?:ology|s)?)\b/iu,
    },
    {
      key: "results",
      labelTr: "Bulgular",
      labelEn: "Results / Findings",
      profiles: ["article", "thesis"],
      re: /(?:^|\n)\s*(?:#{1,3}\s*)?(?:bulgular|sonuçlar\s+ve\s+bulgular|results|findings)\b/iu,
    },
    {
      key: "discussion",
      labelTr: "Tartışma ve Sınırlılıklar",
      labelEn: "Discussion & Limitations",
      profiles: ["article", "thesis"],
      re: /(?:^|\n)\s*(?:#{1,3}\s*)?(?:tartışma|sınırlılık\w*|discussion|limitations)\b/iu,
    },
    {
      key: "conclusion",
      labelTr: "Sonuç ve Öneriler",
      labelEn: "Conclusion",
      profiles: ["article", "thesis"],
      re: /(?:^|\n)\s*(?:#{1,3}\s*)?(?:sonuç|öneriler|conclusion\w*)\b/iu,
    },
    {
      key: "references",
      labelTr: "Kaynakça / References",
      labelEn: "References",
      profiles: ["article", "thesis", "proposal"],
      re: /(?:^|\n)\s*(?:#{1,3}\s*)?(?:kaynakça|kaynaklar|references|bibliography)\b/iu,
    },
  ];

  const sections: StructuralSectionCheck[] = defs.map((d) => ({
    key: d.key,
    labelTr: d.labelTr,
    labelEn: d.labelEn,
    required: d.profiles.includes(profile),
    present: d.re.test(text),
  }));

  // Özet <-> Abstract consistency check when both headings exist
  const trAbsMatch =
    /(?:^|\n)\s*(?:#{1,3}\s*)?özet\s*\n+([\s\S]{20,2500}?)(?=\n\s*(?:#{1,3}\s*)?(?:anahtar|abstract|giriş|introduction|1\.)|$)/iu.exec(
      text,
    );
  const enAbsMatch =
    /(?:^|\n)\s*(?:#{1,3}\s*)?abstract\s*\n+([\s\S]{20,2500}?)(?=\n\s*(?:#{1,3}\s*)?(?:keywords|giriş|introduction|özet|1\.)|$)/iu.exec(
      text,
    );
  const trBody = trAbsMatch?.[1]?.trim() ?? "";
  const enBody = enAbsMatch?.[1]?.trim() ?? "";
  const trWords = trBody ? trBody.split(/\s+/u).filter(Boolean).length : 0;
  const enWords = enBody ? enBody.split(/\s+/u).filter(Boolean).length : 0;

  let numericMismatch = false;
  let wordRatioWarning = false;
  if (trBody && enBody) {
    const trNums = (trBody.match(/\b\d+(?:[.,]\d+)?\b/gu) ?? [])
      .map((n) => n.replace(",", "."))
      .sort();
    const enNums = (enBody.match(/\b\d+(?:[.,]\d+)?\b/gu) ?? [])
      .map((n) => n.replace(",", "."))
      .sort();
    numericMismatch = trNums.join("|") !== enNums.join("|");
    const ratio = Math.max(trWords, enWords) / Math.max(1, Math.min(trWords, enWords));
    wordRatioWarning = ratio > 1.75;
  }

  return {
    sections,
    abstractConsistency: {
      hasTrAbstract: Boolean(trBody),
      hasEnAbstract: Boolean(enBody),
      trWords,
      enWords,
      numericMismatch,
      wordRatioWarning,
    },
  };
}

/**
 * Deterministic APA 7 citation <-> bibliography cross-checker, DOI syntax validator,
 * Zotero library matcher, and academic structure verifier (<10 ms).
 */
export function analyzeApa7AndStructure(params: {
  text: string;
  docLanguage: AppLocale;
  uiLocale: AppLocale;
  profile: DocumentProfile;
  libraryReferences: ReferenceRecord[];
}): Apa7AnalysisReport {
  const { text, docLanguage, uiLocale, profile, libraryReferences } = params;
  const { body, bibText, hasHeader } = splitBodyAndBibliography(text);
  const { citations, hints } = extractInTextCitations(body, docLanguage, uiLocale);
  const bibEntries = hasHeader ? extractBibliographyEntries(bibText) : [];

  const bibKeySet = new Set(bibEntries.map((e) => e.normalizedKey));
  const citedKeySet = new Set(citations.map((c) => c.normalizedKey));

  // Build Zotero library lookup map by (surname::year)
  const libraryByKey = new Map<string, ReferenceRecord>();
  for (const ref of libraryReferences) {
    const authors = parseAuthorsList(ref.authorsJson);
    const first = authors[0] ?? "";
    const surname = first.includes(",")
      ? (first.split(",")[0] ?? "")
      : (first.split(/\s+/u).pop() ?? "");
    if (surname && ref.year) {
      libraryByKey.set(makeCiteKey(surname, ref.year), ref);
    }
  }

  // Missing from Bibliography (deduplicated by citation key)
  const missingSeen = new Set<string>();
  const missingInBibliography: Apa7MissingCitation[] = [];
  for (const cite of citations) {
    if (!bibKeySet.has(cite.normalizedKey) && !missingSeen.has(cite.normalizedKey)) {
      missingSeen.add(cite.normalizedKey);
      missingInBibliography.push({
        citation: cite,
        matchedLibraryRef: libraryByKey.get(cite.normalizedKey) ?? null,
      });
    }
  }

  // Uncited in Body
  const uncitedInBody = bibEntries.filter((entry) => !citedKeySet.has(entry.normalizedKey));

  // Duplicate Bibliography Entries (by DOI or normalizedKey)
  const seenBibDoi = new Set<string>();
  const seenBibKey = new Set<string>();
  const duplicateEntries: BibliographyEntryItem[] = [];
  for (const entry of bibEntries) {
    const dupByDoi = Boolean(entry.doi && seenBibDoi.has(entry.doi.toLowerCase()));
    const dupByKey = seenBibKey.has(entry.normalizedKey);
    if (dupByDoi || dupByKey) {
      duplicateEntries.push(entry);
    } else {
      if (entry.doi) seenBibDoi.add(entry.doi.toLowerCase());
      seenBibKey.add(entry.normalizedKey);
    }
  }

  // DOI syntax scan across full document
  const rawDoiMatches = text.match(DOI_CANDIDATE_RE) ?? [];
  const invalidDois: string[] = [];
  let validDoisCount = 0;
  for (const candidate of rawDoiMatches) {
    const cleaned = normalizeDoi(candidate);
    if (isValidDoiSyntax(cleaned)) {
      validDoisCount += 1;
    } else if (!invalidDois.includes(candidate)) {
      invalidDois.push(candidate);
    }
  }

  const { sections, abstractConsistency } = checkStructuralSections(text, profile);

  return {
    inTextCitations: citations,
    bibliographyEntries: bibEntries,
    hasBibliographyHeader: hasHeader,
    missingInBibliography,
    uncitedInBody,
    duplicateEntries,
    invalidDois,
    validDoisCount,
    formatHints: hints.slice(0, 12),
    structuralSections: sections,
    abstractConsistency,
  };
}
