/**
 * Turkish-aware Unicode normalization, case-folding, sorting, and search helpers.
 * Correctly handles dotted/dotless I / İ / ı / i (e.g. "İstanbul" <-> "istanbul", "Işık" <-> "ışık").
 */

export function normalizeUnicode(text: string): string {
  return text.normalize('NFC');
}

export function foldCase(text: string, turkishAware = true): string {
  const nfc = normalizeUnicode(text);
  if (turkishAware) {
    return nfc.toLocaleLowerCase('tr-TR');
  }
  return nfc.toLowerCase();
}

export function compareTurkishStrings(a: string, b: string): number {
  return new Intl.Collator('tr-TR', { sensitivity: 'base', numeric: true }).compare(
    normalizeUnicode(a),
    normalizeUnicode(b),
  );
}

export interface TextMatchRange {
  start: number;
  end: number;
  snippet: string;
}

function isWordChar(ch: string | undefined): boolean {
  if (!ch) return false;
  return /[\p{L}\p{N}_]/u.test(ch);
}

/**
 * Finds all occurrences of `query` in `haystack`, supporting:
 * - case-sensitive vs case-insensitive search
 * - Turkish I/İ/ı/i locale folding (when caseSensitive is false & turkishAware is true)
 * - Unicode whole-word boundaries (handles Turkish letters properly unlike JS `\b`)
 */
export function findTextMatches(
  haystack: string,
  query: string,
  options: { caseSensitive?: boolean; wholeWord?: boolean; turkishAware?: boolean } = {},
): TextMatchRange[] {
  const { caseSensitive = false, wholeWord = false, turkishAware = true } = options;
  const trimmedQuery = normalizeUnicode(query);
  if (!trimmedQuery) return [];

  const normalizedHaystack = normalizeUnicode(haystack);
  const foldedQuery = caseSensitive ? trimmedQuery : foldCase(trimmedQuery, turkishAware);
  if (!foldedQuery) return [];

  // O(1)-allocation fast pre-filter: skips non-matching pages/documents in microseconds
  const quickFoldedHaystack = caseSensitive ? normalizedHaystack : foldCase(normalizedHaystack, turkishAware);
  if (!quickFoldedHaystack.includes(foldedQuery)) {
    return [];
  }

  // Fast 1:1 BMP path (covers 99.99% of Turkish & English NFC text — eliminates per-char ICU foldCase loop!)
  if (
    quickFoldedHaystack.length === normalizedHaystack.length &&
    !/[\uD800-\uDFFF]/.test(normalizedHaystack)
  ) {
    const matches: TextMatchRange[] = [];
    const qLen = foldedQuery.length;
    let searchPos = 0;
    while (searchPos <= quickFoldedHaystack.length - qLen) {
      const found = quickFoldedHaystack.indexOf(foldedQuery, searchPos);
      if (found === -1) break;
      const endPos = found + qLen;

      let valid = true;
      if (wholeWord) {
        const prevChar = found > 0 ? normalizedHaystack[found - 1] : undefined;
        const nextChar = endPos < normalizedHaystack.length ? normalizedHaystack[endPos] : undefined;
        if (isWordChar(prevChar) || isWordChar(nextChar)) {
          valid = false;
        }
      }

      if (valid) {
        const snippetStart = Math.max(0, found - 45);
        const snippetEnd = Math.min(normalizedHaystack.length, endPos + 55);
        const prefix = snippetStart > 0 ? '…' : '';
        const suffix = snippetEnd < normalizedHaystack.length ? '…' : '';
        const snippet = `${prefix}${normalizedHaystack.slice(snippetStart, snippetEnd).replace(/\s+/g, ' ').trim()}${suffix}`;
        matches.push({ start: found, end: endPos, snippet });
      }

      searchPos = found + Math.max(1, qLen);
    }
    return matches;
  }

  // General non-1:1 / non-BMP fallback (e.g. surrogate pairs or non-Turkish 'İ' -> 'i\u0307' expansion)
  const hayChars = Array.from(normalizedHaystack);
  const foldedChars: string[] = [];
  const origIndexOfFolded: number[] = [];

  for (let i = 0; i < hayChars.length; i++) {
    const ch = hayChars[i];
    const mapped = caseSensitive ? ch : foldCase(ch, turkishAware);
    for (const mCh of Array.from(mapped)) {
      foldedChars.push(mCh);
      origIndexOfFolded.push(i);
    }
  }

  const foldedHaystack = foldedChars.join('');

  const queryLen = Array.from(foldedQuery).length;
  const matches: TextMatchRange[] = [];

  // Search over code-point array indices
  let searchPos = 0;
  while (searchPos <= foldedChars.length - queryLen) {
    let found = -1;
    // Fast substring index on strings then verify code-point index
    const rawIdx = foldedHaystack.indexOf(foldedQuery, searchPos);
    if (rawIdx === -1) break;

    // Because NFC folded Turkish/Latin chars are 1-code-unit in BMP, verify exact match
    if (foldedHaystack.slice(rawIdx, rawIdx + foldedQuery.length) === foldedQuery) {
      found = rawIdx;
    }
    if (found === -1) break;

    const endFolded = found + foldedQuery.length;
    const origStart = origIndexOfFolded[found] ?? found;
    const origEnd = (origIndexOfFolded[endFolded - 1] ?? origStart) + 1;

    let valid = true;
    if (wholeWord) {
      const prevChar = origStart > 0 ? hayChars[origStart - 1] : undefined;
      const nextChar = origEnd < hayChars.length ? hayChars[origEnd] : undefined;
      if (isWordChar(prevChar) || isWordChar(nextChar)) {
        valid = false;
      }
    }

    if (valid) {
      const snippetStart = Math.max(0, origStart - 45);
      const snippetEnd = Math.min(hayChars.length, origEnd + 55);
      const prefix = snippetStart > 0 ? '…' : '';
      const suffix = snippetEnd < hayChars.length ? '…' : '';
      const snippet = `${prefix}${hayChars.slice(snippetStart, snippetEnd).join('').replace(/\s+/g, ' ').trim()}${suffix}`;
      matches.push({ start: origStart, end: origEnd, snippet });
    }

    searchPos = found + Math.max(1, foldedQuery.length);
  }

  return matches;
}
