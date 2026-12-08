import { describe, expect, it } from 'vitest';
import { PDFDocument, PageSizes, StandardFonts } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { generateSampleAcademicPdf, type PagePlanItem } from '../../src/core/pdf/pdfTools';
import { EngineError } from '../../src/engines/contracts/pdfContentEngine';
import type { PdfOperationsEngine } from '../../src/engines/contracts/pdfOperationsEngine';
import { pdfOperationsRegistry } from '../../src/engines/operationsRegistry';
import { TypeScriptPdfOperationsEngine } from '../../src/engines/typescript/tsPdfOperationsEngine';
import { DirectWasmPdfOperationsEngine } from '../../src/engines/wasm/wasmDirectOperationsAdapter';

async function extractAllPageTextsViaPdfJs(bytes: Uint8Array): Promise<string[]> {
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(bytes),
    useWorkerFetch: false,
  });
  try {
    const doc = await loadingTask.promise;
    const out: string[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const text = tc.items
        .map((it) => ('str' in it ? it.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      out.push(text);
    }
    return out;
  } finally {
    await loadingTask.destroy();
  }
}

async function createSyntheticMultiPagePdf(pageCount: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pageCount; i++) {
    const page = doc.addPage(PageSizes.A4);
    page.drawText(`Synthetic Page Marker ${i} / ${pageCount}`, {
      x: 48,
      y: 760,
      size: 12,
      font,
    });
  }
  return doc.save();
}

