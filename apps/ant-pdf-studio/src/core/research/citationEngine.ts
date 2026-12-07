import type { CitationStyle, SourceMetadata } from '../storage/types';
import { createId } from '../storage/workspaceStore';
import { compareTurkishStrings, normalizeUnicode } from '../text/turkishLocale';

export interface ExtractedHeuristics {
  doi?: string;
  isbn?: string;
  year?: string;
}

const DOI_RE = /\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)\b/;
const ISBN_RE = /\bISBN(?:-1[03])?:?\s*((?:97[89][-\s]?)?\d{1,5}[-\s]?\d{1,7}[-\s]?\d{1,7}[-\s]?[\dXx])\b/i;
const YEAR_RE = /\b((?:19|20)\d{2})\b/;

/**
 * Extracts strictly observable bibliographic identifiers (DOI, ISBN, Year) from text.
 * NEVER fabricates or guesses missing fields.
 */
export function extractBibliographicHeuristics(sampleText: string): ExtractedHeuristics {
  const result: ExtractedHeuristics = {};
  if (!sampleText) return result;

  const doiMatch = sampleText.match(DOI_RE);
  if (doiMatch) {
    result.doi = doiMatch[1].replace(/[.,;)\]]+$/, '');
  }

  const isbnMatch = sampleText.match(ISBN_RE);
  if (isbnMatch) {
    result.isbn = isbnMatch[1].trim();
  }

  const yearMatch = sampleText.match(YEAR_RE);
  if (yearMatch) {
    const yr = Number(yearMatch[1]);
    if (yr >= 1900 && yr <= new Date().getFullYear() + 1) {
      result.year = String(yr);
    }
  }

  return result;
}

/**
 * Formats an inline citation label for a source passage without inventing missing data.
 */
export function formatInlineCitation(
  source: Partial<SourceMetadata> | null | undefined,
  pageNumber?: number,
  printedPageLabel?: string,
  style: CitationStyle = 'apa7',
  locale: 'tr-TR' | 'en-US' = 'tr-TR',
  customTemplate?: string,
): string {
  const pageToken = printedPageLabel?.trim() || (pageNumber ? String(pageNumber) : '');
  const pagePrefix = locale === 'tr-TR' ? 's.' : 'p.';

  const authors = source?.authors?.filter((a) => a.trim().length > 0) ?? [];
  const authorLabel =
    authors.length === 0
      ? source?.title?.trim() || source?.fileName?.replace(/\.pdf$/i, '') || (locale === 'tr-TR' ? 'Bilinmeyen Kaynak' : 'Unknown Source')
      : authors.length === 1
        ? extractLastName(authors[0])
        : authors.length === 2
          ? `${extractLastName(authors[0])} & ${extractLastName(authors[1])}`
          : `${extractLastName(authors[0])} ${locale === 'tr-TR' ? 'vd.' : 'et al.'}`;

  const yearLabel = source?.year?.trim() || '';

  if (customTemplate && customTemplate.trim().length > 0) {
    return customTemplate
      .replace(/\{author\}/g, authorLabel)
      .replace(/\{year\}/g, yearLabel || (locale === 'tr-TR' ? 't.y.' : 'n.d.'))
      .replace(/\{page\}/g, pageToken || '?')
      .replace(/\{title\}/g, source?.title?.trim() || source?.fileName || '')
      .replace(/\{file\}/g, source?.fileName || '');
  }

  switch (style) {
    case 'mla': {
      return pageToken ? `(${authorLabel} ${pageToken})` : `(${authorLabel})`;
    }
    case 'ieee': {
      return pageToken ? `[${authorLabel}, ${pagePrefix} ${pageToken}]` : `[${authorLabel}]`;
    }
    case 'vancouver': {
      return pageToken
        ? `(${authorLabel}${yearLabel ? ` ${yearLabel}` : ''}; ${pagePrefix} ${pageToken})`
        : `(${authorLabel}${yearLabel ? ` ${yearLabel}` : ''})`;
    }
    case 'chicago': {
      const parts = [authorLabel, yearLabel].filter(Boolean).join(' ');
      return pageToken ? `(${parts}, ${pageToken})` : `(${parts})`;
    }
    case 'harvard':
    case 'apa7':
    default: {
      const parts: string[] = [authorLabel];
      if (yearLabel) parts.push(yearLabel);
      if (pageToken) parts.push(`${pagePrefix} ${pageToken}`);
      return `(${parts.join(', ')})`;
    }
  }
}

