import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import type { JSONContent } from '@tiptap/core';
import { exportEditorToDocx, importDocxEditable } from '../src/core/docx/docxCodec';
import {
  countEditorStats,
  exportEditorToMarkdown,
  exportEditorToPlainText,
  exportEditorToUnicodePdf,
} from '../src/core/export/documentExporters';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const sampleEditorDoc: JSONContent = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: 'İstanbul Akademik Çalışma Raporu' }],
    },
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Türkçe karakter doğrulama: ', marks: [{ type: 'bold' }] },
        { type: 'text', text: 'ç, ğ, ı, İ, ö, ş, ü ve Işık Üniversitesi bulguları.' },
      ],
    },
    {
      type: 'sourceQuote',
      attrs: {
        sourceDocId: 'pdf_1',
        sourceDocName: 'Ornek_Makale.pdf',
        fileHash: 'hash123',
        pageNumber: 2,
        printedPageLabel: '2',
        rects: [{ x: 0.1, y: 0.2, width: 0.7, height: 0.08 }],
        quoteText: 'Çift yönlü kaynak bağlantısı akademik doğruluğu güçlendirir.',
        transferredAt: 1700000000000,
        citationLabel: '(Yılmaz & Kaya, 2026, s. 2)',
      },
    },
    {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Yöntem' }] }] },
            { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Sonuç' }] }] },
          ],
        },
        {
          type: 'tableRow',
          content: [
            { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Görgül Analiz' }] }] },
            { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '%42 hız artışı' }] }] },
          ],
        },
      ],
    },
  ],
};

describe('True Editable DOCX Round-Trip & Conversion Report', () => {
  it('exports genuine editable OOXML DOCX (NOT raster images) and round-trips Turkish text & tables', async () => {
    const { bytes, report } = await exportEditorToDocx(sampleEditorDoc, 'İstanbul Raporu');
    expect(bytes.length).toBeGreaterThan(2000);
    expect(report.stats.headings).toBe(1);
    expect(report.stats.tables).toBe(1);
    expect(report.stats.sourceLinks).toBe(1);
    expect(report.warnings.some((w) => w.includes('Bidirectional PDF coordinate'))).toBe(true);

    // Inspect raw OOXML XML to prove real editable <w:t> text and <w:tbl> table exist
    const zip = await JSZip.loadAsync(bytes);
    const documentXml = await zip.file('word/document.xml')?.async('string');
    expect(documentXml).toBeDefined();
    expect(documentXml).toContain('İstanbul Akademik Çalışma Raporu');
    expect(documentXml).toContain('ç, ğ, ı, İ, ö, ş, ü');
    expect(documentXml).toContain('<w:tbl>');
    expect(documentXml).toContain('Görgül Analiz');
    expect(documentXml).toContain('(Yılmaz &amp; Kaya, 2026, s. 2)');

    // Re-import via importDocxEditable
    const copyBuf = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(copyBuf).set(bytes);
    const imported = await importDocxEditable(copyBuf);
    expect(imported.html).toContain('İstanbul Akademik Çalışma Raporu');
    expect(imported.html).toContain('Görgül Analiz');
    expect(imported.html).toContain('<table>');
    expect(imported.report.stats.tables).toBe(1);
  });

  it('flags VBA macros and Track Changes in imported DOCX packages without executing them', async () => {
    const { bytes } = await exportEditorToDocx(sampleEditorDoc, 'Macro Test');
    const zip = await JSZip.loadAsync(bytes);
    zip.file('word/vbaProject.bin', new Uint8Array([0x01, 0x02, 0x03]));
    const origXml = (await zip.file('word/document.xml')!.async('string')).replace(
      '</w:body>',
      '<w:ins w:id="1" w:author="Tester"><w:p><w:r><w:t>Tracked</w:t></w:r></w:p></w:ins></w:body>',
    );
    zip.file('word/document.xml', origXml);
    const crafted = await zip.generateAsync({ type: 'arraybuffer' });

    const imported = await importDocxEditable(crafted);
    expect(imported.report.warnings.some((w) => w.includes('VBA macros'))).toBe(true);
    expect(imported.report.warnings.some((w) => w.includes('Track Changes'))).toBe(true);
  });
});

describe('Unicode Turkish PDF, Markdown & Plain Text Exporters', () => {
  it('exports valid Unicode PDF preserving Turkish glyphs via bundled Noto Sans font', async () => {
    const pdfBytes = await exportEditorToUnicodePdf(sampleEditorDoc, 'Türkçe Test PDF');
    const loaded = await PDFDocument.load(pdfBytes);
    expect(loaded.getPageCount()).toBeGreaterThanOrEqual(1);
    expect(loaded.getTitle()).toBe('Türkçe Test PDF');

    // Also prove PDF.js extracts exact Turkish & ASCII text back out of the exported PDF!
    const loadingTask = getDocument({ data: new Uint8Array(pdfBytes), verbosity: 0 });
    const proxy = await loadingTask.promise;
    const p1 = await proxy.getPage(1);
    const tc = await p1.getTextContent();
    const extracted = tc.items.map((it) => ('str' in it ? it.str : '')).join(' ');
    await loadingTask.destroy();
    expect(extracted).toContain('İstanbul Akademik Çalışma Raporu');
    expect(extracted).toContain('Işık Üniversitesi');
    expect(extracted).toContain('Görgül Analiz');
  });

  it('exports clean Markdown, Plain Text, and accurate word/char counts', () => {
    const md = exportEditorToMarkdown(sampleEditorDoc, 'Test');
    expect(md).toContain('# İstanbul Akademik Çalışma Raporu');
    expect(md).toContain('| Yöntem | Sonuç |');
    expect(md).toContain('(Yılmaz & Kaya, 2026, s. 2)');

    const txt = exportEditorToPlainText(sampleEditorDoc);
    expect(txt).toContain('Işık Üniversitesi');

    const stats = countEditorStats(sampleEditorDoc);
    expect(stats.words).toBeGreaterThan(15);
    expect(stats.chars).toBeGreaterThan(100);
  });
});
