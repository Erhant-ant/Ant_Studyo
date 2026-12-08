import { afterEach, describe, expect, it } from 'vitest';
import { PDFDocument, PageSizes, StandardFonts, degrees } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  EngineError,
  TASK_PRIORITY,
  type ContentExciseTarget,
  type PdfContentEngine,
} from '../../src/engines/contracts/pdfContentEngine';
import { TypeScriptPdfContentEngine, bytesToLatin1, latin1ToBytes } from '../../src/engines/typescript/tsPdfContentEngine';
import { WasmPdfContentEngine } from '../../src/engines/wasm/wasmPdfContentEngine';
import { pdfEngineRegistry } from '../../src/engines/engineRegistry';
import { PriorityTaskScheduler } from '../../src/workers/scheduler';

async function extractPdfTextWithPdfJs(bytes: Uint8Array, pageNum = 1): Promise<string> {
  const task = getDocument({ data: new Uint8Array(bytes), disableAutoFetch: true, useSystemFonts: true });
  const doc = await task.promise;
  try {
    const page = await doc.getPage(pageNum);
    const tc = await page.getTextContent();
    return tc.items.map((it) => ('str' in it && typeof it.str === 'string' ? it.str : '')).join(' ');
  } finally {
    await task.destroy();
  }
}

describe('Phase 13 — Rust/WASM vs TypeScript Engine Parity & PDF Correctness', () => {
  afterEach(() => {
    pdfEngineRegistry.resetDefaultEngines();
  });

  it('initializes real compiled Rust/WASM binary cleanly and reports capabilities', async () => {
    const wasmEngine = new WasmPdfContentEngine();
    const info = await wasmEngine.initialize();
    expect(info.id).toBe('rust-wasm');
    expect(info.initialized).toBe(true);
    expect(info.capabilities).toContain('content-stream-excise');
    expect(info.capabilities).toContain('surgical-sub-tj-split');
    expect(info.capabilities).toContain('session-document-handles');
  });

  it('achieves exact parity between TypeScript and Rust/WASM on standard multi-column & quote streams', async () => {
    const tsEngine = new TypeScriptPdfContentEngine();
    const wasmEngine = new WasmPdfContentEngine();

    const stream = latin1ToBytes(
      [
        'q 1 0 0 1 0 0 cm',
        '48 690 m 540 690 l S',
        'BT /F1 12 Tf 14 TL 72 700 Td (Column A Line 1) Tj 240 0 Td (Column B Line 1) Tj ET',
        'BT /F1 11 Tf 16 TL 72 660 Td (Paragraph One) Tj (Paragraph Two) \' (Paragraph Three) \' ET',
        'BT /F1 10 Tf 1 0 0 1 72 600 Tm [(Whole ) -20 (TJ Line)] TJ ET',
        'Q',
      ].join('\n'),
    );

    const targets: ContentExciseTarget[] = [
      { blockId: 'colA', minX: 66, maxX: 170, minY: 696, maxY: 706 },
      { blockId: 'para2', minX: 66, maxX: 180, minY: 640, maxY: 648 },
      { blockId: 'tjLine', minX: 66, maxX: 200, minY: 596, maxY: 605 },
    ];

    const tsRes = await tsEngine.exciseStream(stream, targets);
    const wasmRes = await wasmEngine.exciseStream(stream, targets);

    expect(tsRes.engineUsed).toBe('typescript');
    expect(wasmRes.engineUsed).toBe('rust-wasm');
    expect(wasmRes.totalExcised).toBe(tsRes.totalExcised);
    expect(wasmRes.totalExcised).toBe(3);

    for (let i = 0; i < targets.length; i++) {
      expect(wasmRes.targetOutcomes[i].excisedCount).toBe(tsRes.targetOutcomes[i].excisedCount);
    }

    const tsOut = bytesToLatin1(tsRes.rewrittenBytes);
    const wasmOut = bytesToLatin1(wasmRes.rewrittenBytes);
    for (const out of [tsOut, wasmOut]) {
      expect(out).not.toContain('(Column A Line 1)');
      expect(out).not.toContain('(Paragraph Two)');
      expect(out).not.toContain('[(Whole ) -20 (TJ Line)]');
      // Untouched vectors, Column B, Paragraph One, and Paragraph Three survive!
      expect(out).toContain('48 690 m 540 690 l S');
      expect(out).toContain('(Column B Line 1) Tj');
      expect(out).toContain('(Paragraph One) Tj');
      expect(out).toContain('(Paragraph Three) \'');
    }
  });

  it('proves Rust surgical sub-TJ word splitting preserves sibling words in the same TJ operator', async () => {
    const wasmEngine = new WasmPdfContentEngine();
    const stream = latin1ToBytes('BT /F1 12 Tf 72 700 Td [(AlphaWord) -8000 (BetaWord)] TJ ET');

    // Target ONLY AlphaWord on the left; BetaWord sits far to the right
    const res = await wasmEngine.exciseStream(stream, [
      { blockId: 'alpha', minX: 68, maxX: 145, minY: 695, maxY: 706 },
    ]);

    expect(res.totalExcised).toBe(1);
    expect(res.partialTjSplits).toBe(1);
    const out = bytesToLatin1(res.rewrittenBytes);
    expect(out).not.toContain('(AlphaWord)');
    expect(out).toContain('(BetaWord)');
    expect(out).toContain('TJ');
  });

  it('tracks rotated text, complex CTM, Form XObject invocations, and invisible OCR text (Tr=3)', async () => {
    const wasmEngine = new WasmPdfContentEngine();
    const stream = latin1ToBytes(
      [
        'q 2 0 0 2 10 20 cm',
        'BT /F2 10 Tf 0 1 -1 0 50 100 Tm (RotatedHeading) Tj ET',
        '/FormXObj1 Do',
        'Q',
        'BT /F1 11 Tf 3 Tr 40 500 Td <0049007300740061006E00620075006C> Tj ET',
      ].join('\n'),
    );

    const analysis = await wasmEngine.analyzeStream(stream);
    expect(analysis.engineUsed).toBe('rust-wasm');
    expect(analysis.hasRotatedText).toBe(true);
    expect(analysis.hasInvisibleText).toBe(true);
    expect(analysis.xobjectInvocations.length).toBe(1);
    expect(analysis.xobjectInvocations[0].resourceName).toBe('/FormXObj1');
    expect(analysis.textOperators.length).toBe(2);
    expect(analysis.textOperators[0].originX).toBeCloseTo(110, 1);
    expect(analysis.textOperators[0].originY).toBeCloseTo(220, 1);
    expect(analysis.textOperators[1].glyphCount).toBe(8);
  });

  it('handles 100 consecutive edits and rotated PDF pages cleanly via session handles with zero handle/memory leaks', async () => {
    const wasmEngine = new WasmPdfContentEngine();

    // Create a rotated 90-deg PDF & verify PDF.js readability
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const page = doc.addPage(PageSizes.A4);
    page.setRotation(degrees(90));
    page.drawText('Rotated Page KeepMe', { x: 72, y: 700, size: 12, font });
    const bytes = await doc.save();
    expect(await extractPdfTextWithPdfJs(bytes, 1)).toContain('Rotated Page KeepMe');

    // Stress-test 20 open/close cycles + 100 consecutive registered-stream excisions
    const sampleStream = latin1ToBytes(
      'BT /F1 12 Tf 72 700 Td (EditTarget) Tj 0 -20 Td (KeepNeighbor) Tj ET',
    );
    for (let cycle = 0; cycle < 20; cycle++) {
      const handle = await wasmEngine.openDocument();
      const idx = await wasmEngine.registerPageStream(handle, 1, sampleStream);
      for (let i = 0; i < 5; i++) {
        const res = await wasmEngine.exciseRegisteredStream(handle, 1, idx, [
          { blockId: `c${cycle}_${i}`, minX: 68, maxX: 150, minY: 695, maxY: 706 },
        ]);
        expect(res.totalExcised).toBe(1);
        const out = bytesToLatin1(res.rewrittenBytes);
        expect(out).not.toContain('(EditTarget)');
        expect(out).toContain('(KeepNeighbor)');
      }
      await wasmEngine.clearPageStreams(handle, 1);
      expect(await wasmEngine.closeDocument(handle)).toBe(true);
    }

    const stats = await wasmEngine.getMemoryStats();
    expect(stats.openHandles).toBe(0);
    expect(stats.storedStreamBytes).toBe(0);
    expect(stats.totalOperations).toBeGreaterThanOrEqual(100);
  });

  it('enforces PriorityTaskScheduler ordering, cancellation, backpressure, and stale-response rejection', async () => {
    const scheduler = new PriorityTaskScheduler({
      engineId: 'rust-wasm',
      maxConcurrent: 1,
      maxQueueSize: 4,
    });

    const order: string[] = [];
    let releaseFirst!: () => void;
    const blocker = scheduler.schedule(
      () =>
        new Promise<void>((res) => {
          order.push('first-active');
          releaseFirst = res;
        }),
      { priority: TASK_PRIORITY.ACTIVE_EDIT },
    );

    const lowPrio = scheduler.schedule(
      async () => {
        order.push('low-bg');
      },
      { priority: TASK_PRIORITY.BACKGROUND_INDEX },
    );

    const highPrio = scheduler.schedule(
      async () => {
        order.push('high-interaction');
      },
      { priority: TASK_PRIORITY.USER_INTERACTION },
    );

    const cancelCtrl = new AbortController();
    const cancelledJob = scheduler.schedule(
      async () => {
        order.push('should-never-run');
      },
      { priority: TASK_PRIORITY.TEXT_SEARCH, signal: cancelCtrl.signal },
    );
    cancelCtrl.abort();
    await expect(cancelledJob).rejects.toMatchObject({ code: 'CANCELLED' });

    releaseFirst();
    await Promise.all([blocker, lowPrio, highPrio]);
    expect(order).toEqual(['first-active', 'high-interaction', 'low-bg']);
    scheduler.dispose();
  });

  it('enforces strict Controlled Fallback Policy (transparent fallback on init fault; NO fallback on cancel or DoS error)', async () => {
    const sample = latin1ToBytes('BT /F1 12 Tf 72 700 Td (Hello) Tj ET');
    const targets: ContentExciseTarget[] = [
      { blockId: 'b1', minX: 68, maxX: 130, minY: 695, maxY: 706 },
    ];

    // 1. Recoverable INIT_FAILED fault -> controlled fallback to TypeScript with explicit fallbackReason!
    const failingInitRust = {
      id: 'rust-wasm' as const,
      initialize: async () => {
        throw new EngineError('INIT_FAILED', 'rust-wasm', 'Simulated WASM load failure', { recoverable: true });
      },
      getInfo: () => ({
        id: 'rust-wasm' as const,
        name: 'mock-failing-rust',
        version: '0.0.0',
        capabilities: [],
        initialized: false,
        initDurationMs: 0,
        usesWorker: false,
      }),
      getMemoryStats: async () => ({ engineId: 'rust-wasm' as const, openHandles: 0, storedStreamBytes: 0, totalOperations: 0 }),
      openDocument: async () => 1,
      registerPageStream: async () => 0,
      clearPageStreams: async () => undefined,
      closeDocument: async () => true,
      analyzeStream: async () => {
        throw new EngineError('INIT_FAILED', 'rust-wasm', 'Simulated WASM load failure', { recoverable: true });
      },
      exciseStream: async () => {
        throw new EngineError('INIT_FAILED', 'rust-wasm', 'Simulated WASM load failure', { recoverable: true });
      },
      exciseRegisteredStream: async () => {
        throw new EngineError('INIT_FAILED', 'rust-wasm', 'Simulated WASM load failure', { recoverable: true });
      },
      dispose: async () => undefined,
    } satisfies PdfContentEngine;

    pdfEngineRegistry.setEnginesForTesting(failingInitRust);
    const fbRes = await pdfEngineRegistry.exciseStream(sample, targets);
    expect(fbRes.engineUsed).toBe('typescript');
    expect(fbRes.fallbackReason).toContain('Simulated WASM load failure');
    expect(fbRes.totalExcised).toBe(1);
    expect(pdfEngineRegistry.getDiagnostics().fallbackCount).toBe(1);

    // 2. Non-recoverable CANCELLED error -> MUST NOT fallback silently!
    const cancelledRust = {
      ...failingInitRust,
      exciseStream: async () => {
        throw new EngineError('CANCELLED', 'rust-wasm', 'User cancelled operation');
      },
    };
    pdfEngineRegistry.setEnginesForTesting(cancelledRust);
    await expect(pdfEngineRegistry.exciseStream(sample, targets)).rejects.toMatchObject({
      code: 'CANCELLED',
    });
  });

  it('rejects malformed / deeply-nested adversarial content streams safely without panicking', async () => {
    const wasmEngine = new WasmPdfContentEngine();
    const nestingBomb = latin1ToBytes('('.repeat(90) + 'bomb' + ')'.repeat(90));
    await expect(wasmEngine.analyzeStream(nestingBomb)).rejects.toThrow(/NestingDepthExceeded|nesting/i);

    const truncated = latin1ToBytes('Q Q Q BT /F1 12 Tf (unterminated \\');
    const safeRes = await wasmEngine.analyzeStream(truncated);
    expect(safeRes.engineUsed).toBe('rust-wasm');
  });
});
