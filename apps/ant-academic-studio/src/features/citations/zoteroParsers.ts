import type { AppLocale, ReferenceRecord, UpsertReferenceInput } from "../../lib/ipc/schemas";

export const MAX_REFERENCE_FILE_BYTES = 5 * 1024 * 1024; // 5 MB DoS guard
export const MAX_IMPORTED_REFERENCES = 500;

const STRICT_DOI_RE = /^10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+$/u;

export function normalizeDoi(raw: string): string {
  let cleaned = raw.trim();
  if (/^https?:\/\/(?:dx\.)?doi\.org\//iu.test(cleaned)) {
    cleaned = cleaned.replace(/^https?:\/\/(?:dx\.)?doi\.org\//iu, "").trim();
  } else if (/^doi:\s*/iu.test(cleaned)) {
    cleaned = cleaned.replace(/^doi:\s*/iu, "").trim();
  }
  return cleaned.replace(/[.,;)]+$/u, "");
}

export function isValidDoiSyntax(raw: string): boolean {
  const cleaned = normalizeDoi(raw);
  if (!cleaned || cleaned.length > 200 || cleaned.includes("..")) return false;
  return STRICT_DOI_RE.test(cleaned);
}

function makeFallbackCitekey(authors: string[], year: string, title: string, idx: number): string {
  const firstAuthor = authors[0] ?? "ref";
  const surname = (firstAuthor.split(",")[0] ?? firstAuthor.split(/\s+/u).pop() ?? "ref")
    .toLowerCase()
    .replace(/[^a-z0-9]/gu, "");
  const cleanYear = year.replace(/[^0-9]/gu, "").slice(0, 4) || "nd";
  const headWord =
    title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/gu, " ")
      .trim()
      .split(/\s+/u)[0] ?? `item${idx}`;
  return `${surname || "ref"}${cleanYear}${headWord}`.slice(0, 64);
}

function stripOuterBraces(raw: string): string {
  let s = raw.trim();
  while ((s.startsWith("{") && s.endsWith("}")) || (s.startsWith('"') && s.endsWith('"'))) {
    s = s.slice(1, -1).trim();
  }
  return s.replace(/\s+/gu, " ").replace(/[{}]/gu, "");
}

function parseBibtexAuthors(raw: string): string[] {
  return stripOuterBraces(raw)
    .split(/\s+and\s+/iu)
    .map((a) => a.trim())
    .filter(Boolean)
    .slice(0, 20);
}

/**
 * Pure, zero-dependency, DoS-bounded BibTeX (`.bib`) parser compatible with Zotero exports.
 */
