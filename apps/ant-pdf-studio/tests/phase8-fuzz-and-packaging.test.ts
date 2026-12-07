import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { performance } from 'node:perf_hooks';
import {
  importEpubReadable,
  importOdtEditable,
  importPptxReadable,
  importXlsxEditable,
  registerExtendedFormatAdapters,
} from '../src/core/formats/extendedCodecs';
import { formatRegistry } from '../src/core/formats/registry';
import { importDocxEditable } from '../src/core/docx/docxCodec';
import { createEmptyMatrix, exportMatrixToXlsx } from '../src/core/research/literatureMatrix';
import { inspectPdfSecurity } from '../src/core/pdf/pdfTools';
import { inspectPdfFormFields } from '../src/core/pdf/pdfForms';
import { createTwoUpPdf, splitOddAndEvenPages } from '../src/core/pdf/pdfAdvancedPages';
import { searchIndexedDocuments } from '../src/core/search/localFolderIndexer';
import type { IndexedLocalDocument } from '../src/core/storage/types';
import { trTR } from '../src/i18n/tr-TR';
import { enUS } from '../src/i18n/en-US';

function collectLeafKeys(obj: unknown, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  if (!obj || typeof obj !== 'object') return out;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') {
      out[path] = v;
    } else if (v && typeof v === 'object') {
      Object.assign(out, collectLeafKeys(v, path));
    }
  }
  return out;
}

describe('Phase 4B: Native XLSX Spreadsheet & PPTX Presentation Codecs', () => {
  it('round-trips Literature Matrix XLSX and imports multi-sheet sharedStrings XLSX safely', async () => {
    registerExtendedFormatAdapters();
    expect(formatRegistry.getById('xlsx')?.implemented).toBe(true);
    expect(formatRegistry.getById('pptx')?.implemented).toBe(true);

    // 1. Round-trip our own OOXML XLSX exporter
    const matrix = createEmptyMatrix('m_rt', 'ws_1', 'Türkçe Matris', 'tr-TR');
    matrix.rows.push({
      id: 'r1',
      cells: {
        author: 'Yılmaz & Şahin',
        year: '2026',
        title: 'İstanbul Akademik Çalışması',
        findings: 'Yüksek doğruluk (%98)',
      },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    const matrixXlsx = await exportMatrixToXlsx(matrix);
    const parsedMatrix = await importXlsxEditable(matrixXlsx);
    expect(parsedMatrix.sheets.length).toBeGreaterThanOrEqual(1);
    expect(parsedMatrix.combinedText).toContain('Yılmaz & Şahin');
    expect(parsedMatrix.combinedText).toContain('İstanbul Akademik Çalışması');

    // 2. Multi-sheet sharedStrings + sparse columns + XSS payload defense
    const zip = new JSZip();
    zip.file(
      'xl/workbook.xml',
      `<workbook><sheets><sheet name="Bulgular" sheetId="1"/><sheet name="Özet" sheetId="2"/></sheets></workbook>`,
    );
    zip.file(
      'xl/sharedStrings.xml',
      `<sst><si><t>Çalışma</t></si><si><t>&lt;script&gt;alert(1)&lt;/script&gt;Güvenli</t></si></sst>`,
    );
    zip.file(
      'xl/worksheets/sheet1.xml',
      `<worksheet><sheetData>
        <row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1"><v>2026</v></c></row>
        <row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2" t="b"><v>1</v></c><c r="C2"><v>99.5</v></c></row>
      </sheetData></worksheet>`,
    );
    zip.file(
      'xl/worksheets/sheet2.xml',
      `<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>İkinci Sayfa</t></is></c></row></sheetData></worksheet>`,
    );
    const wbBytes = await zip.generateAsync({ type: 'uint8array' });
    const parsed = await importXlsxEditable(wbBytes);

    expect(parsed.sheets).toHaveLength(2);
    expect(parsed.sheets[0].name).toBe('Bulgular');
    expect(parsed.sheets[0].rows[0]).toEqual(['Çalışma', '', '2026']);
    expect(parsed.sheets[0].rows[1][1]).toBe('TRUE');
    expect(parsed.sheets[0].rows[1][2]).toBe('99.5');
    expect(parsed.sheets[1].rows[0][0]).toBe('İkinci Sayfa');
    expect(parsed.combinedHtml.toLowerCase()).not.toContain('<script');
  });

  it('imports PPTX slides in numeric order with speaker notes and neutralizes embedded script text', async () => {
    const zip = new JSZip();
    zip.file(
      'ppt/slides/slide1.xml',
      `<p:sld><p:cSld><p:spTree>
        <p:sp><p:txBody><a:p><a:r><a:t>İstanbul Sempozyumu 2026</a:t></a:r></a:p><a:p><a:r><a:t>ğüşiöçĞÜŞİÖÇ &lt;script&gt;evil()&lt;/script&gt;</a:t></a:r></a:p></p:txBody></p:sp>
      </p:spTree></p:cSld></p:sld>`,
    );
    zip.file(
      'ppt/slides/slide2.xml',
      `<p:sld><p:cSld><p:spTree>
        <p:sp><p:txBody><a:p><a:r><a:t>Yöntem ve Sonuçlar</a:t></a:r></a:p></p:txBody></p:sp>
      </p:spTree></p:cSld></p:sld>`,
    );
    zip.file(
      'ppt/notesSlides/notesSlide1.xml',
      `<p:notes><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Konuşmacı notu: tamamen çevrim dışı.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:notes>`,
    );
    const pptxBytes = await zip.generateAsync({ type: 'uint8array' });
    const deck = await importPptxReadable(pptxBytes);

    expect(deck.slides).toHaveLength(2);
    expect(deck.slides[0].title).toBe('İstanbul Sempozyumu 2026');
    expect(deck.slides[0].notes).toContain('çevrim dışı');
    expect(deck.slides[1].title).toBe('Yöntem ve Sonuçlar');
    expect(deck.combinedHtml.toLowerCase()).not.toContain('<script');
  });
});

describe('Phase 8: Security Fuzz Corpus, Path Traversal & Malformed Input Resilience', () => {
  const fuzzPayloads: Array<{ label: string; bytes: Uint8Array }> = [
    { label: 'empty-0-bytes', bytes: new Uint8Array(0) },
    { label: 'truncated-pdf-header', bytes: new TextEncoder().encode('%PDF-1.7\n1 0 obj\n<< /Truncated') },
    { label: 'truncated-zip-header', bytes: new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0xff, 0x00, 0x01]) },
    { label: 'random-binary-noise', bytes: Uint8Array.from({ length: 256 }, (_, i) => (i * 73 + 19) & 0xff) },
  ];

  it('rejects malformed archive and PDF fuzz corpus cleanly without crashes', async () => {
    for (const sample of fuzzPayloads) {
      const bufCopy = sample.bytes.slice().buffer;
      await expect(importDocxEditable(bufCopy)).rejects.toThrow();
      await expect(importOdtEditable(sample.bytes)).rejects.toThrow();
      await expect(importEpubReadable(sample.bytes)).rejects.toThrow();
      await expect(importXlsxEditable(sample.bytes)).rejects.toThrow();
      await expect(importPptxReadable(sample.bytes)).rejects.toThrow();
      await expect(inspectPdfSecurity(sample.bytes)).rejects.toThrow();
      await expect(inspectPdfFormFields(sample.bytes)).rejects.toThrow();
      await expect(splitOddAndEvenPages(sample.bytes)).rejects.toThrow();
      await expect(createTwoUpPdf(sample.bytes)).rejects.toThrow();
    }
  });

  it('blocks ZIP path-traversal attacks across ODT, EPUB, XLSX, and PPTX importers', async () => {
    const evilZip = new JSZip();
    evilZip.file('../../evil-payload.txt', 'owned');
    evilZip.file('xl/worksheets/sheet1.xml', '<worksheet/>');
    evilZip.file('ppt/slides/slide1.xml', '<p:sld/>');
    const evilBytes = await evilZip.generateAsync({ type: 'uint8array' });

    await expect(importXlsxEditable(evilBytes)).rejects.toThrow(/traversal|unsafe/i);
    await expect(importPptxReadable(evilBytes)).rejects.toThrow(/traversal|unsafe/i);
    await expect(importOdtEditable(evilBytes)).rejects.toThrow(/traversal|unsafe/i);
    await expect(importEpubReadable(evilBytes)).rejects.toThrow(/traversal|unsafe/i);
  });
});

