import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import {
  addHeaderFooterToPdf,
  addTextWatermarkToPdf,
  convertImagesToPdf,
  extractPdfPages,
  generateSampleAcademicPdf,
  inspectPdfSecurity,
  mergePdfs,
  parsePageRange,
  readPdfMetadata,
  rebuildPdfFromPagePlan,
  sanitizePdfMetadataAndActions,
  updatePdfMetadata,
} from '../src/core/pdf/pdfTools';

describe('Non-Destructive PDF Tools & Security Inspector', () => {
  it('generates a valid 3-page bilingual Turkish+English sample academic PDF', async () => {
    const bytes = await generateSampleAcademicPdf();
    const loaded = await PDFDocument.load(bytes);
    expect(loaded.getPageCount()).toBe(3);
    expect(loaded.getAuthor()).toContain('Ayşe Yılmaz');
  });

  it('parses complex page ranges cleanly', () => {
    expect(parsePageRange('1-3, 5, 7-9', 10)).toEqual([1, 2, 3, 5, 7, 8, 9]);
    expect(parsePageRange('3-1', 5)).toEqual([3, 2, 1]);
    expect(() => parsePageRange('1, bad', 5)).toThrow();
  });

  it('merges, splits, reorders, rotates, duplicates, and inserts blank pages non-destructively', async () => {
    const sample = await generateSampleAcademicPdf();
    const originalLen = sample.byteLength;

    // Merge two 3-page PDFs -> 6 pages
    const merged = await mergePdfs([sample, sample]);
    expect((await PDFDocument.load(merged)).getPageCount()).toBe(6);
    expect(sample.byteLength).toBe(originalLen); // Original untouched

    // Extract pages 1 and 3 -> 2 pages
    const extracted = await extractPdfPages(sample, [1, 3]);
    expect((await PDFDocument.load(extracted)).getPageCount()).toBe(2);

    // Reorder + rotate + blank page -> 4 pages
    const rebuilt = await rebuildPdfFromPagePlan(sample, [
      { sourcePage: 3, rotateDelta: 90 },
      { sourcePage: null, rotateDelta: 0, blankSize: 'A5' },
      { sourcePage: 1, rotateDelta: 180 },
      { sourcePage: 1, rotateDelta: 0 },
    ]);
    const rebuiltDoc = await PDFDocument.load(rebuilt);
    expect(rebuiltDoc.getPageCount()).toBe(4);
    expect(rebuiltDoc.getPage(0).getRotation().angle).toBe(90);
  });

  it('adds Turkish Unicode watermarks and headers/footers/page numbers', async () => {
    const sample = await generateSampleAcademicPdf();
    const wm = await addTextWatermarkToPdf(sample, { text: 'GİZLİ TASLAK — İSTANBUL', opacity: 0.25 });
    expect((await PDFDocument.load(wm)).getPageCount()).toBe(3);

    const numbered = await addHeaderFooterToPdf(sample, {
      headerText: 'İstanbul Üniversitesi',
      footerText: 'Çevrim Dışı Belge',
      includePageNumbers: true,
      locale: 'tr-TR',
    });
    expect((await PDFDocument.load(numbered)).getPageCount()).toBe(3);
  });

  it('converts PNG images into a valid PDF', async () => {
    const iconBytes = new Uint8Array(readFileSync(resolve(process.cwd(), 'public/icons/icon-128.png')));
    const pdfBytes = await convertImagesToPdf([{ bytes: iconBytes, mimeType: 'image/png', name: 'icon.png' }]);
    expect((await PDFDocument.load(pdfBytes)).getPageCount()).toBe(1);
  });

  it('updates and completely sanitizes identifying PDF metadata', async () => {
    const sample = await generateSampleAcademicPdf();
    const updated = await updatePdfMetadata(sample, {
      title: 'Yeni Başlık',
      author: 'Dr. Test',
      subject: 'Gizli Konu',
      keywords: ['akademik', 'türkçe'],
    });
    const meta = await readPdfMetadata(updated);
    expect(meta.title).toBe('Yeni Başlık');
    expect(meta.author).toBe('Dr. Test');

    const clean = await sanitizePdfMetadataAndActions(updated);
    const cleanMeta = await readPdfMetadata(clean);
    expect(cleanMeta.title).toBeUndefined();
    expect(cleanMeta.author).toBeUndefined();
    expect(cleanMeta.creator).toBeUndefined();
    expect(cleanMeta.producer).toBeUndefined();
  });

  it('detects embedded JavaScript indicators and external URI annotations in PDF security audit', async () => {
    const sample = await generateSampleAcademicPdf();
    const cleanReport = await inspectPdfSecurity(sample);
    expect(cleanReport.hasEmbeddedJavaScript).toBe(false);
    expect(cleanReport.pageCount).toBe(3);

    // Append synthetic /JavaScript and /URI indicator into a PDF comment stream to test scanner detection
    const suffix = new TextEncoder().encode('\n% /JavaScript /JS (app.alert(1)) /URI (https://example.org/doc)\n');
    const combined = new Uint8Array(sample.length + suffix.length);
    combined.set(sample, 0);
    combined.set(suffix, sample.length);

    const flaggedReport = await inspectPdfSecurity(combined);
    expect(flaggedReport.hasEmbeddedJavaScript).toBe(true);
    expect(flaggedReport.externalLinks).toContain('https://example.org/doc');
  });
});