export function parseBibtex(rawText: string): UpsertReferenceInput[] {
  if (rawText.length > MAX_REFERENCE_FILE_BYTES) {
    throw new Error("Reference file exceeds 5 MB security limit.");
  }
  const results: UpsertReferenceInput[] = [];
  let pos = 0;

  while (pos < rawText.length && results.length < MAX_IMPORTED_REFERENCES) {
    const atIdx = rawText.indexOf("@", pos);
    if (atIdx < 0) break;

    const openBrace = rawText.indexOf("{", atIdx);
    if (openBrace < 0) break;

    const entryType = rawText
      .slice(atIdx + 1, openBrace)
      .trim()
      .toLowerCase();
    if (entryType === "comment" || entryType === "preamble" || entryType === "string") {
      pos = openBrace + 1;
      continue;
    }

    // Match balanced braces cleanly
    let depth = 1;
    let cursor = openBrace + 1;
    while (cursor < rawText.length && depth > 0) {
      const ch = rawText[cursor];
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
      cursor += 1;
    }
    if (depth !== 0) break;

    const body = rawText.slice(openBrace + 1, cursor - 1).trim();
    pos = cursor;

    const firstComma = body.indexOf(",");
    if (firstComma < 0) continue;
    const citekey = body.slice(0, firstComma).trim();
    const fieldsRaw = body.slice(firstComma + 1);

    const fields: Record<string, string> = {};
    let fPos = 0;
    while (fPos < fieldsRaw.length) {
      while (fPos < fieldsRaw.length && /[\s,]/u.test(fieldsRaw[fPos] ?? "")) fPos += 1;
      if (fPos >= fieldsRaw.length) break;

      const eqIdx = fieldsRaw.indexOf("=", fPos);
      if (eqIdx < 0) break;
      const key = fieldsRaw.slice(fPos, eqIdx).trim().toLowerCase();
      let vPos = eqIdx + 1;
      while (vPos < fieldsRaw.length && /\s/u.test(fieldsRaw[vPos] ?? "")) vPos += 1;
      if (vPos >= fieldsRaw.length) break;

      let value = "";
      const opener = fieldsRaw[vPos];
      if (opener === "{") {
        let d = 1;
        let end = vPos + 1;
        while (end < fieldsRaw.length && d > 0) {
          if (fieldsRaw[end] === "{") d += 1;
          else if (fieldsRaw[end] === "}") d -= 1;
          end += 1;
        }
        value = fieldsRaw.slice(vPos + 1, Math.max(vPos + 1, end - 1));
        fPos = end;
      } else if (opener === '"') {
        let end = vPos + 1;
        while (end < fieldsRaw.length) {
          if (fieldsRaw[end] === '"' && fieldsRaw[end - 1] !== "\\") {
            end += 1;
            break;
          }
          end += 1;
        }
        value = fieldsRaw.slice(vPos + 1, Math.max(vPos + 1, end - 1));
        fPos = end;
      } else {
        const nextComma = fieldsRaw.indexOf(",", vPos);
        const end = nextComma < 0 ? fieldsRaw.length : nextComma;
        value = fieldsRaw.slice(vPos, end).trim();
        fPos = end;
      }

      if (key) {
        fields[key] = stripOuterBraces(value);
      }
    }

    const title = fields.title ?? "";
    if (!title) continue;
    const authors = fields.author ? parseBibtexAuthors(fields.author) : [];
    const yearMatch = /\b(?:19|20)\d{2}\b/u.exec(fields.year ?? fields.date ?? "");
    const year = yearMatch?.[0] ?? "";
    const venue = fields.journal ?? fields.booktitle ?? fields.publisher ?? "";
    const doi = fields.doi ? normalizeDoi(fields.doi) : "";

    results.push({
      citekey: citekey || makeFallbackCitekey(authors, year, title, results.length),
      title: title.slice(0, 600),
      authorsJson: JSON.stringify(authors),
      year,
      venue: venue.slice(0, 240),
      doi: doi.slice(0, 200),
      cslJson: JSON.stringify({
        id: citekey,
        type: entryType,
        title,
        author: authors,
        year,
        venue,
        volume: fields.volume ?? "",
        issue: fields.number ?? "",
        page: fields.pages ?? "",
        DOI: doi,
      }),
      sourceFormat: "bibtex",
    });
  }

  return results;
}

/**
 * Pure, zero-dependency RIS (`.ris`) parser compatible with Zotero & Mendeley exports.
 */
export function parseRis(rawText: string): UpsertReferenceInput[] {
  if (rawText.length > MAX_REFERENCE_FILE_BYTES) {
    throw new Error("Reference file exceeds 5 MB security limit.");
  }
  const results: UpsertReferenceInput[] = [];
  const lines = rawText.split(/\r?\n/u);

  let authors: string[] = [];
  let title = "";
  let year = "";
  let venue = "";
  let doi = "";
  let volume = "";
  let issue = "";
  let startPage = "";
  let endPage = "";
  let inRecord = false;

  const flush = () => {
    if (!title.trim() || results.length >= MAX_IMPORTED_REFERENCES) return;
    const page = startPage && endPage ? `${startPage}-${endPage}` : startPage;
    const citekey = makeFallbackCitekey(authors, year, title, results.length);
    results.push({
      citekey,
      title: title.trim().slice(0, 600),
      authorsJson: JSON.stringify(authors),
      year,
      venue: venue.trim().slice(0, 240),
      doi: normalizeDoi(doi).slice(0, 200),
      cslJson: JSON.stringify({
        id: citekey,
        title: title.trim(),
        author: authors,
        year,
        venue: venue.trim(),
        volume,
        issue,
        page,
        DOI: normalizeDoi(doi),
      }),
      sourceFormat: "ris",
    });
  };

  for (const line of lines) {
    const tagMatch = /^([A-Z0-9]{2})\s*-\s*(.*)$/u.exec(line.trim());
    if (!tagMatch) continue;
    const tag = tagMatch[1] ?? "";
    const val = (tagMatch[2] ?? "").trim();

    if (tag === "TY") {
      if (inRecord) flush();
      authors = [];
      title = "";
      year = "";
      venue = "";
      doi = "";
      volume = "";
      issue = "";
      startPage = "";
      endPage = "";
      inRecord = true;
    } else if (tag === "ER") {
      if (inRecord) flush();
      inRecord = false;
    } else if (inRecord) {
      if (tag === "AU" || tag === "A1") {
        if (val) authors.push(val);
      } else if ((tag === "TI" || tag === "T1") && !title) {
        title = val;
      } else if ((tag === "PY" || tag === "Y1" || tag === "DA") && !year) {
        const ym = /\b(?:19|20)\d{2}\b/u.exec(val);
        if (ym) year = ym[0];
      } else if ((tag === "JO" || tag === "JF" || tag === "T2") && !venue) {
        venue = val;
      } else if (tag === "DO" && !doi) {
        doi = val;
      } else if (tag === "VL" && !volume) {
        volume = val;
      } else if (tag === "IS" && !issue) {
        issue = val;
      } else if (tag === "SP" && !startPage) {
        startPage = val;
      } else if (tag === "EP" && !endPage) {
        endPage = val;
      }
    }
  }
  if (inRecord) flush();

  return results;
}