function extractLastName(fullName: string): string {
  const cleaned = normalizeUnicode(fullName.trim());
  if (!cleaned) return '';
  if (cleaned.includes(',')) {
    return cleaned.split(',')[0].trim();
  }
  const parts = cleaned.split(/\s+/);
  return parts[parts.length - 1] ?? cleaned;
}

function formatAuthorApa(name: string): string {
  const cleaned = normalizeUnicode(name.trim());
  if (!cleaned) return '';
  if (cleaned.includes(',')) {
    const [last, rest] = cleaned.split(',', 2);
    const initials = (rest ?? '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((p) => `${p[0].toLocaleUpperCase('tr-TR')}.`)
      .join(' ');
    return initials ? `${last.trim()}, ${initials}` : last.trim();
  }
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0];
  const last = parts[parts.length - 1];
  const initials = parts
    .slice(0, -1)
    .map((p) => `${p[0].toLocaleUpperCase('tr-TR')}.`)
    .join(' ');
  return `${last}, ${initials}`;
}

/**
 * Generates a full bibliography entry in APA 7, MLA, Chicago, Harvard, IEEE, or Vancouver format.
 * Explicitly omits unavailable fields rather than fabricating placeholders.
 */
export function formatBibliographyEntry(
  source: SourceMetadata,
  style: CitationStyle,
  index = 1,
): string {
  const authors = source.authors.filter((a) => a.trim().length > 0);
  const title = source.title?.trim() || source.fileName;
  const year = source.year?.trim();
  const journal = source.journal?.trim();
  const volume = source.volume?.trim();
  const issue = source.issue?.trim();
  const pages = source.pages?.trim();
  const doi = source.doi?.trim();
  const publisher = source.publisher?.trim();

  switch (style) {
    case 'apa7': {
      const authorStr = authors.map(formatAuthorApa).join(', ');
      const parts: string[] = [];
      if (authorStr) parts.push(`${authorStr}`);
      if (year) parts.push(`(${year}).`);
      parts.push(`${title}.`);
      if (journal) {
        let jPart = journal;
        if (volume) jPart += `, ${volume}${issue ? `(${issue})` : ''}`;
        if (pages) jPart += `, ${pages}`;
        parts.push(`${jPart}.`);
      } else if (publisher) {
        parts.push(`${publisher}.`);
      }
      if (doi) parts.push(`https://doi.org/${doi}`);
      return parts.join(' ');
    }
    case 'mla': {
      const authorStr = authors.join(', ');
      const parts: string[] = [];
      if (authorStr) parts.push(`${authorStr}.`);
      parts.push(`"${title}."`);
      if (journal) parts.push(`${journal},`);
      if (volume) parts.push(`vol. ${volume},`);
      if (issue) parts.push(`no. ${issue},`);
      if (year) parts.push(`${year},`);
      if (pages) parts.push(`pp. ${pages}.`);
      if (doi) parts.push(`https://doi.org/${doi}.`);
      return parts.join(' ').replace(/,\s*$/, '.');
    }
    case 'chicago': {
      const authorStr = authors.join(', ');
      const parts: string[] = [];
      if (authorStr) parts.push(`${authorStr}.`);
      if (year) parts.push(`${year}.`);
      parts.push(`"${title}."`);
      if (journal) {
        let j = journal;
        if (volume) j += ` ${volume}`;
        if (issue) j += `, no. ${issue}`;
        if (pages) j += `: ${pages}`;
        parts.push(`${j}.`);
      } else if (publisher) {
        parts.push(`${publisher}.`);
      }
      if (doi) parts.push(`https://doi.org/${doi}.`);
      return parts.join(' ');
    }
    case 'harvard': {
      const authorStr = authors.map(formatAuthorApa).join(', ');
      const parts: string[] = [];
      if (authorStr) parts.push(authorStr);
      if (year) parts.push(`(${year})`);
      parts.push(`'${title}',`);
      if (journal) parts.push(`${journal},`);
      if (volume) parts.push(`${volume}${issue ? `(${issue})` : ''},`);
      if (pages) parts.push(`pp. ${pages}.`);
      if (doi) parts.push(`doi:${doi}.`);
      return parts.join(' ').replace(/,\s*$/, '.');
    }
    case 'ieee': {
      const authorStr = authors.join(', ');
      const parts: string[] = [`[${index}]`];
      if (authorStr) parts.push(`${authorStr},`);
      parts.push(`"${title},"`);
      if (journal) parts.push(`${journal},`);
      if (volume) parts.push(`vol. ${volume},`);
      if (issue) parts.push(`no. ${issue},`);
      if (pages) parts.push(`pp. ${pages},`);
      if (year) parts.push(`${year}.`);
      if (doi) parts.push(`doi: ${doi}.`);
      return parts.join(' ');
    }
    case 'vancouver': {
      const authorStr = authors.join(', ');
      const parts: string[] = [`${index}.`];
      if (authorStr) parts.push(`${authorStr}.`);
      parts.push(`${title}.`);
      if (journal) {
        let j = `${journal}.`;
        if (year) j += ` ${year}`;
        if (volume) j += `;${volume}${issue ? `(${issue})` : ''}`;
        if (pages) j += `:${pages}`;
        parts.push(`${j}.`);
      } else if (year) {
        parts.push(`${year}.`);
      }
      if (doi) parts.push(`doi:${doi}`);
      return parts.join(' ');
    }
  }
}

