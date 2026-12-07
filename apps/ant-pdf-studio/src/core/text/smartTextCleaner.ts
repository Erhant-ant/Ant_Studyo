import { normalizeUnicode } from './turkishLocale';

export interface PositionedTextItem {
  str: string;
  /** Left X in PDF page coordinates (0..pageWidth) */
  x: number;
  /** Top Y in visual top-down coordinates (0..pageHeight) */
  y: number;
  width: number;
  height: number;
}

export interface SmartCleanOptions {
  rejoinHyphenatedWords?: boolean;
  unwrapHardLineBreaks?: boolean;
  collapseSpaces?: boolean;
  stripHeadersFooters?: boolean;
  preserveListsAndHeadings?: boolean;
}

export interface SmartCleanResult {
  original: string;
  cleaned: string;
  stats: {
    hyphensRejoined: number;
    lineBreaksRemoved: number;
    spacesCollapsed: number;
    headersFootersStripped: number;
  };
}

const DEFAULT_CLEAN_OPTIONS: Required<SmartCleanOptions> = {
  rejoinHyphenatedWords: true,
  unwrapHardLineBreaks: true,
  collapseSpaces: true,
  stripHeadersFooters: false,
  preserveListsAndHeadings: true,
};

const LIST_ITEM_RE = /^(?:[-•●▪▫‣◦*]|\d+[.)]|[a-zA-ZçğıöşüÇĞİÖŞÜ][.)]|[ivxIVX]+[.)])\s+/;
const MATH_LINE_RE = /[=∑∫√≈≠≤≥±×÷∞∂∆λμσπ]/;
const PAGE_NUMBER_ONLY_RE = /^(?:[-–—]\s*)?(?:page|sayfa|s\.?|p\.?)?\s*\d{1,5}(?:\s*\/\s*\d{1,5})?(?:\s*[-–—])?$/i;

/**
 * Reconstructs natural reading order for single-column and multi-column PDF text items.
 * Detects vertical column gutters so two-column academic papers read Left Column -> Right Column
 * instead of interleaving lines across columns.
 */
export function sortTextItemsReadingOrder(
  items: PositionedTextItem[],
  pageWidth: number,
): PositionedTextItem[] {
  const nonEmpty = items.filter((item) => item.str.trim().length > 0);
  if (nonEmpty.length <= 2) return nonEmpty;

  // Detect 2-column split near page horizontal midpoint (40%..60% of pageWidth)
  const midMin = pageWidth * 0.42;
  const midMax = pageWidth * 0.58;
  const midX = pageWidth * 0.5;

  let leftCount = 0;
  let rightCount = 0;
  let crossingCenter = 0;

  for (const item of nonEmpty) {
    const rightEdge = item.x + item.width;
    if (rightEdge <= midMax && item.x < midX) {
      leftCount++;
    } else if (item.x >= midMin) {
      rightCount++;
    } else if (item.x < midMin && rightEdge > midMax) {
      crossingCenter++;
    }
  }

  const isTwoColumn =
    leftCount >= 4 &&
    rightCount >= 4 &&
    crossingCenter < Math.max(2, nonEmpty.length * 0.12);

  const sortByLine = (arr: PositionedTextItem[]) =>
    [...arr].sort((a, b) => {
      const yTol = Math.max(3, Math.min(a.height, b.height) * 0.45);
      if (Math.abs(a.y - b.y) <= yTol) {
        return a.x - b.x;
      }
      return a.y - b.y;
    });

  if (!isTwoColumn) {
    return sortByLine(nonEmpty);
  }

  // Partition full-width header/title items above columns, then left column, then right column, then full-width footer
  const fullWidthTop: PositionedTextItem[] = [];
  const leftCol: PositionedTextItem[] = [];
  const rightCol: PositionedTextItem[] = [];
  const fullWidthBottom: PositionedTextItem[] = [];

  const columnItems = nonEmpty.filter((it) => {
    const rightEdge = it.x + it.width;
    return rightEdge <= midMax || it.x >= midMin;
  });
  const colMinY = Math.min(...columnItems.map((i) => i.y));
  const colMaxY = Math.max(...columnItems.map((i) => i.y));

  for (const item of nonEmpty) {
    const rightEdge = item.x + item.width;
    const spansBoth = item.x < midMin && rightEdge > midMax;
    if (spansBoth) {
      if (item.y <= colMinY + 24) {
        fullWidthTop.push(item);
      } else if (item.y >= colMaxY - 24) {
        fullWidthBottom.push(item);
      } else {
        leftCol.push(item);
      }
    } else if (item.x + item.width / 2 < midX) {
      leftCol.push(item);
    } else {
      rightCol.push(item);
    }
  }

  return [
    ...sortByLine(fullWidthTop),
    ...sortByLine(leftCol),
    ...sortByLine(rightCol),
    ...sortByLine(fullWidthBottom),
  ];
}