/**
 * Pure Zotero CSL-JSON (`.json`) parser.
 */
export function parseCslJson(rawText: string): UpsertReferenceInput[] {
  if (rawText.length > MAX_REFERENCE_FILE_BYTES) {
    throw new Error("Reference file exceeds 5 MB security limit.");
  }
  const parsed: unknown = JSON.parse(rawText);
  const arr = Array.isArray(parsed)
    ? parsed
    : typeof parsed === "object" && parsed !== null
      ? [parsed]
      : [];

  const results: UpsertReferenceInput[] = [];
  for (const item of arr) {
    if (results.length >= MAX_IMPORTED_REFERENCES) break;
    if (typeof item !== "object" || item === null) continue;
    const obj = item as Record<string, unknown>;
    const title = typeof obj.title === "string" ? obj.title.trim() : "";
    if (!title) continue;

    const authors: string[] = [];
    if (Array.isArray(obj.author)) {
      for (const a of obj.author.slice(0, 20)) {
        if (typeof a === "string" && a.trim()) {
          authors.push(a.trim());
        } else if (typeof a === "object" && a !== null) {
          const ao = a as Record<string, unknown>;
          const family = typeof ao.family === "string" ? ao.family.trim() : "";
          const given = typeof ao.given === "string" ? ao.given.trim() : "";
          const literal = typeof ao.literal === "string" ? ao.literal.trim() : "";
          if (family && given) authors.push(`${family}, ${given}`);
          else if (family) authors.push(family);
          else if (literal) authors.push(literal);
        }
      }
    }

    let year = "";
    const issued = obj.issued as Record<string, unknown> | undefined;
    if (issued && Array.isArray(issued["date-parts"])) {
      const firstPart = issued["date-parts"][0];
      if (Array.isArray(firstPart) && firstPart[0] != null) {
        year = String(firstPart[0]).slice(0, 4);
      }
    } else if (typeof obj.year === "string" || typeof obj.year === "number") {
      year = String(obj.year).slice(0, 4);
    }

    const venue =
      typeof obj["container-title"] === "string"
        ? obj["container-title"].trim()
        : typeof obj.publisher === "string"
          ? obj.publisher.trim()
          : "";
    const doiRaw =
      typeof obj.DOI === "string" ? obj.DOI : typeof obj.doi === "string" ? obj.doi : "";
    const doi = normalizeDoi(doiRaw);
    const idRaw = typeof obj.id === "string" && obj.id.trim() ? obj.id.trim() : "";

    results.push({
      citekey: idRaw || makeFallbackCitekey(authors, year, title, results.length),
      title: title.slice(0, 600),
      authorsJson: JSON.stringify(authors),
      year,
      venue: venue.slice(0, 240),
      doi: doi.slice(0, 200),
      cslJson: JSON.stringify(obj),
      sourceFormat: "csl_json",
    });
  }

  return results;
}

export function parseReferenceFile(filename: string, rawText: string): UpsertReferenceInput[] {
  const lower = filename.trim().toLowerCase();
  if (lower.endsWith(".bib") || lower.endsWith(".bibtex")) {
    return parseBibtex(rawText);
  }
  if (lower.endsWith(".ris")) {
    return parseRis(rawText);
  }
  if (lower.endsWith(".json")) {
    return parseCslJson(rawText);
  }
  // Auto-detect fallback
  const trimmed = rawText.trimStart();
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) return parseCslJson(rawText);
  if (/^TY\s*-/mu.test(trimmed)) return parseRis(rawText);
  if (trimmed.includes("@")) return parseBibtex(rawText);
  throw new Error(
    "Unsupported reference format. Expected .bib (BibTeX), .ris (RIS), or .json (CSL-JSON).",
  );
}

