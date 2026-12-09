import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { toTurkishLower } from "../core/turkishLocale";

export interface MatchRange {
  from: number;
  to: number;
}

/**
 * Finds all text matches in a ProseMirror document using Turkish-safe case folding
 * (`İ ↔ i`, `I ↔ ı`) when `caseSensitive` is false.
 */
export function findMatchesInDoc(
  doc: ProseMirrorNode,
  query: string,
  caseSensitive = false,
): MatchRange[] {
  if (!query) return [];
  const needle = caseSensitive ? query : toTurkishLower(query);
  if (!needle) return [];

  const matches: MatchRange[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return true;
    const raw = node.text;
    const haystack = caseSensitive ? raw : toTurkishLower(raw);

    let startIndex = 0;
    while (startIndex <= haystack.length - needle.length) {
      const idx = haystack.indexOf(needle, startIndex);
      if (idx === -1) break;
      matches.push({
        from: pos + idx,
        to: pos + idx + needle.length,
      });
      startIndex = idx + Math.max(1, needle.length);
    }
    return true;
  });

  return matches;
}