/**
 * Joins sorted PDF text items into structured text lines with preserved paragraph gaps.
 */
export function assembleLinesFromTextItems(items: PositionedTextItem[]): string {
  if (items.length === 0) return '';
  const lines: string[] = [];
  let currentLine = items[0].str;
  let prev = items[0];

  for (let i = 1; i < items.length; i++) {
    const item = items[i];
    const lineHeight = Math.max(8, prev.height || item.height || 12);
    const sameLine = Math.abs(item.y - prev.y) <= lineHeight * 0.45 && item.x >= prev.x - 4;

    if (sameLine) {
      const gap = item.x - (prev.x + prev.width);
      const needsSpace =
        gap > lineHeight * 0.14 &&
        !currentLine.endsWith(' ') &&
        !item.str.startsWith(' ');
      currentLine += (needsSpace ? ' ' : '') + item.str;
    } else {
      lines.push(currentLine.trimEnd());
      const verticalJump = item.y - prev.y;
      // Big vertical gap OR column reset (negative y jump) -> paragraph break
      if (verticalJump > lineHeight * 1.65 || verticalJump < -lineHeight) {
        lines.push('');
      }
      currentLine = item.str;
    }
    prev = item;
  }
  lines.push(currentLine.trimEnd());
  return lines.join('\n');
}

/**
 * Smart PDF text cleaner (Section 9.4):
 * - Normalizes Unicode NFC & preserves Turkish characters (ğüşiöçĞÜŞİÖÇ)
 * - Rejoins hyphenated words broken across PDF line endings
 * - Removes hard mid-sentence line breaks while preserving paragraphs, bullets, headings & equations
 * - Optionally strips isolated page numbers and short header/footer lines
 * - Preserves semantic meaning and tracks cleaning metrics for user inspection
 */
export function cleanPdfText(rawText: string, options: SmartCleanOptions = {}): SmartCleanResult {
  const opts = { ...DEFAULT_CLEAN_OPTIONS, ...options };
  const original = normalizeUnicode(rawText);
  const stats = {
    hyphensRejoined: 0,
    lineBreaksRemoved: 0,
    spacesCollapsed: 0,
    headersFootersStripped: 0,
  };

  if (!original.trim()) {
    return { original, cleaned: original.trim(), stats };
  }

  // Normalize Windows/Mac newlines & soft hyphens
  let working = original.replace(/\r\n?/g, '\n').replace(/\u00AD/g, '');
  // Normalize non-breaking spaces to regular spaces
  working = working.replace(/[\u00A0\u2000-\u200B\u202F\u205F]/g, ' ');

  let lines = working.split('\n').map((l) => l.trimEnd());

  if (opts.stripHeadersFooters && lines.length >= 3) {
    const filtered: string[] = [];
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      const isEdge = i === 0 || i === lines.length - 1;
      if (PAGE_NUMBER_ONLY_RE.test(trimmed) || (isEdge && trimmed.length > 0 && trimmed.length <= 4 && /^\d+$/.test(trimmed))) {
        stats.headersFootersStripped++;
        continue;
      }
      filtered.push(lines[i]);
    }
    lines = filtered;
  }

  const outputParagraphs: string[] = [];
  let buffer = '';

  const flushBuffer = () => {
    if (buffer.trim().length > 0) {
      outputParagraphs.push(buffer.trim());
    }
    buffer = '';
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (trimmed === '') {
      flushBuffer();
      continue;
    }

    // Preserve standalone list items, footnote markers, or mathematical equation lines
    const isList = opts.preserveListsAndHeadings && LIST_ITEM_RE.test(trimmed);
    const isMath = opts.preserveListsAndHeadings && MATH_LINE_RE.test(trimmed) && trimmed.length < 90;
    const isHeadingLike =
      opts.preserveListsAndHeadings &&
      trimmed.length <= 75 &&
      !/[.,;:!?]$/.test(trimmed) &&
      (trimmed === trimmed.toLocaleUpperCase('tr-TR') && /\p{L}/u.test(trimmed));

    if (!buffer) {
      buffer = trimmed;
      if (isHeadingLike || isMath) {
        flushBuffer();
      }
      continue;
    }

    if (isList || isMath || isHeadingLike) {
      flushBuffer();
      buffer = trimmed;
      if (isHeadingLike || isMath) {
        flushBuffer();
      }
      continue;
    }

    // Rejoin hyphenated word split at end of line: "araştır-\nma" -> "araştırma"
    if (
      opts.rejoinHyphenatedWords &&
      /[\p{L}]-\s*$/u.test(buffer) &&
      /^[\p{Ll}]/u.test(trimmed)
    ) {
      buffer = buffer.replace(/-\s*$/, '') + trimmed;
      stats.hyphensRejoined++;
      stats.lineBreaksRemoved++;
      continue;
    }

    if (opts.unwrapHardLineBreaks) {
      const endsWithSentenceStop = /[.!?…:]$/.test(buffer);
      const startsNewSentence = /^[\p{Lu}"'“‘(]/u.test(trimmed);
      // If previous line is very short and ends a sentence, treat as real paragraph boundary
      if (endsWithSentenceStop && startsNewSentence && buffer.length < 48) {
        flushBuffer();
        buffer = trimmed;
      } else {
        buffer += ` ${trimmed}`;
        stats.lineBreaksRemoved++;
      }
    } else {
      buffer += `\n${trimmed}`;
    }
  }
  flushBuffer();

  let cleaned = outputParagraphs.join('\n\n');

  if (opts.collapseSpaces) {
    const beforeLen = cleaned.length;
    cleaned = cleaned
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/ +([,.;:!?])/g, '$1')
      .replace(/([([{“‘]) +/g, '$1')
      .replace(/ +([)\]}”’])/g, '$1')
      .trim();
    stats.spacesCollapsed = Math.max(0, beforeLen - cleaned.length);
  }

  return {
    original,
    cleaned: normalizeUnicode(cleaned),
    stats,
  };
}