export function parseAuthorsList(authorsJson: string): string[] {
  try {
    const parsed: unknown = JSON.parse(authorsJson);
    if (Array.isArray(parsed)) {
      return parsed.filter((x): x is string => typeof x === "string" && x.trim().length > 0);
    }
  } catch {
    // fallback
  }
  return [];
}

function extractSurname(author: string): string {
  const trimmed = author.trim();
  if (trimmed.includes(",")) {
    return trimmed.split(",")[0]?.trim() || trimmed;
  }
  const parts = trimmed.split(/\s+/u).filter(Boolean);
  return parts[parts.length - 1] ?? trimmed;
}

function formatSingleApaAuthor(author: string): string {
  const trimmed = author.trim();
  if (!trimmed) return "";
  if (trimmed.includes(",")) {
    const [last, rest = ""] = trimmed.split(",");
    const initials = rest
      .trim()
      .split(/[\s-]+/u)
      .filter(Boolean)
      .map((p) => `${p[0]?.toUpperCase() ?? ""}.`)
      .join(" ");
    return initials ? `${last?.trim() ?? ""}, ${initials}` : (last?.trim() ?? "");
  }
  const parts = trimmed.split(/\s+/u).filter(Boolean);
  if (parts.length === 1) return parts[0] ?? "";
  const last = parts[parts.length - 1] ?? "";
  const initials = parts
    .slice(0, -1)
    .map((p) => `${p[0]?.toUpperCase() ?? ""}.`)
    .join(" ");
  return `${last}, ${initials}`;
}

/**
 * Formats an APA 7 parenthetical in-text citation such as `(Yılmaz & Kaya, 2024)` or `(Smith et al., 2023)`.
 */
export function formatInTextApa7(ref: ReferenceRecord, locale: AppLocale): string {
  const authors = parseAuthorsList(ref.authorsJson);
  const year = ref.year.trim() || (locale === "tr-TR" ? "t.y." : "n.d.");

  if (authors.length === 0) {
    return `(${ref.title.slice(0, 32)}, ${year})`;
  }
  if (authors.length === 1) {
    return `(${extractSurname(authors[0] ?? "")}, ${year})`;
  }
  if (authors.length === 2) {
    return `(${extractSurname(authors[0] ?? "")} & ${extractSurname(authors[1] ?? "")}, ${year})`;
  }
  const etAl = locale === "tr-TR" ? "vd." : "et al.";
  return `(${extractSurname(authors[0] ?? "")} ${etAl}, ${year})`;
}

/**
 * Formats a clean APA 7 bibliography reference entry.
 */
export function formatReferenceApa7(ref: ReferenceRecord, locale: AppLocale): string {
  const authors = parseAuthorsList(ref.authorsJson).map(formatSingleApaAuthor).filter(Boolean);
  const year = ref.year.trim() || (locale === "tr-TR" ? "t.y." : "n.d.");

  let authorBlock = "";
  if (authors.length === 1) {
    authorBlock = authors[0] ?? "";
  } else if (authors.length > 1 && authors.length <= 20) {
    authorBlock = `${authors.slice(0, -1).join(", ")}, & ${authors[authors.length - 1] ?? ""}`;
  } else if (authors.length > 20) {
    authorBlock = `${authors.slice(0, 19).join(", ")}, ... ${authors[authors.length - 1] ?? ""}`;
  }

  let volIssuePage = "";
  try {
    const csl = JSON.parse(ref.cslJson) as Record<string, unknown>;
    const vol = typeof csl.volume === "string" ? csl.volume.trim() : "";
    const iss = typeof csl.issue === "string" ? csl.issue.trim() : "";
    const page = typeof csl.page === "string" ? csl.page.trim() : "";
    if (vol) {
      volIssuePage = iss ? `, ${vol}(${iss})` : `, ${vol}`;
      if (page) volIssuePage += `, ${page}`;
    } else if (page) {
      volIssuePage = `, ${page}`;
    }
  } catch {
    // ignore malformed optional csl metadata
  }

  const venuePart = ref.venue.trim() ? ` ${ref.venue.trim()}${volIssuePage}.` : "";
  const doiPart = ref.doi.trim() ? ` https://doi.org/${normalizeDoi(ref.doi)}` : "";
  const cleanTitle = ref.title.trim().replace(/\.+$/u, "");

  return authorBlock
    ? `${authorBlock} (${year}). ${cleanTitle}.${venuePart}${doiPart}`
    : `${cleanTitle} (${year}).${venuePart}${doiPart}`;
}
