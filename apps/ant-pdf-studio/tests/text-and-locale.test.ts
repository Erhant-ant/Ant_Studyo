import { describe, expect, it } from 'vitest';
import { compareTurkishStrings, findTextMatches, foldCase } from '../src/core/text/turkishLocale';
import {
  assembleLinesFromTextItems,
  cleanPdfText,
  extractTableFromPositionedItems,
  sortTextItemsReadingOrder,
  type PositionedTextItem,
} from '../src/core/text/smartTextCleaner';

describe('Turkish Locale Search & Case Folding (I/İ/ı/i)', () => {
  it('folds dotted and dotless Turkish I correctly', () => {
    expect(foldCase('İSTANBUL', true)).toBe('istanbul');
    expect(foldCase('IŞIK', true)).toBe('ışık');
    expect(foldCase('ÇĞİÖŞÜ', true)).toBe('çğiöşü');
  });

  it('matches İstanbul <-> istanbul and Işık <-> ışık without false positives', () => {
    const sample = 'İstanbul Üniversitesi ile Işık Üniversitesi ortak bir araştırma yürüttü.';
    expect(findTextMatches(sample, 'istanbul', { turkishAware: true })).toHaveLength(1);
    expect(findTextMatches(sample, 'İSTANBUL', { turkishAware: true })).toHaveLength(1);
    expect(findTextMatches(sample, 'ışık', { turkishAware: true })).toHaveLength(1);
    // Dotless I should NOT falsely match dotted i in Turkish mode
    expect(findTextMatches(sample, 'isik', { turkishAware: true })).toHaveLength(0);
  });

  it('supports Unicode whole-word matching with Turkish letters', () => {
    const text = 'Araştırma ve araştırmacılar yöntemleri inceledi.';
    const whole = findTextMatches(text, 'araştırma', { wholeWord: true, turkishAware: true });
    const partial = findTextMatches(text, 'araştırma', { wholeWord: false, turkishAware: true });
    expect(whole).toHaveLength(1);
    expect(partial).toHaveLength(2);
  });

  it('sorts Turkish strings using tr-TR collator', () => {
    const sorted = ['Zeynep', 'Çetin', 'Cem', 'Şule', 'Sema'].sort(compareTurkishStrings);
    expect(sorted).toEqual(['Cem', 'Çetin', 'Sema', 'Şule', 'Zeynep']);
  });
});

describe('Smart PDF Text Cleaner & Multi-Column Reconstruction', () => {
  it('rejoins hyphenated Turkish & English words and unwraps hard line breaks', () => {
    const raw =
      'Modern akademik çalışmalarda araştır-\nmacılar onlarca PDF belgesini inceler-\nken zaman kaybeder.\n\nİkinci paragrafta meth-\nodology ayrıntılı anlatılır.';
    const res = cleanPdfText(raw);
    expect(res.cleaned).toContain('araştırmacılar');
    expect(res.cleaned).toContain('incelerken');
    expect(res.cleaned).toContain('methodology');
    expect(res.stats.hyphensRejoined).toBe(3);
    expect(res.cleaned.split('\n\n')).toHaveLength(2);
  });

  it('preserves bullet lists, math expressions, and Turkish Unicode characters', () => {
    const raw = 'Bulgular:\n• Çiğdem ve Şükran analizi\n• ∑ x_i = 42,8\n• Özet sonuç';
    const res = cleanPdfText(raw);
    expect(res.cleaned).toContain('• Çiğdem ve Şükran analizi');
    expect(res.cleaned).toContain('• ∑ x_i = 42,8');
    expect(res.cleaned).toContain('• Özet sonuç');
  });

  it('optionally strips isolated headers/footers and page numbers', () => {
    const raw = '12\nGerçek metin satırı burada\ndevam etmektedir.\nSayfa 12';
    const res = cleanPdfText(raw, { stripHeadersFooters: true });
    expect(res.cleaned).toBe('Gerçek metin satırı burada devam etmektedir.');
    expect(res.stats.headersFootersStripped).toBe(2);
  });

  it('reconstructs reading order for 2-column academic PDF layouts', () => {
    const pageWidth = 600;
    // Deliberately interleaved left & right column items at identical Y positions
    const items: PositionedTextItem[] = [
      { str: 'FULL WIDTH TITLE', x: 100, y: 40, width: 400, height: 16 },
      { str: 'Left line 1', x: 50, y: 100, width: 180, height: 11 },
      { str: 'Right line 1', x: 330, y: 100, width: 180, height: 11 },
      { str: 'Left line 2', x: 50, y: 118, width: 180, height: 11 },
      { str: 'Right line 2', x: 330, y: 118, width: 180, height: 11 },
      { str: 'Left line 3', x: 50, y: 136, width: 180, height: 11 },
      { str: 'Right line 3', x: 330, y: 136, width: 180, height: 11 },
      { str: 'Left line 4', x: 50, y: 154, width: 180, height: 11 },
      { str: 'Right line 4', x: 330, y: 154, width: 180, height: 11 },
    ];
    const ordered = sortTextItemsReadingOrder(items, pageWidth);
    const text = assembleLinesFromTextItems(ordered);
    const leftIdx = text.indexOf('Left line 4');
    const rightIdx = text.indexOf('Right line 1');
    expect(text.startsWith('FULL WIDTH TITLE')).toBe(true);
    expect(leftIdx).toBeGreaterThan(-1);
    expect(rightIdx).toBeGreaterThan(leftIdx);
  });

  it('clusters positioned items into an editable 2D table', () => {
    const items: PositionedTextItem[] = [
      { str: 'Yazar', x: 50, y: 100, width: 50, height: 11 },
      { str: 'Yıl', x: 180, y: 100, width: 30, height: 11 },
      { str: 'Örneklem', x: 300, y: 100, width: 60, height: 11 },
      { str: 'Yılmaz', x: 52, y: 126, width: 55, height: 11 },
      { str: '2026', x: 182, y: 126, width: 35, height: 11 },
      { str: 'n = 320', x: 302, y: 126, width: 50, height: 11 },
    ];
    const rows = extractTableFromPositionedItems(items);
    expect(rows).toEqual([
      ['Yazar', 'Yıl', 'Örneklem'],
      ['Yılmaz', '2026', 'n = 320'],
    ]);
  });
});