/**
 * Extracts a structured 2D table (rows x columns) from PDF positioned text items
 * captured inside a rectangular selection region.
 */
export function extractTableFromPositionedItems(items: PositionedTextItem[]): string[][] {
  const nonEmpty = items.filter((i) => i.str.trim().length > 0);
  if (nonEmpty.length === 0) return [];

  // 1. Cluster items into visual rows by Y coordinate
  const sortedByY = [...nonEmpty].sort((a, b) => a.y - b.y);
  const rows: PositionedTextItem[][] = [];
  for (const item of sortedByY) {
    const tol = Math.max(4, (item.height || 10) * 0.55);
    const matchingRow = rows.find((r) => Math.abs(r[0].y - item.y) <= tol);
    if (matchingRow) {
      matchingRow.push(item);
    } else {
      rows.push([item]);
    }
  }

  for (const r of rows) {
    r.sort((a, b) => a.x - b.x);
  }

  // 2. Discover column X anchors by clustering X positions with clear horizontal gaps
  const xAnchors: number[] = [];
  const allX = nonEmpty.map((i) => i.x).sort((a, b) => a - b);
  for (const x of allX) {
    if (xAnchors.length === 0 || x - xAnchors[xAnchors.length - 1] > 28) {
      xAnchors.push(x);
    }
  }

  const colCount = Math.max(1, Math.min(xAnchors.length, 12));
  const table: string[][] = [];

  for (const row of rows) {
    const cells: string[] = Array.from({ length: colCount }, () => '');
    for (const item of row) {
      let bestCol = 0;
      let bestDist = Infinity;
      for (let c = 0; c < colCount; c++) {
        const dist = Math.abs(item.x - xAnchors[c]);
        if (dist < bestDist) {
          bestDist = dist;
          bestCol = c;
        }
      }
      cells[bestCol] = cells[bestCol]
        ? `${cells[bestCol]} ${item.str.trim()}`
        : item.str.trim();
    }
    table.push(cells.map((c) => normalizeUnicode(c.trim())));
  }

  // Prune completely empty columns
  const activeCols = Array.from({ length: colCount }, (_, idx) => idx).filter((c) =>
    table.some((row) => row[c].length > 0),
  );
  if (activeCols.length === 0) return [];
  return table.map((row) => activeCols.map((c) => row[c]));
}
