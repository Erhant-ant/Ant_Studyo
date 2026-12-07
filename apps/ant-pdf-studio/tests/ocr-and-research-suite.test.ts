import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { PDFDocument, PageSizes } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  computeOtsuThreshold,
  preprocessImageSurface,
} from '../src/core/ocr/imagePreprocess';
import {
  createSearchablePdfFromOcr,
  type OcrPageResult,
} from '../src/core/ocr/ocrEngine';
import {
  appendTextToMatrixCell,
  createEmptyMatrix,
  exportMatrixToCsv,
  exportMatrixToDocx,
  exportMatrixToJson,
  exportMatrixToPdf,
  exportMatrixToXlsx,
  reorderMatrixColumn,
} from '../src/core/research/literatureMatrix';
import {
  createEmptyResearchBoard,
  exportVisualBoardToPdf,
} from '../src/core/research/visualBoard';
import {
  compareDocumentTexts,
  exportComparisonReportMarkdown,
} from '../src/core/research/documentCompare';
import { searchIndexedDocuments } from '../src/core/search/localFolderIndexer';
import type { IndexedLocalDocument } from '../src/core/storage/types';

describe('Phase 5: OCR Preprocessing & Searchable PDF Invisible Text Layer', () => {
  it('computes Otsu threshold and enhances grayscale/shadow/contrast cleanly', () => {
    // Bimodal synthetic scan: dark ink (20) on off-white paper (230)
    const width = 40;
    const height = 40;
    const rgba = new Uint8ClampedArray(width * height * 4);
    const gray = new Uint8Array(width * height);
    for (let i = 0; i < width * height; i++) {
      const v = i % 5 === 0 ? 20 : 230;
      gray[i] = v;
      rgba[i * 4] = v;
      rgba[i * 4 + 1] = v;
      rgba[i * 4 + 2] = v;
      rgba[i * 4 + 3] = 255;
    }

    const thresh = computeOtsuThreshold(gray);
    expect(thresh).toBeGreaterThan(20);
    expect(thresh).toBeLessThan(230);

    const processed = preprocessImageSurface(
      { width, height, data: rgba },
      { grayscale: true, shadowReduce: true, contrastEnhance: true, denoise: true, binarize: true },
    );
    expect(processed.surface.data.length).toBe(rgba.length);
    // Also verify sparse-ink white page (99% white, 1% black text) does NOT collapse background to black!
    const sparseRgba = new Uint8ClampedArray(100 * 100 * 4);
    for (let i = 0; i < 10000; i++) {
      const v = i < 100 ? 15 : 255;
      sparseRgba[i * 4] = v;
      sparseRgba[i * 4 + 1] = v;
      sparseRgba[i * 4 + 2] = v;
      sparseRgba[i * 4 + 3] = 255;
    }
    const sparseOut = preprocessImageSurface(
      { width: 100, height: 100, data: sparseRgba },
      { grayscale: true, contrastEnhance: true, shadowReduce: true },
    );
    expect(sparseOut.surface.data[500 * 4]).toBeGreaterThan(240); // White paper stays white
    expect(sparseOut.surface.data[10 * 4]).toBeLessThan(30); // Dark ink stays dark
  });

  it('injects invisible Turkish+English searchable OCR text layer onto an image-only PDF', async () => {
    // Create a blank (no text!) 1-page PDF simulating a scanned raster PDF
    const blankPdf = await PDFDocument.create();
    blankPdf.addPage(PageSizes.A4);
    const scanBytes = await blankPdf.save();

    const ocrResult: OcrPageResult = {
      pageNumber: 1,
      imageWidth: 1000,
      imageHeight: 1400,
      fullText: 'İstanbul Üniversitesi Işık Araştırma 2026',
      correctedText: 'İstanbul Üniversitesi Işık Araştırma 2026',
      averageConfidence: 93,
      lowConfidenceCount: 0,
      words: [
        { text: 'İstanbul', confidence: 95, lowConfidence: false, bbox: { x0: 80, y0: 100, x1: 220, y1: 130 } },
        { text: 'Üniversitesi', confidence: 92, lowConfidence: false, bbox: { x0: 230, y0: 100, x1: 410, y1: 130 } },
        { text: 'Işık', confidence: 94, lowConfidence: false, bbox: { x0: 420, y0: 100, x1: 500, y1: 130 } },
        { text: 'Araştırma', confidence: 91, lowConfidence: false, bbox: { x0: 510, y0: 100, x1: 680, y1: 130 } },
      ],
      detectedTableRows: [],
      estimatedSkewDeg: 0,
    };

    const searchableBytes = await createSearchablePdfFromOcr(scanBytes, [ocrResult]);

    // Verify PDF.js extracts the invisible Unicode Turkish text cleanly!
    const task = getDocument({ data: new Uint8Array(searchableBytes), verbosity: 0 });
    const proxy = await task.promise;
    const p1 = await proxy.getPage(1);
    const tc = await p1.getTextContent();
    const extracted = tc.items.map((it) => ('str' in it ? it.str : '')).join(' ');
    await task.destroy();

    expect(extracted).toContain('İstanbul');
    expect(extracted).toContain('Üniversitesi');
    expect(extracted).toContain('Işık');
    expect(extracted).toContain('Araştırma');
  });
});