export function sortSourcesAlphabetically(sources: SourceMetadata[]): SourceMetadata[] {
  return [...sources].sort((a, b) => {
    const keyA = a.authors[0] || a.title || a.fileName;
    const keyB = b.authors[0] || b.title || b.fileName;
    return compareTurkishStrings(keyA, keyB);
  });
}

export function detectDuplicateSource(
  candidate: Partial<Pick<SourceMetadata, 'doi' | 'isbn' | 'fileHash' | 'title'>>,
  existing: SourceMetadata[],
): SourceMetadata | undefined {
  return existing.find((s) => {
    if (candidate.doi && s.doi && candidate.doi.toLowerCase() === s.doi.toLowerCase()) return true;
    if (candidate.isbn && s.isbn && candidate.isbn.replace(/[-\s]/g, '') === s.isbn.replace(/[-\s]/g, '')) return true;
    if (candidate.fileHash && s.fileHash && candidate.fileHash === s.fileHash) return true;
    if (
      candidate.title &&
      s.title &&
      candidate.title.trim().length > 8 &&
      candidate.title.trim().toLocaleLowerCase('tr-TR') === s.title.trim().toLocaleLowerCase('tr-TR')
    ) {
      return true;
    }
    return false;
  });
}

/**
 * Exports sources to BibTeX (.bib) compatible with Zotero, LaTeX, JabRef.
 */
export function exportToBibtex(sources: SourceMetadata[]): string {
  return sources
    .map((s, idx) => {
      const firstAuthor = s.authors[0] ? extractLastName(s.authors[0]).replace(/[^a-zA-Z0-9]/g, '') : 'source';
      const citeKey = `${firstAuthor.toLowerCase() || 'ref'}${s.year || ''}_${idx + 1}`;
      const type = s.journal ? 'article' : s.isbn ? 'book' : 'misc';
      const lines = [`@${type}{${citeKey},`];
      if (s.title) lines.push(`  title = {${escapeBib(s.title)}},`);
      if (s.authors.length > 0) lines.push(`  author = {${s.authors.map(escapeBib).join(' and ')}},`);
      if (s.year) lines.push(`  year = {${escapeBib(s.year)}},`);
      if (s.journal) lines.push(`  journal = {${escapeBib(s.journal)}},`);
      if (s.volume) lines.push(`  volume = {${escapeBib(s.volume)}},`);
      if (s.issue) lines.push(`  number = {${escapeBib(s.issue)}},`);
      if (s.pages) lines.push(`  pages = {${escapeBib(s.pages)}},`);
      if (s.publisher) lines.push(`  publisher = {${escapeBib(s.publisher)}},`);
      if (s.doi) lines.push(`  doi = {${escapeBib(s.doi)}},`);
      if (s.isbn) lines.push(`  isbn = {${escapeBib(s.isbn)}},`);
      lines.push('}');
      return lines.join('\n');
    })
    .join('\n\n');
}

