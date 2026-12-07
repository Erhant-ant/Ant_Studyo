import { describe, expect, it } from 'vitest';
import {
  detectDuplicateSource,
  exportToBibtex,
  exportToCslJson,
  exportToRis,
  extractBibliographicHeuristics,
  formatBibliographyEntry,
  formatInlineCitation,
  parseBibtex,
  parseCslJson,
  parseRis,
} from '../src/core/research/citationEngine';
import {
  exportVocabularyToAnkiTsv,
  exportVocabularyToCsv,
  lookupOfflineWord,
} from '../src/core/research/glossary';
import type { SourceMetadata, VocabularyCardRecord } from '../src/core/storage/types';

const sampleSource: SourceMetadata = {
  id: 'cit_1',
  workspaceId: 'ws_1',
  fileName: 'yilmaz2026.pdf',
  fileHash: 'abc123',
  title: 'Çevrim Dışı Belge Platformları',
  authors: ['Ayşe Yılmaz', 'Mehmet Kaya'],
  year: '2026',
  journal: 'Akademik Bilişim Dergisi',
  volume: '14',
  issue: '2',
  pages: '45-62',
  doi: '10.5555/antpdf.2026.0142',
  isbn: '978-605-0000-42-1',
  verificationStatus: 'verified',
  tags: ['pdf'],
  readingStatus: 'read',
  favorite: true,
  addedAt: 1,
  updatedAt: 1,
};

describe('Citation Engine & Academic Interoperability', () => {
  it('extracts observable DOI, ISBN, and year without fabricating missing fields', () => {
    const hit = extractBibliographicHeuristics(
      'Published in 2025. DOI: 10.1000/xyz.123. ISBN-13: 978-605-1234-56-7.',
    );
    expect(hit.doi).toBe('10.1000/xyz.123');
    expect(hit.isbn).toBe('978-605-1234-56-7');
    expect(hit.year).toBe('2025');

    const empty = extractBibliographicHeuristics('Sadece basit bir paragraf.');
    expect(empty.doi).toBeUndefined();
    expect(empty.isbn).toBeUndefined();
    expect(empty.year).toBeUndefined();
  });

  it('formats inline citations and all 6 bibliography styles accurately', () => {
    expect(formatInlineCitation(sampleSource, 12, undefined, 'apa7', 'tr-TR')).toBe('(Yılmaz & Kaya, 2026, s. 12)');
    expect(formatInlineCitation(sampleSource, 12, undefined, 'mla', 'en-US')).toBe('(Yılmaz & Kaya 12)');
    expect(formatInlineCitation(sampleSource, 12, undefined, 'ieee', 'en-US')).toBe('[Yılmaz & Kaya, p. 12]');

    expect(formatBibliographyEntry(sampleSource, 'apa7')).toContain('Yılmaz, A., Kaya, M. (2026)');
    expect(formatBibliographyEntry(sampleSource, 'mla')).toContain('"Çevrim Dışı Belge Platformları."');
    expect(formatBibliographyEntry(sampleSource, 'chicago')).toContain('2026.');
    expect(formatBibliographyEntry(sampleSource, 'harvard')).toContain("doi:10.5555/antpdf.2026.0142.");
    expect(formatBibliographyEntry(sampleSource, 'ieee', 3)).toContain('[3]');
    expect(formatBibliographyEntry(sampleSource, 'vancouver', 2)).toContain('2.');
  });

  it('round-trips BibTeX, RIS, and CSL-JSON cleanly', () => {
    const bib = exportToBibtex([sampleSource]);
    const parsedBib = parseBibtex(bib, 'ws_1');
    expect(parsedBib).toHaveLength(1);
    expect(parsedBib[0].title).toBe(sampleSource.title);
    expect(parsedBib[0].doi).toBe(sampleSource.doi);
    expect(parsedBib[0].authors).toEqual(sampleSource.authors);

    const ris = exportToRis([sampleSource]);
    const parsedRis = parseRis(ris, 'ws_1');
    expect(parsedRis).toHaveLength(1);
    expect(parsedRis[0].title).toBe(sampleSource.title);
    expect(parsedRis[0].year).toBe('2026');

    const csl = exportToCslJson([sampleSource]);
    const parsedCsl = parseCslJson(csl, 'ws_1');
    expect(parsedCsl).toHaveLength(1);
    expect(parsedCsl[0].title).toBe(sampleSource.title);
    expect(parsedCsl[0].doi).toBe(sampleSource.doi);
  });

  it('detects duplicate sources by DOI, ISBN, or fileHash', () => {
    expect(detectDuplicateSource({ doi: '10.5555/ANTPDF.2026.0142' }, [sampleSource])).toBeDefined();
    expect(detectDuplicateSource({ fileHash: 'abc123' }, [sampleSource])).toBeDefined();
    expect(detectDuplicateSource({ doi: '10.9999/other', fileHash: 'zzz' }, [sampleSource])).toBeUndefined();
  });
});

describe('Offline Academic Glossary & Flashcards', () => {
  it('looks up base and inflected English academic terms offline', () => {
    expect(lookupOfflineWord('empirical')?.turkishMeaning).toContain('deneysel');
    expect(lookupOfflineWord('hypotheses')?.baseForm).toBe('hypothesis');
    expect(lookupOfflineWord('evaluating')?.baseForm).toBe('evaluate');
    expect(lookupOfflineWord('criteria')?.baseForm).toBe('criterion');
  });

  it('exports flashcards to Anki TSV and UTF-8 BOM CSV', () => {
    const cards: VocabularyCardRecord[] = [
      {
        id: 'v1',
        workspaceId: 'ws_1',
        word: 'empirical',
        baseForm: 'empirical',
        partOfSpeech: 'adjective',
        turkishMeaning: 'deneysel, görgül',
        pronunciation: '/ɪmˈpɪr.ɪ.kəl/',
        example: 'Empirical evidence confirms this.',
        synonyms: ['experimental'],
        category: 'YDS',
        createdAt: 1,
      },
    ];
    const tsv = exportVocabularyToAnkiTsv(cards);
    expect(tsv).toContain('empirical /ɪmˈpɪr.ɪ.kəl/\tdeneysel, görgül (adjective)');
    expect(tsv.endsWith('\tYDS')).toBe(true);

    const csv = exportVocabularyToCsv(cards);
    expect(csv.startsWith('\uFEFFWord,')).toBe(true);
    expect(csv).toContain('deneysel, görgül');
  });
});