describe('Phase 6: Literature Review Matrix & Multi-Format Exports (XLSX/CSV/DOCX/PDF/JSON)', () => {
  it('supports 13 default columns, reordering, PDF-to-cell transfer, and all 5 export formats', async () => {
    let matrix = createEmptyMatrix('m1', 'ws_1', 'Literatür Taraması', 'tr-TR');
    expect(matrix.columns).toHaveLength(13);

    matrix = {
      ...matrix,
      rows: [
        {
          id: 'r1',
          cells: {
            author: 'Ayşe Yılmaz',
            year: '2026',
            title: 'İstanbul Çevrim Dışı Belge Çalışması',
            method: 'Karma Yöntem',
          },
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    };

    matrix = appendTextToMatrixCell(matrix, 'r1', 'findings', 'Çift yönlü alıntı %42 hız kazancı sağladı.', {
      docId: 'pdf_1',
      docName: 'yilmaz2026.pdf',
      pageNumber: 4,
    });
    expect(matrix.rows[0].cells.findings).toContain('%42 hız kazancı');
    expect(matrix.rows[0].cells.sourcePage).toContain('yilmaz2026.pdf, s. 4');

    const reordered = reorderMatrixColumn(matrix, 'year', -1);
    expect(reordered.columns[0].id).toBe('year');

    // Verify genuine OOXML .xlsx structure & UTF-8 Turkish preservation
    const xlsxBytes = await exportMatrixToXlsx(matrix);
    const xlsxZip = await JSZip.loadAsync(xlsxBytes);
    const sheetXml = await xlsxZip.file('xl/worksheets/sheet1.xml')?.async('string');
    expect(sheetXml).toBeDefined();
    expect(sheetXml).toContain('İstanbul Çevrim Dışı Belge Çalışması');
    expect(sheetXml).toContain('Çift yönlü alıntı %42 hız kazancı sağladı.');

    // Verify CSV, JSON, DOCX, PDF exports
    expect(exportMatrixToCsv(matrix)).toContain('Ayşe Yılmaz');
    expect(exportMatrixToJson(matrix)).toContain('Karma Yöntem');

    const docxBytes = await exportMatrixToDocx(matrix);
    const docxZip = await JSZip.loadAsync(docxBytes);
    expect(await docxZip.file('word/document.xml')?.async('string')).toContain('Ayşe Yılmaz');

    const pdfBytes = await exportMatrixToPdf(matrix);
    expect((await PDFDocument.load(pdfBytes)).getPageCount()).toBeGreaterThanOrEqual(1);
  });
});

describe('Phase 6: Visual Research Board, Document Diff & Local Multi-Folder Search', () => {
  it('exports Visual Research Board with linked quote cards and edges to Landscape PDF', async () => {
    const board = createEmptyResearchBoard('b1', 'ws_1', 'Tez Kavram Haritası');
    board.cards.push(
      {
        id: 'c1',
        kind: 'quote',
        title: 'Yılmaz (2026)',
        body: 'Çevrim dışı sistemler gizliliği garanti eder.',
        color: 'blue',
        x: 40,
        y: 60,
        width: 240,
        height: 140,
      },
      {
        id: 'c2',
        kind: 'hypothesis',
        title: 'Hipotez H1',
        body: 'Çift yönlü kaynak izleme akademik hata oranını azaltır.',
        color: 'green',
        x: 380,
        y: 120,
        width: 240,
        height: 140,
      },
    );
    board.edges.push({ id: 'e1', fromCardId: 'c1', toCardId: 'c2', label: 'destekler' });

    const pdfBytes = await exportVisualBoardToPdf(board);
    const loaded = await PDFDocument.load(pdfBytes);
    expect(loaded.getPageCount()).toBe(1);
  });

  it('computes accurate word-level diff and Markdown report between two document versions', () => {
    const res = compareDocumentTexts(
      'Taslak_v1.pdf',
      'İstanbul Üniversitesi araştırması çevrim içi sistemleri inceledi.',
      'Taslak_v2.docx',
      'İstanbul Üniversitesi araştırması çevrim dışı güvenli sistemleri derinlemesine inceledi.',
    );
    expect(res.stats.addedWords).toBeGreaterThanOrEqual(3);
    expect(res.stats.removedWords).toBeGreaterThanOrEqual(1);
    expect(res.stats.similarityPercent).toBeGreaterThan(50);
    expect(res.stats.similarityPercent).toBeLessThan(100);

    const md = exportComparisonReportMarkdown(res);
    expect(md).toContain('Taslak_v1.pdf');
    expect(md).toContain('Taslak_v2.docx');
  });

  it('searches across locally indexed multi-format documents with Turkish locale & filters', () => {
    const docs: IndexedLocalDocument[] = [
      {
        id: 'd1',
        workspaceId: 'ws_1',
        folderLabel: 'Makaleler',
        fileName: 'istanbul_2026.pdf',
        relativePath: 'Makaleler/istanbul_2026.pdf',
        formatId: 'pdf',
        title: 'İstanbul Akademik Çalışma',
        author: 'Ayşe Yılmaz',
        fileSize: 2048,
        lastModified: 1,
        pageCount: 2,
        pages: [
          { pageNumber: 1, text: 'İstanbul ve Işık Üniversitesi bulguları özetlenmiştir.' },
          { pageNumber: 2, text: 'Yöntem bölümünde nitel analiz uygulanmıştır.' },
        ],
        fullText: 'İstanbul ve Işık Üniversitesi bulguları özetlenmiştir.\nYöntem bölümünde nitel analiz uygulanmıştır.',
        indexedAt: 1,
      },
      {
        id: 'd2',
        workspaceId: 'ws_1',
        folderLabel: 'Notlar',
        fileName: 'notes.md',
        relativePath: 'Notlar/notes.md',
        formatId: 'markdown',
        title: 'General Notes',
        author: 'Mehmet Kaya',
        fileSize: 512,
        lastModified: 1,
        pageCount: 1,
        pages: [{ pageNumber: 1, text: 'Offline research methodology notes.' }],
        fullText: 'Offline research methodology notes.',
        indexedAt: 1,
      },
    ];

    // Turkish lowercase "istanbul" matches "İstanbul"
    const trHits = searchIndexedDocuments(docs, { query: 'istanbul', turkishAware: true });
    expect(trHits).toHaveLength(1);
    expect(trHits[0].doc.fileName).toBe('istanbul_2026.pdf');

    // File type filter
    const mdOnly = searchIndexedDocuments(docs, { query: 'research', fileType: 'markdown' });
    expect(mdOnly).toHaveLength(1);
    expect(mdOnly[0].doc.fileName).toBe('notes.md');

    // Author filter
    const byAuthor = searchIndexedDocuments(docs, { query: 'nitel', authorFilter: 'yılmaz' });
    expect(byAuthor).toHaveLength(1);
  });
});