function escapeBib(v: string): string {
  return v.replace(/[{}]/g, '');
}

/**
 * Parses BibTeX (.bib) entries into SourceMetadata records.
 */
export function parseBibtex(raw: string, workspaceId: string): SourceMetadata[] {
  const results: SourceMetadata[] = [];
  const entryRe = /@\w+\s*\{\s*[^,]+,([\s\S]*?)\n\s*\}/g;
  let match: RegExpExecArray | null;

  while ((match = entryRe.exec(raw)) !== null) {
    const body = match[1];
    const fields: Record<string, string> = {};
    const fieldRe = /(\w+)\s*=\s*(?:\{([\s\S]*?)\}|"([\s\S]*?)"|(\d+))\s*,?/g;
    let fm: RegExpExecArray | null;
    while ((fm = fieldRe.exec(body)) !== null) {
      const key = fm[1].toLowerCase();
      const val = (fm[2] ?? fm[3] ?? fm[4] ?? '').replace(/\s+/g, ' ').trim();
      fields[key] = val;
    }

    const authors = fields.author
      ? fields.author
          .split(/\s+and\s+/i)
          .map((a) => a.trim())
          .filter(Boolean)
      : [];

    const now = Date.now();
    results.push({
      id: createId('cit'),
      workspaceId,
      fileName: fields.title ? `${fields.title.slice(0, 60)}.bib` : 'imported.bib',
      fileHash: '',
      title: fields.title,
      authors,
      year: fields.year,
      journal: fields.journal || fields.booktitle,
      volume: fields.volume,
      issue: fields.number,
      pages: fields.pages,
      publisher: fields.publisher,
      doi: fields.doi,
      isbn: fields.isbn,
      url: fields.url,
      verificationStatus: 'verified',
      tags: ['bibtex-import'],
      readingStatus: 'unread',
      favorite: false,
      addedAt: now,
      updatedAt: now,
    });
  }
  return results;
}

/**
 * Exports sources to RIS (.ris) compatible with Zotero, EndNote, Mendeley.
 */
export function exportToRis(sources: SourceMetadata[]): string {
  return sources
    .map((s) => {
      const lines: string[] = [`TY  - ${s.journal ? 'JOUR' : s.isbn ? 'BOOK' : 'GEN'}`];
      if (s.title) lines.push(`TI  - ${s.title}`);
      for (const author of s.authors) {
        lines.push(`AU  - ${author}`);
      }
      if (s.year) lines.push(`PY  - ${s.year}`);
      if (s.journal) lines.push(`JO  - ${s.journal}`);
      if (s.volume) lines.push(`VL  - ${s.volume}`);
      if (s.issue) lines.push(`IS  - ${s.issue}`);
      if (s.pages) {
        const [sp, ep] = s.pages.split(/[-–]/);
        if (sp) lines.push(`SP  - ${sp.trim()}`);
        if (ep) lines.push(`EP  - ${ep.trim()}`);
      }
      if (s.publisher) lines.push(`PB  - ${s.publisher}`);
      if (s.doi) lines.push(`DO  - ${s.doi}`);
      if (s.isbn) lines.push(`SN  - ${s.isbn}`);
      lines.push('ER  - ');
      return lines.join('\n');
    })
    .join('\n\n');
}

/**
 * Parses RIS (.ris) files into SourceMetadata records.
 */