describe('Phase 8: i18n Full Parity Audit & 500-Document Search SLA (< 200ms)', () => {
  it('verifies 100% recursive key parity and zero empty/placeholder strings between tr-TR and en-US', () => {
    const trLeaves = collectLeafKeys(trTR);
    const enLeaves = collectLeafKeys(enUS);
    const trKeys = Object.keys(trLeaves).sort();
    const enKeys = Object.keys(enLeaves).sort();

    expect(trKeys).toEqual(enKeys);
    expect(trKeys.length).toBeGreaterThan(250);

    for (const key of trKeys) {
      expect(trLeaves[key].trim().length, `Empty tr-TR key: ${key}`).toBeGreaterThan(0);
      expect(enLeaves[key].trim().length, `Empty en-US key: ${key}`).toBeGreaterThan(0);
      expect(trLeaves[key]).not.toMatch(/\b(TODO|FIXME)\b/);
      expect(enLeaves[key]).not.toMatch(/\b(TODO|FIXME)\b/);
    }
  });

  it('searches 500 locally indexed Turkish+English academic documents in under 200ms', () => {
    const corpus: IndexedLocalDocument[] = Array.from({ length: 500 }, (_, i) => {
      const hasTarget = i % 25 === 0; // 20 matching docs
      const text = hasTarget
        ? `Akademik Çalışma #${i}: İstanbul Üniversitesi çevrim dışı araştırma yöntemleri ve veri güvenliği.`
        : `Research Study #${i}: Modular document processing pipelines and structured archive integrity.`;
      return {
        id: `idx_${i}`,
        workspaceId: 'ws_bench',
        folderLabel: 'AcademicCorpus',
        fileName: `paper_${i}.pdf`,
        relativePath: `AcademicCorpus/paper_${i}.pdf`,
        formatId: i % 5 === 0 ? 'docx' : 'pdf',
        title: `Study ${i}`,
        author: i % 2 === 0 ? 'Yılmaz' : 'Smith',
        fileSize: 12000,
        lastModified: 1700000000000 + i,
        pageCount: 1,
        pages: [{ pageNumber: 1, text }],
        fullText: text,
        indexedAt: 1700000000000,
      };
    });

    const t0 = performance.now();
    const hits = searchIndexedDocuments(corpus, { query: 'istanbul', turkishAware: true });
    const elapsedMs = performance.now() - t0;

    expect(hits).toHaveLength(20);
    expect(elapsedMs).toBeLessThan(200);
  });
});