describe('Candidate #02 — PDF Operations Engine Parity & Correctness (Rust/WASM vs TypeScript pdf-lib)', () => {
  const tsEngine = new TypeScriptPdfOperationsEngine();
  const rustEngine = new DirectWasmPdfOperationsEngine();

  it('merges 2 bilingual Turkish+English PDFs with identical PDF.js text parity AND deduplicates embedded Noto Sans fonts', async () => {
    const sample = await generateSampleAcademicPdf();
    const originalLen = sample.byteLength;

    const tsMerged = await tsEngine.mergePdfs([sample, sample]);
    const rustMerged = await rustEngine.mergePdfs([sample, sample]);

    expect(sample.byteLength).toBe(originalLen); // Non-destructive source invariant
    expect(tsMerged.engineUsed).toBe('typescript');
    expect(rustMerged.engineUsed).toBe('rust-wasm');
    expect(rustMerged.pageCount).toBe(6);
    expect(tsMerged.pageCount).toBe(6);

    // Cross-document font deduplication must yield dramatic real-world size reduction!
    expect(rustMerged.deduplicatedObjects).toBeGreaterThanOrEqual(2);
    expect(rustMerged.outputBytes).toBeLessThan(tsMerged.outputBytes * 0.65);

    // Independent verification via BOTH pdf-lib AND PDF.js text extraction (Turkish diacritics intact!)
    const rustLoaded = await PDFDocument.load(rustMerged.bytes);
    expect(rustLoaded.getPageCount()).toBe(6);

    const tsTexts = await extractAllPageTextsViaPdfJs(tsMerged.bytes);
    const rustTexts = await extractAllPageTextsViaPdfJs(rustMerged.bytes);
    expect(rustTexts.length).toBe(6);
    expect(rustTexts).toEqual(tsTexts);
    expect(rustTexts[0]).toContain('İstanbul');
    expect(rustTexts[3]).toContain('İstanbul');
    expect(rustTexts[4]).toContain('Bulgular');
    expect(rustTexts[5]).toContain('Kaynakça');
  });

  it('extracts pages in arbitrary order with 100% PDF.js text parity and drops unused pages', async () => {
    const bigPdf = await createSyntheticMultiPagePdf(40);
    const selected = [40, 1, 20, 5];

    const tsRes = await tsEngine.extractPages(bigPdf, selected);
    const rustRes = await rustEngine.extractPages(bigPdf, selected);

    expect(rustRes.pageCount).toBe(4);
    expect(tsRes.pageCount).toBe(4);
    expect(rustRes.outputBytes).toBeLessThan(bigPdf.byteLength / 3);

    const tsTexts = await extractAllPageTextsViaPdfJs(tsRes.bytes);
    const rustTexts = await extractAllPageTextsViaPdfJs(rustRes.bytes);
    expect(rustTexts).toEqual(tsTexts);
    expect(rustTexts[0]).toContain('Synthetic Page Marker 40 / 40');
    expect(rustTexts[1]).toContain('Synthetic Page Marker 1 / 40');
    expect(rustTexts[2]).toContain('Synthetic Page Marker 20 / 40');
    expect(rustTexts[3]).toContain('Synthetic Page Marker 5 / 40');
  });

  it('rebuilds page plans (reorder, duplicate with independent rotations, blank A4/A5/Letter) with full parity', async () => {
    const sample = await generateSampleAcademicPdf();
    const plan: PagePlanItem[] = [
      { sourcePage: 3, rotateDelta: 90 },
      { sourcePage: null, rotateDelta: 0, blankSize: 'A5' },
      { sourcePage: 1, rotateDelta: 180 },
      { sourcePage: 1, rotateDelta: 270 },
      { sourcePage: null, rotateDelta: 0, blankSize: 'Letter' },
    ];

    const tsRes = await tsEngine.rebuildPagePlan(sample, plan);
    const rustRes = await rustEngine.rebuildPagePlan(sample, plan);

    expect(rustRes.pageCount).toBe(5);
    const tsDoc = await PDFDocument.load(tsRes.bytes);
    const rustDoc = await PDFDocument.load(rustRes.bytes);

    expect(rustDoc.getPageCount()).toBe(tsDoc.getPageCount());
    for (let i = 0; i < 5; i++) {
      expect(rustDoc.getPage(i).getRotation().angle).toBe(tsDoc.getPage(i).getRotation().angle);
      expect(Math.round(rustDoc.getPage(i).getWidth())).toBe(Math.round(tsDoc.getPage(i).getWidth()));
      expect(Math.round(rustDoc.getPage(i).getHeight())).toBe(Math.round(tsDoc.getPage(i).getHeight()));
    }

    const tsTexts = await extractAllPageTextsViaPdfJs(tsRes.bytes);
    const rustTexts = await extractAllPageTextsViaPdfJs(rustRes.bytes);
    expect(rustTexts).toEqual(tsTexts);
  });

  it('optimizes bloated merged PDFs (compress + deduplicate + object streams) while preserving 100% text fidelity', async () => {
    const sample = await generateSampleAcademicPdf();
    // Produce an un-deduplicated 2x merged PDF via TS pdf-lib
    const bloated = await tsEngine.mergePdfs([sample, sample]);
    const optimized = await rustEngine.optimizePdf(bloated.bytes);

    expect(optimized.pageCount).toBe(6);
    expect(optimized.deduplicatedObjects).toBeGreaterThanOrEqual(2);
    expect(optimized.outputBytes).toBeLessThan(bloated.outputBytes * 0.65);

    // Must reload cleanly in BOTH pdf-lib and PDF.js with zero text loss
    const reloaded = await PDFDocument.load(optimized.bytes);
    expect(reloaded.getPageCount()).toBe(6);

    const beforeTexts = await extractAllPageTextsViaPdfJs(bloated.bytes);
    const afterTexts = await extractAllPageTextsViaPdfJs(optimized.bytes);
    expect(afterTexts).toEqual(beforeTexts);
  });

  it('rejects malformed, out-of-range, and corrupted inputs cleanly without panics or masked fallbacks', async () => {
    const sample = await generateSampleAcademicPdf();
    await expect(rustEngine.extractPages(sample, [999])).rejects.toThrow(EngineError);
    await expect(rustEngine.extractPages(new Uint8Array([1, 2, 3, 4]), [1])).rejects.toThrow(EngineError);
    await expect(rustEngine.rebuildPagePlan(sample, [])).rejects.toThrow(EngineError);

    // Security/domain rejections MUST NOT silently fall back to TypeScript in the registry
    pdfOperationsRegistry.resetDefaultEngines();
    await expect(pdfOperationsRegistry.extractPages(sample, [999])).rejects.toThrow(EngineError);
    expect(pdfOperationsRegistry.getDiagnostics().fallbackCount).toBe(0);
  });

  it('executes Section 9 Controlled Fallback ONCE on recoverable WASM init fault and records explicit diagnostics', async () => {
    const sample = await generateSampleAcademicPdf();
    let rustCalls = 0;

    const brokenRust: PdfOperationsEngine = {
      id: 'rust-wasm',
      initialize: async () => {
        throw new EngineError('INIT_FAILED', 'rust-wasm', 'Simulated WASM init failure', { recoverable: true });
      },
      getInfo: () => ({
        id: 'rust-wasm',
        name: 'broken-mock',
        version: '0.0.0',
        capabilities: [],
        initialized: false,
        initDurationMs: 0,
        usesWorker: false,
      }),
      mergePdfs: async () => {
        rustCalls++;
        throw new EngineError('INIT_FAILED', 'rust-wasm', 'Simulated WASM init failure', { recoverable: true });
      },
      extractPages: async () => {
        rustCalls++;
        throw new EngineError('WORKER_CRASHED', 'rust-wasm', 'Simulated worker crash', { recoverable: true });
      },
      rebuildPagePlan: async () => {
        rustCalls++;
        throw new EngineError('INIT_FAILED', 'rust-wasm', 'Simulated WASM init failure', { recoverable: true });
      },
      optimizePdf: async () => {
        rustCalls++;
        throw new EngineError('INIT_FAILED', 'rust-wasm', 'Simulated WASM init failure', { recoverable: true });
      },
      inspectSecurity: async () => {
        rustCalls++;
        throw new EngineError('WORKER_CRASHED', 'rust-wasm', 'Simulated worker crash', { recoverable: true });
      },
      sanitizeSecurity: async () => {
        rustCalls++;
        throw new EngineError('WORKER_CRASHED', 'rust-wasm', 'Simulated worker crash', { recoverable: true });
      },
      dispose: async () => {},
    };

    try {
      pdfOperationsRegistry.setEnginesForTesting(brokenRust, tsEngine);
      const res = await pdfOperationsRegistry.extractPages(sample, [1, 3]);
      expect(rustCalls).toBe(1);
      expect(res.engineUsed).toBe('typescript');
      expect(res.fallbackReason).toContain('Simulated worker crash');
      expect(res.pageCount).toBe(2);

      const diag = pdfOperationsRegistry.getDiagnostics();
      expect(diag.fallbackCount).toBe(1);
      expect(diag.lastEngineUsed).toBe('typescript');
    } finally {
      pdfOperationsRegistry.resetDefaultEngines();
    }
  });

  it('Candidate #05: inspects Turkish UTF-16BE metadata, catches compressed /ObjStm JavaScript & /Launch, and deeply sanitizes page actions', async () => {
    const sample = await generateSampleAcademicPdf();
    const tsClean = await tsEngine.inspectSecurity(sample);
    const rustClean = await rustEngine.inspectSecurity(sample);

    expect(rustClean.engineUsed).toBe('rust-wasm');
    expect(rustClean.report.pageCount).toBe(tsClean.report.pageCount);
    expect(rustClean.report.isEncrypted).toBe(false);
    expect(rustClean.report.hasEmbeddedJavaScript).toBe(false);
    expect(rustClean.report.metadataFields).toEqual(tsClean.report.metadataFields);
    expect(rustClean.report.metadataFields.Title).toContain('Çevrim Dışı');
    expect(rustClean.report.metadataFields.Author).toContain('Ayşe Yılmaz');

    // Craft a PDF 1.5 with /JavaScript + /Launch + page /AA saved inside compressed Object Streams (/ObjStm)
    const { PDFName, PDFString } = await import('pdf-lib');
    const doc = await PDFDocument.load(sample);
    const jsAction = doc.context.obj({
      Type: 'Action',
      S: 'JavaScript',
      JS: PDFString.of('app.alert(1)'),
    });
    const jsRef = doc.context.register(jsAction);
    const launchAction = doc.context.obj({
      Type: 'Action',
      S: 'Launch',
      F: PDFString.of('cmd.exe'),
    });
    const launchRef = doc.context.register(launchAction);
    doc.catalog.set(PDFName.of('OpenAction'), jsRef);
    const p1 = doc.getPage(0);
    p1.node.set(PDFName.of('AA'), doc.context.obj({ O: launchRef }));
    const compressedThreatBytes = await doc.save({ useObjectStreams: true });

    // Confirm raw-byte regex TS inspector is BLIND to the compressed /ObjStm JavaScript!
    const tsBlind = await tsEngine.inspectSecurity(compressedThreatBytes);
    expect(tsBlind.report.hasEmbeddedJavaScript).toBe(false);

    // Rust/WASM structural inspector decompresses /ObjStm and CATCHES JS, /OpenAction, /Launch, /AA!
    const rustCaught = await rustEngine.inspectSecurity(compressedThreatBytes);
    expect(rustCaught.report.hasEmbeddedJavaScript).toBe(true);
    expect(rustCaught.report.javascriptEvidence).toContain('/JavaScript');
    expect(rustCaught.report.javascriptEvidence).toContain('/OpenAction');
    expect(rustCaught.report.suspiciousActions).toContain('/Launch');
    expect(rustCaught.report.suspiciousActions).toContain('/AA');

    // Deep Rust/WASM sanitizer removes Info, Catalog OpenAction AND Page-level /AA + /Launch!
    const sanitized = await rustEngine.sanitizeSecurity(compressedThreatBytes);
    expect(sanitized.pageCount).toBe(3);
    const afterInspect = await rustEngine.inspectSecurity(sanitized.bytes);
    expect(afterInspect.report.hasEmbeddedJavaScript).toBe(false);
    expect(afterInspect.report.suspiciousActions).toEqual([]);
    expect(afterInspect.report.metadataFields).toEqual({});
    // Verify text remains 100% intact in PDF.js after deep sanitization
    const textsAfter = await extractAllPageTextsViaPdfJs(sanitized.bytes);
    expect(textsAfter[0]).toContain('İstanbul');
  });
});