export function parseRis(raw: string, workspaceId: string): SourceMetadata[] {
  const blocks = raw.split(/\nER\s*-\s*/);
  const results: SourceMetadata[] = [];

  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    const authors: string[] = [];
    let title: string | undefined;
    let year: string | undefined;
    let journal: string | undefined;
    let volume: string | undefined;
    let issue: string | undefined;
    let sp: string | undefined;
    let ep: string | undefined;
    let publisher: string | undefined;
    let doi: string | undefined;
    let isbn: string | undefined;

    for (const line of lines) {
      const m = line.match(/^([A-Z0-9]{2})\s{1,2}-\s(.*)$/);
      if (!m) continue;
      const [, tag, val] = m;
      const v = val.trim();
      if (!v) continue;
      if (tag === 'TI' || tag === 'T1') title = v;
      else if (tag === 'AU' || tag === 'A1') authors.push(v);
      else if (tag === 'PY' || tag === 'Y1') year = v.slice(0, 4);
      else if (tag === 'JO' || tag === 'JF' || tag === 'T2') journal = v;
      else if (tag === 'VL') volume = v;
      else if (tag === 'IS') issue = v;
      else if (tag === 'SP') sp = v;
      else if (tag === 'EP') ep = v;
      else if (tag === 'PB') publisher = v;
      else if (tag === 'DO') doi = v;
      else if (tag === 'SN') isbn = v;
    }

    if (!title && authors.length === 0) continue;
    const now = Date.now();
    results.push({
      id: createId('cit'),
      workspaceId,
      fileName: title ? `${title.slice(0, 60)}.ris` : 'imported.ris',
      fileHash: '',
      title,
      authors,
      year,
      journal,
      volume,
      issue,
      pages: sp && ep ? `${sp}-${ep}` : sp,
      publisher,
      doi,
      isbn,
      verificationStatus: 'verified',
      tags: ['ris-import'],
      readingStatus: 'unread',
      favorite: false,
      addedAt: now,
      updatedAt: now,
    });
  }
  return results;
}

export interface CslJsonItem {
  id: string;
  type: string;
  title?: string;
  author?: Array<{ family?: string; given?: string; literal?: string }>;
  issued?: { 'date-parts': [[number]] };
  'container-title'?: string;
  volume?: string;
  issue?: string;
  page?: string;
  publisher?: string;
  DOI?: string;
  ISBN?: string;
}

export function exportToCslJson(sources: SourceMetadata[]): string {
  const items: CslJsonItem[] = sources.map((s) => ({
    id: s.id,
    type: s.journal ? 'article-journal' : s.isbn ? 'book' : 'document',
    title: s.title,
    author: s.authors.map((a) => {
      if (a.includes(',')) {
        const [family, given] = a.split(',', 2);
        return { family: family.trim(), given: given.trim() };
      }
      const parts = a.trim().split(/\s+/);
      if (parts.length > 1) {
        return { family: parts[parts.length - 1], given: parts.slice(0, -1).join(' ') };
      }
      return { literal: a.trim() };
    }),
    issued: s.year && /^\d{4}$/.test(s.year) ? { 'date-parts': [[Number(s.year)]] } : undefined,
    'container-title': s.journal,
    volume: s.volume,
    issue: s.issue,
    page: s.pages,
    publisher: s.publisher,
    DOI: s.doi,
    ISBN: s.isbn,
  }));
  return JSON.stringify(items, null, 2);
}

export function parseCslJson(raw: string, workspaceId: string): SourceMetadata[] {
  const parsed = JSON.parse(raw) as CslJsonItem | CslJsonItem[];
  const arr = Array.isArray(parsed) ? parsed : [parsed];
  const now = Date.now();
  return arr
    .filter((item) => item && typeof item === 'object')
    .map((item) => {
      const authors = (item.author ?? [])
        .map((a) => {
          if (a.literal) return a.literal;
          return [a.given, a.family].filter(Boolean).join(' ').trim();
        })
        .filter(Boolean);
      const yr = item.issued?.['date-parts']?.[0]?.[0];
      return {
        id: createId('cit'),
        workspaceId,
        fileName: item.title ? `${item.title.slice(0, 60)}.json` : 'imported.json',
        fileHash: '',
        title: item.title,
        authors,
        year: yr ? String(yr) : undefined,
        journal: item['container-title'],
        volume: item.volume,
        issue: item.issue,
        pages: item.page,
        publisher: item.publisher,
        doi: item.DOI,
        isbn: item.ISBN,
        verificationStatus: 'verified',
        tags: ['csl-import'],
        readingStatus: 'unread',
        favorite: false,
        addedAt: now,
        updatedAt: now,
      };
    });
}
