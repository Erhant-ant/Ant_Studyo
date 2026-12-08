import { formatRegistry } from '../formats/registry';
import { importDocxEditable } from '../docx/docxCodec';
import {
  importEpubReadable,
  importOdtEditable,
  importPptxReadable,
  importXlsxEditable,
} from '../formats/extendedCodecs';
import { importUdfEditable } from '../formats/udfCodec';
import { extractPageReadableText, loadPdfFromBytes } from '../pdf/pdfViewerEngine';
import { findTextMatches, foldCase, normalizeUnicode } from '../text/turkishLocale';
import type { IndexedLocalDocument } from '../storage/types';

export interface LocalSearchQueryOptions {
  query: string;
  fileType?: 'all' | 'pdf' | 'docx' | 'udf' | 'odt' | 'epub' | 'xlsx' | 'pptx' | 'markdown' | 'txt' | 'html';
  authorFilter?: string;
  titleOnly?: boolean;
  caseSensitive?: boolean;
  wholeWord?: boolean;
  turkishAware?: boolean;
}

export interface LocalSearchHit {
  doc: IndexedLocalDocument;
  matchCount: number;
  snippets: Array<{ pageNumber?: number; snippet: string }>;
}

/**
 * Extracts searchable plain text from a single user-permitted local file (PDF, DOCX, MD, TXT, HTML).
 * Runs 100% locally in browser memory — zero uploads.
 */
export async function indexSingleLocalFile(
  file: File,
  workspaceId: string,
  folderLabel: string,
): Promise<IndexedLocalDocument | null> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const detected = formatRegistry.detectFormat(file.name, bytes);
  if (!detected) return null;

  const formatId = detected.id;
  if (!['pdf', 'docx', 'udf', 'odt', 'epub', 'xlsx', 'pptx', 'markdown', 'txt', 'html'].includes(formatId)) {
    return null;
  }

  let title = file.name;
  let author = '';
  const pages: Array<{ pageNumber: number; text: string }> = [];

  if (formatId === 'pdf') {
    const loaded = await loadPdfFromBytes(bytes);
    try {
      if (loaded.info.Title) title = loaded.info.Title;
      if (loaded.info.Author) author = loaded.info.Author;
      for (let p = 1; p <= loaded.numPages; p++) {
        const text = await extractPageReadableText(loaded.proxy, p);
        pages.push({ pageNumber: p, text: normalizeUnicode(text) });
      }
    } finally {
      await loaded.dispose();
    }
  } else if (formatId === 'docx') {
    const copyBuf = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(copyBuf).set(bytes);
    const { html } = await importDocxEditable(copyBuf);
    const plain = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    pages.push({ pageNumber: 1, text: normalizeUnicode(plain) });
  } else if (formatId === 'odt') {
    const { plainText } = await importOdtEditable(bytes);
    pages.push({ pageNumber: 1, text: normalizeUnicode(plainText) });
  } else if (formatId === 'udf') {
    const { plainText } = await importUdfEditable(bytes);
    pages.push({ pageNumber: 1, text: normalizeUnicode(plainText) });
  } else if (formatId === 'epub') {
    const epub = await importEpubReadable(bytes);
    if (epub.title) title = epub.title;
    if (epub.author) author = epub.author;
    epub.chapters.forEach((ch, idx) => {
      pages.push({ pageNumber: idx + 1, text: normalizeUnicode(ch.plainText) });
    });
  } else if (formatId === 'xlsx') {
    const wb = await importXlsxEditable(bytes);
    wb.sheets.forEach((sh, idx) => {
      pages.push({
        pageNumber: idx + 1,
        text: normalizeUnicode(`${sh.name}\n${sh.rows.map((r) => r.join(' ')).join('\n')}`),
      });
    });
  } else if (formatId === 'pptx') {
    const deck = await importPptxReadable(bytes);
    deck.slides.forEach((sl) => {
      pages.push({
        pageNumber: sl.slideNumber,
        text: normalizeUnicode(`${sl.paragraphs.join('\n')}\n${sl.notes}`),
      });
    });
  } else {
    const raw = new TextDecoder('utf-8').decode(bytes);
    const plain =
      formatId === 'html'
        ? raw.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
        : raw;
    pages.push({ pageNumber: 1, text: normalizeUnicode(plain) });
  }

  const relativePath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
  const fullText = pages.map((p) => p.text).join('\n\n');

  return {
    id: `idx_${workspaceId}_${relativePath}`,
    workspaceId,
    folderLabel,
    fileName: file.name,
    relativePath,
    formatId,
    title,
    author,
    fileSize: file.size,
    lastModified: file.lastModified || Date.now(),
    pageCount: pages.length,
    pages,
    fullText,
    indexedAt: Date.now(),
  };
}

/**
 * Searches across hundreds of locally indexed documents with Turkish I/İ/ı/i awareness,
 * file type filtering, author filtering, title-only search, and per-page snippet extraction.
 */
export function searchIndexedDocuments(
  docs: IndexedLocalDocument[],
  options: LocalSearchQueryOptions,
): LocalSearchHit[] {
  const query = options.query.trim();
  const authorQuery = options.authorFilter?.trim()
    ? foldCase(options.authorFilter.trim(), options.turkishAware ?? true)
    : '';
  const results: LocalSearchHit[] = [];

  for (const doc of docs) {
    if (options.fileType && options.fileType !== 'all' && doc.formatId !== options.fileType) {
      continue;
    }
    if (authorQuery) {
      const hayAuthor = foldCase(doc.author || '', options.turkishAware ?? true);
      if (!hayAuthor.includes(authorQuery)) continue;
    }

    if (!query) {
      results.push({
        doc,
        matchCount: 1,
        snippets: [{ pageNumber: 1, snippet: doc.fullText.slice(0, 140) }],
      });
      continue;
    }

    if (options.titleOnly) {
      const titleMatches = findTextMatches(`${doc.title} ${doc.fileName}`, query, {
        caseSensitive: options.caseSensitive,
        wholeWord: options.wholeWord,
        turkishAware: options.turkishAware ?? true,
      });
      if (titleMatches.length > 0) {
        results.push({
          doc,
          matchCount: titleMatches.length,
          snippets: [{ snippet: doc.title || doc.fileName }],
        });
      }
      continue;
    }

    let matchCount = 0;
    const snippets: Array<{ pageNumber?: number; snippet: string }> = [];

    for (const page of doc.pages) {
      const hits = findTextMatches(page.text, query, {
        caseSensitive: options.caseSensitive,
        wholeWord: options.wholeWord,
        turkishAware: options.turkishAware ?? true,
      });
      if (hits.length > 0) {
        matchCount += hits.length;
        for (const h of hits.slice(0, 2)) {
          if (snippets.length < 4) {
            snippets.push({ pageNumber: page.pageNumber, snippet: h.snippet });
          }
        }
      }
    }

    if (matchCount > 0) {
      results.push({ doc, matchCount, snippets });
    }
  }

  return results.sort((a, b) => b.matchCount - a.matchCount);
}
