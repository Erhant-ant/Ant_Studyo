import { diffWordsWithSpace, diffLines } from 'diff';
import { normalizeUnicode } from '../text/turkishLocale';
import { BRAND } from '../../config/brand';

export interface DiffSegment {
  kind: 'unchanged' | 'added' | 'removed';
  value: string;
}

export interface DocumentComparisonResult {
  leftName: string;
  rightName: string;
  wordSegments: DiffSegment[];
  lineSegments: DiffSegment[];
  stats: {
    addedWords: number;
    removedWords: number;
    unchangedWords: number;
    similarityPercent: number;
  };
}

function countWords(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).filter(Boolean).length : 0;
}

/**
 * Compares two document text streams (PDF↔PDF, PDF↔DOCX, or PDF↔Working Draft)
 * using BSD-3-Clause `diff`, computing word-level and line-level additions, removals,
 * and overall textual similarity percentage.
 */
export function compareDocumentTexts(
  leftName: string,
  leftText: string,
  rightName: string,
  rightText: string,
): DocumentComparisonResult {
  const normLeft = normalizeUnicode(leftText.replace(/\r\n?/g, '\n').trim());
  const normRight = normalizeUnicode(rightText.replace(/\r\n?/g, '\n').trim());

  const rawWordDiff = diffWordsWithSpace(normLeft, normRight);
  const rawLineDiff = diffLines(normLeft, normRight);

  let addedWords = 0;
  let removedWords = 0;
  let unchangedWords = 0;

  const wordSegments: DiffSegment[] = rawWordDiff.map((part) => {
    const wc = countWords(part.value);
    if (part.added) {
      addedWords += wc;
      return { kind: 'added', value: part.value };
    }
    if (part.removed) {
      removedWords += wc;
      return { kind: 'removed', value: part.value };
    }
    unchangedWords += wc;
    return { kind: 'unchanged', value: part.value };
  });

  const lineSegments: DiffSegment[] = rawLineDiff.map((part) => ({
    kind: part.added ? 'added' : part.removed ? 'removed' : 'unchanged',
    value: part.value,
  }));

  const denom = Math.max(1, unchangedWords * 2 + addedWords + removedWords);
  const similarityPercent = Math.round(((unchangedWords * 2) / denom) * 100);

  return {
    leftName,
    rightName,
    wordSegments,
    lineSegments,
    stats: {
      addedWords,
      removedWords,
      unchangedWords,
      similarityPercent,
    },
  };
}

export function exportComparisonReportMarkdown(result: DocumentComparisonResult): string {
  const lines = [
    `# Document Comparison Report (${BRAND.name})`,
    '',
    `- **Left Document:** ${result.leftName}`,
    `- **Right Document:** ${result.rightName}`,
    `- **Similarity:** ${result.stats.similarityPercent}%`,
    `- **Added words:** +${result.stats.addedWords}`,
    `- **Removed words:** -${result.stats.removedWords}`,
    `- **Unchanged words:** ${result.stats.unchangedWords}`,
    '',
    '## Diff Breakdown',
    '',
  ];

  for (const seg of result.lineSegments) {
    const prefix = seg.kind === 'added' ? '+ ' : seg.kind === 'removed' ? '- ' : '  ';
    for (const l of seg.value.split('\n')) {
      if (l.trim() || seg.kind !== 'unchanged') {
        lines.push(`${prefix}${l}`);
      }
    }
  }
  return lines.join('\n') + '\n';
}
