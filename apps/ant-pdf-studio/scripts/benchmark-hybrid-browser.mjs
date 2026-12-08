import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import os from 'node:os';
import { chromium } from 'playwright';

const DIST_DIR = resolve(process.cwd(), 'dist');

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.gz': 'application/octet-stream',
};

function startStaticServer() {
  return new Promise((resolveServer) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || '/').split('?')[0];
      const safePath = reqPath === '/' ? '/index.html' : reqPath;
      const fullPath = join(DIST_DIR, safePath);
      if (!existsSync(fullPath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = extname(fullPath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_MAP[ext] || 'application/octet-stream',
        'Content-Security-Policy':
          "script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      });
      res.end(readFileSync(fullPath));
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolveServer({ server, url: `http://127.0.0.1:${addr.port}/index.html?bench=1` });
    });
  });
}

const { server, url } = await startStaticServer();
let browser;

try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__ANT_ENGINE_BENCH__), { timeout: 15000 });

  const report = await page.evaluate(async () => {
    const B = window.__ANT_ENGINE_BENCH__;

    const stats = (samples) => {
      const sorted = [...samples].sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      const median =
        sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
      const max = sorted[sorted.length - 1];
      return {
        median: Number(median.toFixed(3)),
        p95: Number(p95.toFixed(3)),
        max: Number(max.toFixed(3)),
      };
    };

    const buildSyntheticStream = (lines, useTj, padChars = 0) => {
      const pad = padChars > 0 ? 'X'.repeat(padChars) : '';
      const parts = ['q 1 0 0 1 0 0 cm\n0.2 w 48 40 m 548 40 l S\n'];
      for (let i = 0; i < lines; i++) {
        const y = (780 - (i % 45) * 16).toFixed(1);
        const x = i % 2 === 0 ? '48.0' : '310.0';
        if (useTj) {
          parts.push(
            `BT /F1 10.5 Tf 1 0 0 1 ${x} ${y} Tm [(Academic ${pad}) -20 (Line ) -15 (${i}) -1800 (ColB)] TJ ET\n`,
          );
        } else {
          parts.push(
            `BT /F1 10.5 Tf ${x} ${y} Td (Academic research paragraph line ${i} - Istanbul 2026 ${pad}) Tj ET\n`,
          );
        }
      }
      parts.push('Q\n');
      return B.latin1ToBytes(parts.join(''));
    };

    const targets = [
      { blockId: 't1', minX: 42, maxX: 200, minY: 775, maxY: 786 },
      { blockId: 't2', minX: 304, maxX: 460, minY: 615, maxY: 626 },
    ];

    // Track real browser main-thread Long Tasks (>50ms) during heavy workloads
    let longTasks = [];
    let observer = null;
    if (typeof PerformanceObserver !== 'undefined') {
      try {
        observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            longTasks.push(Number(entry.duration.toFixed(1)));
          }
        });
        observer.observe({ entryTypes: ['longtask'] });
      } catch {
        // Ignore if longtask unsupported
      }
    }

    const tsEngine = new B.TypeScriptPdfContentEngine();
    const directWasm = new B.DirectWasmPdfContentEngine();
    const workerWasm = new B.WasmPdfContentEngine();

    await tsEngine.initialize();
    const tDirectInit0 = performance.now();
    const directInfo = await directWasm.initialize();
    const directColdInitMs = Number((performance.now() - tDirectInit0).toFixed(2));

    const tWorkerInit0 = performance.now();
    const workerInfo = await workerWasm.initialize();
    const workerColdInitMs = Number((performance.now() - tWorkerInit0).toFixed(2));

    const scenarios = [
      { name: 'small_40lines_tj', lines: 40, tj: false, pad: 0, runs: 12 },
      { name: 'medium_400lines_TJ', lines: 400, tj: true, pad: 0, runs: 12 },
      { name: 'large_4000lines_TJ', lines: 4000, tj: true, pad: 0, runs: 10 },
      { name: 'stress_35000lines_3MB', lines: 35000, tj: true, pad: 0, runs: 10 },
      { name: 'massive_55000lines_10MB', lines: 55000, tj: true, pad: 105, runs: 5 },
    ];

    const streamResults = [];

    for (const sc of scenarios) {
      const bytes = buildSyntheticStream(sc.lines, sc.tj, sc.pad);
      const sizeKb = Number((bytes.byteLength / 1024).toFixed(1));

      // Warmup
      await tsEngine.exciseStream(bytes, targets);
      await directWasm.exciseStream(bytes, targets);
      await workerWasm.exciseStream(bytes, targets);

      // Register stream once inside Worker WASM handle for cached-handle measurement
      const handle = await workerWasm.openDocument();
      const sIdx = await workerWasm.registerPageStream(handle, 1, bytes);

      // 1. TypeScript (Main Thread)
      longTasks = [];
      const tsAnalyzeSamples = [];
      const tsExciseSamples = [];
      for (let r = 0; r < sc.runs; r++) {
        const a0 = performance.now();
        await tsEngine.analyzeStream(bytes);
        tsAnalyzeSamples.push(performance.now() - a0);

        const e0 = performance.now();
        await tsEngine.exciseStream(bytes, targets);
        tsExciseSamples.push(performance.now() - e0);
      }
      await new Promise((r) => setTimeout(r, 40));
      const tsLongTasks = [...longTasks];

      // 2. Rust/WASM Direct (Main Thread, zero Worker IPC)
      const directAnalyzeSamples = [];
      const directExciseSamples = [];
      for (let r = 0; r < sc.runs; r++) {
        const a0 = performance.now();
        await directWasm.analyzeStream(bytes);
        directAnalyzeSamples.push(performance.now() - a0);

        const e0 = performance.now();
        await directWasm.exciseStream(bytes, targets);
        directExciseSamples.push(performance.now() - e0);
      }

      // 3. Rust/WASM Dedicated Web Worker (Stateless Transferable + Cached Handle)
      longTasks = [];
      const workerAnalyzeSamples = [];
      const workerExciseSamples = [];
      const workerTransferSamples = [];
      const workerCachedSamples = [];
      for (let r = 0; r < sc.runs; r++) {
        const a0 = performance.now();
        await workerWasm.analyzeStream(bytes);
        workerAnalyzeSamples.push(performance.now() - a0);

        const e0 = performance.now();
        const res = await workerWasm.exciseStream(bytes, targets);
        workerExciseSamples.push(performance.now() - e0);
        workerTransferSamples.push(res.transferOverheadMs);

        const c0 = performance.now();
        await workerWasm.exciseRegisteredStream(handle, 1, sIdx, targets);
        workerCachedSamples.push(performance.now() - c0);
      }
      await new Promise((r) => setTimeout(r, 40));
      const workerLongTasks = [...longTasks];

      await workerWasm.closeDocument(handle);

      const tsExMed = stats(tsExciseSamples).median;
      const directExMed = stats(directExciseSamples).median;
      const workerExMed = stats(workerExciseSamples).median;
      const cachedExMed = stats(workerCachedSamples).median;

      streamResults.push({
        name: sc.name,
        sizeKb,
        runs: sc.runs,
        tsAnalyze: stats(tsAnalyzeSamples),
        directWasmAnalyze: stats(directAnalyzeSamples),
        workerWasmAnalyze: stats(workerAnalyzeSamples),
        tsExcise: stats(tsExciseSamples),
        directWasmExcise: stats(directExciseSamples),
        workerWasmExcise: stats(workerExciseSamples),
        workerCachedExcise: stats(workerCachedSamples),
        workerTransferOverhead: stats(workerTransferSamples),
        speedupDirectPct: Number((((tsExMed - directExMed) / Math.max(0.001, tsExMed)) * 100).toFixed(1)),
        speedupWorkerPct: Number((((tsExMed - workerExMed) / Math.max(0.001, tsExMed)) * 100).toFixed(1)),
        speedupCachedPct: Number((((tsExMed - cachedExMed) / Math.max(0.001, tsExMed)) * 100).toFixed(1)),
        tsMainThreadLongTasks: tsLongTasks.length,
        workerMainThreadLongTasks: workerLongTasks.length,
      });
    }

    // Layer C — End-to-End PDF Edit & Save Comparison (TS vs Rust/WASM Worker on real bilingual PDF)
    const samplePdf = await B.generateSampleAcademicPdf();
    const editPayload = {
      textBlocks: [
        {
          id: 'p1_edit',
          pageNumber: 1,
          originalText: 'ABSTRACT (ENGLISH)',
          text: 'BENCHMARK UPDATED TEXT 2027',
          pdfX: 312,
          pdfY: 664,
          origPdfX: 312,
          origPdfY: 664,
          pdfWidth: 130,
          pdfHeight: 14,
          normRect: { x: 0.52, y: 0.2, width: 0.22, height: 0.02 },
          fontSize: 11,
          bold: true,
          italic: false,
          colorHex: '#111827',
          align: 'left',
          modified: true,
        },
      ],
      allowVisualFallback: false,
    };

    const e2eTs = [];
    const e2eRust = [];
    let lastRustEngine = '';
    for (let r = 0; r < 10; r++) {
      const t0 = performance.now();
      await B.applyPdfContentEdits(samplePdf, { ...editPayload, forceEngine: 'typescript' });
      e2eTs.push(performance.now() - t0);

      const t1 = performance.now();
      const rr = await B.applyPdfContentEdits(samplePdf, { ...editPayload, forceEngine: 'rust-wasm' });
      lastRustEngine = rr.engineUsed;
      e2eRust.push(performance.now() - t1);
    }

    // 20-cycle handle open/close memory leak check in live Edge Worker
    const smallBytes = buildSyntheticStream(40, false);
    for (let i = 0; i < 20; i++) {
      const h = await workerWasm.openDocument();
      await workerWasm.registerPageStream(h, 1, smallBytes);
      await workerWasm.closeDocument(h);
    }
    const memStatsAfter20 = await workerWasm.getMemoryStats();

    // =========================================================================
    // Candidate #02 — PDF Binary Operations (Merge, Split/Extract, Reorder/Rotate, Optimize)
    // Real Microsoft Edge Browser WASM (Direct & Dedicated Web Worker) vs TypeScript pdf-lib
    // =========================================================================
    const tsOps = new B.TypeScriptPdfOperationsEngine();
    const directOps = new B.DirectWasmPdfOperationsEngine();
    const workerOps = new B.WasmPdfOperationsEngine();
    await tsOps.initialize();
    await directOps.initialize();
    await workerOps.initialize();

    const buildSyntheticPdf = async (pageCount) => {
      const doc = await B.PDFDocument.create();
      const font = await doc.embedFont(B.StandardFonts.Helvetica);
      for (let i = 1; i <= pageCount; i++) {
        const p = doc.addPage(B.PageSizes.A4);
        p.drawText(
          `Ant PDF Studio Candidate 02 Benchmark Page ${i} of ${pageCount} — Academic Corpus Line`,
          { x: 48, y: 760, size: 11, font },
        );
      }
      return doc.save();
    };

    const pdf100 = await buildSyntheticPdf(100);
    const pdf500 = await buildSyntheticPdf(500);
    const pdf1000 = await buildSyntheticPdf(1000);
    const bloatedBilingual = (await tsOps.mergePdfs([samplePdf, samplePdf])).bytes;

    const plan500 = [];
    for (let p = 500; p >= 1; p--) {
      plan500.push({ sourcePage: p, rotateDelta: p % 2 === 0 ? 90 : 0 });
    }
    plan500.push({ sourcePage: null, rotateDelta: 0, blankSize: 'A4' });

    const opsScenarios = [
      {
        name: 'extract_5p_from_100p',
        runs: 10,
        inputBytes: pdf100.byteLength,
        run: (eng) => eng.extractPages(pdf100, [1, 25, 50, 75, 100]),
      },
      {
        name: 'extract_5p_from_500p',
        runs: 8,
        inputBytes: pdf500.byteLength,
        run: (eng) => eng.extractPages(pdf500, [1, 100, 250, 400, 500]),
      },
      {
        name: 'extract_5p_from_1000p',
        runs: 6,
        inputBytes: pdf1000.byteLength,
        run: (eng) => eng.extractPages(pdf1000, [1, 250, 500, 750, 1000]),
      },
      {
        name: 'merge_2x100p',
        runs: 8,
        inputBytes: pdf100.byteLength * 2,
        run: (eng) => eng.mergePdfs([pdf100, pdf100]),
      },
      {
        name: 'merge_2x500p',
        runs: 5,
        inputBytes: pdf500.byteLength * 2,
        run: (eng) => eng.mergePdfs([pdf500, pdf500]),
      },
      {
        name: 'merge_2x_bilingual_fonts',
        runs: 8,
        inputBytes: samplePdf.byteLength * 2,
        run: (eng) => eng.mergePdfs([samplePdf, samplePdf]),
      },
      {
        name: 'rebuild_500p_rev_rot_blank',
        runs: 6,
        inputBytes: pdf500.byteLength,
        run: (eng) => eng.rebuildPagePlan(pdf500, plan500),
      },
      {
        name: 'optimize_bloated_bilingual',
        runs: 6,
        inputBytes: bloatedBilingual.byteLength,
        run: (eng) => eng.optimizePdf(bloatedBilingual),
      },
    ];

    const pdfOpsResults = [];
    for (const sc of opsScenarios) {
      // Warmup
      await sc.run(tsOps);
      await sc.run(directOps);
      await sc.run(workerOps);

      // 1. TS pdf-lib (Main thread)
      longTasks = [];
      const tsSamples = [];
      let tsOutBytes = 0;
      for (let r = 0; r < sc.runs; r++) {
        const t0 = performance.now();
        const res = await sc.run(tsOps);
        tsSamples.push(performance.now() - t0);
        tsOutBytes = res.outputBytes;
      }
      await new Promise((r) => setTimeout(r, 40));
      const tsLongTasks = [...longTasks];

      // 2. Rust WASM Direct
      const directSamples = [];
      for (let r = 0; r < sc.runs; r++) {
        const t0 = performance.now();
        await sc.run(directOps);
        directSamples.push(performance.now() - t0);
      }

      // 3. Rust WASM Dedicated Worker
      longTasks = [];
      const workerSamples = [];
      const xferSamples = [];
      let rustOutBytes = 0;
      let dedupObjects = 0;
      let compressedStreams = 0;
      for (let r = 0; r < sc.runs; r++) {
        const t0 = performance.now();
        const res = await sc.run(workerOps);
        workerSamples.push(performance.now() - t0);
        xferSamples.push(res.transferOverheadMs);
        rustOutBytes = res.outputBytes;
        dedupObjects = res.deduplicatedObjects;
        compressedStreams = res.compressedStreams;
      }
      await new Promise((r) => setTimeout(r, 40));
      const workerLongTasks = [...longTasks];

      const tsMed = stats(tsSamples).median;
      const directMed = stats(directSamples).median;
      const workerMed = stats(workerSamples).median;

      pdfOpsResults.push({
        name: sc.name,
        runs: sc.runs,
        inputKb: Number((sc.inputBytes / 1024).toFixed(1)),
        tsOutKb: Number((tsOutBytes / 1024).toFixed(1)),
        rustOutKb: Number((rustOutBytes / 1024).toFixed(1)),
        sizeDeltaPct: Number((((rustOutBytes - tsOutBytes) / Math.max(1, tsOutBytes)) * 100).toFixed(1)),
        dedupObjects,
        compressedStreams,
        ts: stats(tsSamples),
        directWasm: stats(directSamples),
        workerWasm: stats(workerSamples),
        workerTransferOverhead: stats(xferSamples),
        speedupDirectPct: Number((((tsMed - directMed) / Math.max(0.001, tsMed)) * 100).toFixed(1)),
        speedupWorkerPct: Number((((tsMed - workerMed) / Math.max(0.001, tsMed)) * 100).toFixed(1)),
        tsMainThreadLongTasks: tsLongTasks.length,
        workerMainThreadLongTasks: workerLongTasks.length,
      });
    }

    // =========================================================================
    // Candidate #05 — Structural PDF Security Inspector & Deep Sanitizer
    // Real Microsoft Edge Browser WASM (Direct & Dedicated Worker) vs pdf-lib + Regex
    // =========================================================================
    const securityScenarios = [
      {
        name: 'inspect_100p',
        kind: 'inspect',
        runs: 10,
        inputBytes: pdf100.byteLength,
        run: (eng) => eng.inspectSecurity(pdf100),
      },
      {
        name: 'inspect_500p',
        kind: 'inspect',
        runs: 8,
        inputBytes: pdf500.byteLength,
        run: (eng) => eng.inspectSecurity(pdf500),
      },
      {
        name: 'inspect_1000p',
        kind: 'inspect',
        runs: 6,
        inputBytes: pdf1000.byteLength,
        run: (eng) => eng.inspectSecurity(pdf1000),
      },
      {
        name: 'sanitize_100p',
        kind: 'sanitize',
        runs: 8,
        inputBytes: pdf100.byteLength,
        run: (eng) => eng.sanitizeSecurity(pdf100),
      },
      {
        name: 'sanitize_500p',
        kind: 'sanitize',
        runs: 6,
        inputBytes: pdf500.byteLength,
        run: (eng) => eng.sanitizeSecurity(pdf500),
      },
      {
        name: 'sanitize_1000p',
        kind: 'sanitize',
        runs: 5,
        inputBytes: pdf1000.byteLength,
        run: (eng) => eng.sanitizeSecurity(pdf1000),
      },
    ];

    const securityResults = [];
    for (const sc of securityScenarios) {
      await sc.run(tsOps);
      await sc.run(directOps);
      await sc.run(workerOps);

      await new Promise((r) => setTimeout(r, 50));
      longTasks = [];
      const tsSamples = [];
      for (let r = 0; r < sc.runs; r++) {
        const t0 = performance.now();
        await sc.run(tsOps);
        tsSamples.push(performance.now() - t0);
      }
      await new Promise((r) => setTimeout(r, 50));
      const tsLongTasks = [...longTasks];

      const directSamples = [];
      for (let r = 0; r < sc.runs; r++) {
        const t0 = performance.now();
        await sc.run(directOps);
        directSamples.push(performance.now() - t0);
      }

      await new Promise((r) => setTimeout(r, 50));
      longTasks = [];
      const workerSamples = [];
      const xferSamples = [];
      let objectCount = 0;
      for (let r = 0; r < sc.runs; r++) {
        const t0 = performance.now();
        const res = await sc.run(workerOps);
        workerSamples.push(performance.now() - t0);
        xferSamples.push(res.transferOverheadMs);
        if (sc.kind === 'inspect' && res.report) {
          objectCount = res.report.objectCount ?? 0;
        }
      }
      await new Promise((r) => setTimeout(r, 40));
      const workerLongTasks = [...longTasks];

      const tsMed = stats(tsSamples).median;
      const directMed = stats(directSamples).median;
      const workerMed = stats(workerSamples).median;

      securityResults.push({
        name: sc.name,
        kind: sc.kind,
        runs: sc.runs,
        inputKb: Number((sc.inputBytes / 1024).toFixed(1)),
        objectCount,
        ts: stats(tsSamples),
        directWasm: stats(directSamples),
        workerWasm: stats(workerSamples),
        workerTransferOverhead: stats(xferSamples),
        speedupDirectPct: Number((((tsMed - directMed) / Math.max(0.001, tsMed)) * 100).toFixed(1)),
        speedupWorkerPct: Number((((tsMed - workerMed) / Math.max(0.001, tsMed)) * 100).toFixed(1)),
        tsMainThreadLongTasks: tsLongTasks.length,
        workerMainThreadLongTasks: workerLongTasks.length,
      });
    }

    // =========================================================================
    // Candidate #03 — Full-Text & Turkish Search Index (Session-Resident Trigram)
    // Real Microsoft Edge Browser WASM (Direct & Dedicated Worker) vs Optimized TS
    // =========================================================================
    const tsSearch = new B.TypeScriptSearchEngine();
    const directSearch = new B.DirectWasmSearchEngine();
    const workerSearch = new B.WasmSearchEngine();
    await tsSearch.initialize();
    await directSearch.initialize();
    await workerSearch.initialize();

    const buildSearchCorpus = (docCount, pagesPerDoc) => {
      const filler =
        'Modern akademik araştırmalarda belge bütünlüğü, çevrim dışı güvenlik ve yapısal arşiv yönetimi kritik önem taşımaktadır. Empirical evaluation confirms modular architectures maintain strict privacy boundaries across large institutional archives. ';
      const basePage = filler.repeat(4);
      const hitSuffix =
        ' İstanbul Üniversitesi ile Işık Üniversitesi çevrim dışı araştırma bulguları ve Bilirkişi değerlendirmesi.';
      const docs = [];
      let totalBytes = 0;
      for (let d = 0; d < docCount; d++) {
        const isHit = d % 25 === 0;
        const pages = [];
        for (let p = 1; p <= pagesPerDoc; p++) {
          const text = isHit && p === Math.floor(pagesPerDoc / 2) + 1 ? basePage + hitSuffix : basePage;
          totalBytes += text.length;
          pages.push({ pageNumber: p, text });
        }
        docs.push({
          id: `bench_doc_${d}`,
          workspaceId: 'ws_bench',
          folderLabel: 'AcademicCorpus',
          fileName: `paper_${d}.pdf`,
          relativePath: `AcademicCorpus/paper_${d}.pdf`,
          formatId: d % 5 === 0 ? 'docx' : 'pdf',
          title: `Akademik Çalışma #${d}`,
          author: d % 2 === 0 ? 'Ayşe Yılmaz' : 'John Smith',
          fileSize: 24000,
          lastModified: 1700000000000 + d,
          pageCount: pagesPerDoc,
          pages,
          fullText: pages[0].text,
          indexedAt: 1700000000000,
        });
      }
      return { docs, totalBytes };
    };

    const searchCorpora = [
      { name: '500docs_5p_2.5MB', docCount: 500, pagesPerDoc: 5, runs: 10 },
      { name: '2000docs_5p_10MB', docCount: 2000, pagesPerDoc: 5, runs: 8 },
    ];

    const searchQueries = [
      { qName: 'turkish_hit_istanbul', opts: { query: 'istanbul', turkishAware: true } },
      { qName: 'zero_hit_miss', opts: { query: 'kuantumkriptografi', turkishAware: true } },
      { qName: 'common_word_whole', opts: { query: 'araştırmalarda', wholeWord: true, turkishAware: true } },
    ];

    const searchResults = [];
    for (const c of searchCorpora) {
      const { docs, totalBytes } = buildSearchCorpus(c.docCount, c.pagesPerDoc);
      const sizeKb = Number((totalBytes / 1024).toFixed(1));

      await directSearch.clear();
      await workerSearch.clear();

      const tSyncDirect0 = performance.now();
      await directSearch.syncDocuments(docs);
      const directSyncMs = Number((performance.now() - tSyncDirect0).toFixed(2));

      const tSyncWorker0 = performance.now();
      const indexStats = await workerSearch.syncDocuments(docs);
      const workerSyncMs = Number((performance.now() - tSyncWorker0).toFixed(2));

      for (const sq of searchQueries) {
        // Warmup
        await tsSearch.search(docs, sq.opts);
        await directSearch.search(docs, sq.opts);
        await workerSearch.search(docs, sq.opts);

        longTasks = [];
        const tsSamples = [];
        let tsHitCount = 0;
        for (let r = 0; r < c.runs; r++) {
          const t0 = performance.now();
          const res = await tsSearch.search(docs, sq.opts);
          tsSamples.push(performance.now() - t0);
          tsHitCount = res.hits.length;
        }
        await new Promise((r) => setTimeout(r, 40));
        const tsLongTasks = [...longTasks];

        const directSamples = [];
        for (let r = 0; r < c.runs; r++) {
          const t0 = performance.now();
          await directSearch.search(docs, sq.opts);
          directSamples.push(performance.now() - t0);
        }

        longTasks = [];
        const workerSamples = [];
        const xferSamples = [];
        let rustHitCount = 0;
        for (let r = 0; r < c.runs; r++) {
          const t0 = performance.now();
          const res = await workerSearch.search(docs, sq.opts);
          workerSamples.push(performance.now() - t0);
          xferSamples.push(res.transferOverheadMs);
          rustHitCount = res.hits.length;
        }
        await new Promise((r) => setTimeout(r, 40));
        const workerLongTasks = [...longTasks];

        const tsMed = stats(tsSamples).median;
        const directMed = stats(directSamples).median;
        const workerMed = stats(workerSamples).median;

        searchResults.push({
          corpus: c.name,
          query: sq.qName,
          sizeKb,
          runs: c.runs,
          directSyncMs,
          workerSyncMs,
          uniqueTrigrams: indexStats.uniqueTrigrams,
          tsHitCount,
          rustHitCount,
          ts: stats(tsSamples),
          directWasm: stats(directSamples),
          workerWasm: stats(workerSamples),
          workerTransferOverhead: stats(xferSamples),
          speedupDirectPct: Number((((tsMed - directMed) / Math.max(0.001, tsMed)) * 100).toFixed(1)),
          speedupWorkerPct: Number((((tsMed - workerMed) / Math.max(0.001, tsMed)) * 100).toFixed(1)),
          tsMainThreadLongTasks: tsLongTasks.length,
          workerMainThreadLongTasks: workerLongTasks.length,
        });
      }
    }

    // =========================================================================
    // Candidate #04 — Binary Archive Security Guard & Bounded Extractor
    // Real Microsoft Edge Browser WASM (Direct & Dedicated Worker) vs JSZip
    // =========================================================================
    const tsArchive = new B.TypeScriptArchiveEngine();
    const directArchive = new B.DirectWasmArchiveEngine();
    const workerArchive = new B.WasmArchiveEngine();
    await tsArchive.initialize();
    await directArchive.initialize();
    await workerArchive.initialize();

    const buildSyntheticZip = async (entryCount, entryTargetBytes) => {
      const z = new B.JSZip();
      const base =
        '<a:p><a:r><a:t>İstanbul Üniversitesi akademik analiz raporu ve yapısal tablo hücresi 2026.</a:t></a:r></a:p>\n';
      const chunks = [];
      let sz = 0;
      while (sz < entryTargetBytes) {
        chunks.push(base);
        sz += base.length;
      }
      const xmlBody = `<?xml version="1.0" encoding="UTF-8"?><p:sld>${chunks.join('')}</p:sld>`;
      for (let i = 1; i <= entryCount; i++) {
        z.file(`ppt/slides/slide${i}.xml`, xmlBody);
      }
      return z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
    };

    const archScenarios = [
      { name: '20_entries_80KB', count: 20, targetBytes: 4096, runs: 10 },
      { name: '100_entries_1.6MB', count: 100, targetBytes: 16384, runs: 8 },
      { name: '300_entries_9.6MB', count: 300, targetBytes: 32768, runs: 6 },
    ];

    const archiveResults = [];
    for (const sc of archScenarios) {
      const zipBytes = await buildSyntheticZip(sc.count, sc.targetBytes);
      const compKb = Number((zipBytes.byteLength / 1024).toFixed(1));

      // Warmup
      await tsArchive.auditAndExtract(zipBytes);
      await directArchive.auditAndExtract(zipBytes);
      await workerArchive.auditAndExtract(zipBytes);

      longTasks = [];
      const tsSamples = [];
      let uncompKb = 0;
      for (let r = 0; r < sc.runs; r++) {
        const t0 = performance.now();
        const res = await tsArchive.auditAndExtract(zipBytes);
        tsSamples.push(performance.now() - t0);
        uncompKb = Number((res.audit.totalUncompressedBytes / 1024).toFixed(1));
      }
      await new Promise((r) => setTimeout(r, 40));
      const tsLongTasks = [...longTasks];

      const directSamples = [];
      for (let r = 0; r < sc.runs; r++) {
        const t0 = performance.now();
        await directArchive.auditAndExtract(zipBytes);
        directSamples.push(performance.now() - t0);
      }

      longTasks = [];
      const workerSamples = [];
      const xferSamples = [];
      for (let r = 0; r < sc.runs; r++) {
        const t0 = performance.now();
        const res = await workerArchive.auditAndExtract(zipBytes);
        workerSamples.push(performance.now() - t0);
        xferSamples.push(res.transferOverheadMs);
      }
      await new Promise((r) => setTimeout(r, 40));
      const workerLongTasks = [...longTasks];

      const tsMed = stats(tsSamples).median;
      const directMed = stats(directSamples).median;
      const workerMed = stats(workerSamples).median;

      archiveResults.push({
        name: sc.name,
        runs: sc.runs,
        compKb,
        uncompKb,
        ts: stats(tsSamples),
        directWasm: stats(directSamples),
        workerWasm: stats(workerSamples),
        workerTransferOverhead: stats(xferSamples),
        speedupDirectPct: Number((((tsMed - directMed) / Math.max(0.001, tsMed)) * 100).toFixed(1)),
        speedupWorkerPct: Number((((tsMed - workerMed) / Math.max(0.001, tsMed)) * 100).toFixed(1)),
        tsMainThreadLongTasks: tsLongTasks.length,
        workerMainThreadLongTasks: workerLongTasks.length,
      });
    }

    // =========================================================================
    // Candidate #06 — UYAP (.udf) Codec & DOCX Structural Pre-Flight
    // Real Microsoft Edge Browser WASM (Direct & Dedicated Worker) vs JSZip + DOMParser
    // =========================================================================
    const tsFmt = new B.TypeScriptFormatCodecEngine();
    const directFmt = new B.DirectWasmFormatCodecEngine();
    const workerFmt = new B.WasmFormatCodecEngine();
    await tsFmt.initialize();
    await directFmt.initialize();
    await workerFmt.initialize();

    const buildSyntheticTiptapDoc = (paragraphs, tableRows) => {
      const content = [
        {
          type: 'heading',
          attrs: { level: 1, textAlign: 'center' },
          content: [{ type: 'text', text: 'İSTANBUL BÖLGE ADLİYE MAHKEMESİ BİLİRKİŞİ RAPORU' }],
        },
      ];
      for (let i = 0; i < paragraphs; i++) {
        content.push({
          type: 'paragraph',
          attrs: { textAlign: 'justify' },
          content: [
            { type: 'text', text: `Madde ${i + 1}: `, marks: [{ type: 'bold' }] },
            {
              type: 'text',
              text: 'Türkçe karakter bütünlüğü (ç, ğ, ı, İ, ö, ş, ü), çevrim dışı belge doğruluğu ve akademik analiz sonuçları eksiksiz biçimde kayıt altına alınmıştır.',
              marks: [{ type: 'italic' }, { type: 'textStyle', attrs: { color: '#1e3a8a', fontSize: '11pt' } }],
            },
          ],
        });
      }
      const rows = [];
      for (let r = 0; r < tableRows; r++) {
        rows.push({
          type: 'tableRow',
          content: [
            { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: `Kayıt ${r + 1}` }] }] },
            { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'İstanbul Üniversitesi — Bilirkişi İncelemesi' }] }] },
            { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '%99.8 Doğruluk' }] }] },
          ],
        });
      }
      content.push({ type: 'table', content: rows });
      return { type: 'doc', content };
    };

    const buildSyntheticDocx = async (paragraphs) => {
      const z = new B.JSZip();
      const parts = [
        '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>',
      ];
      for (let i = 0; i < paragraphs; i++) {
        parts.push(
          `<w:p><w:r><w:t>Paragraf ${i + 1}: İstanbul akademik rapor metni ve Türkçe karakter doğrulama.</w:t></w:r></w:p>`,
        );
      }
      parts.push('<w:ins w:id="1"><w:p><w:r><w:t>Revizyon</w:t></w:r></w:p></w:ins></w:body></w:document>');
      z.file('word/document.xml', parts.join(''));
      return z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
    };

    const docSmall = buildSyntheticTiptapDoc(40, 10);
    const docMed = buildSyntheticTiptapDoc(400, 80);
    const docLarge = buildSyntheticTiptapDoc(2000, 300);

    const udfSmall = (await directFmt.buildUdf(docSmall)).bytes;
    const udfMed = (await directFmt.buildUdf(docMed)).bytes;
    const udfLarge = (await directFmt.buildUdf(docLarge)).bytes;

    const docxSmall = await buildSyntheticDocx(100);
    const docxMed = await buildSyntheticDocx(1000);
    const docxLarge = await buildSyntheticDocx(5000);

    const formatScenarios = [
      { name: 'udf_import_40p_10r', runs: 10, inputKb: Number((udfSmall.byteLength / 1024).toFixed(1)), run: (e) => e.parseUdf(udfSmall) },
      { name: 'udf_import_400p_80r', runs: 8, inputKb: Number((udfMed.byteLength / 1024).toFixed(1)), run: (e) => e.parseUdf(udfMed) },
      { name: 'udf_import_2000p_300r', runs: 6, inputKb: Number((udfLarge.byteLength / 1024).toFixed(1)), run: (e) => e.parseUdf(udfLarge) },
      { name: 'udf_export_40p_10r', runs: 10, inputKb: Number((udfSmall.byteLength / 1024).toFixed(1)), run: (e) => e.buildUdf(docSmall) },
      { name: 'udf_export_400p_80r', runs: 8, inputKb: Number((udfMed.byteLength / 1024).toFixed(1)), run: (e) => e.buildUdf(docMed) },
      { name: 'udf_export_2000p_300r', runs: 5, inputKb: Number((udfLarge.byteLength / 1024).toFixed(1)), run: (e) => e.buildUdf(docLarge) },
      { name: 'docx_inspect_100p', runs: 10, inputKb: Number((docxSmall.byteLength / 1024).toFixed(1)), run: (e) => e.inspectDocx(docxSmall) },
      { name: 'docx_inspect_1000p', runs: 8, inputKb: Number((docxMed.byteLength / 1024).toFixed(1)), run: (e) => e.inspectDocx(docxMed) },
      { name: 'docx_inspect_5000p', runs: 6, inputKb: Number((docxLarge.byteLength / 1024).toFixed(1)), run: (e) => e.inspectDocx(docxLarge) },
    ];

    const formatResults = [];
    for (const sc of formatScenarios) {
      await sc.run(tsFmt);
      await sc.run(directFmt);
      await sc.run(workerFmt);

      await new Promise((r) => setTimeout(r, 50));
      longTasks = [];
      const tsSamples = [];
      for (let r = 0; r < sc.runs; r++) {
        const t0 = performance.now();
        await sc.run(tsFmt);
        tsSamples.push(performance.now() - t0);
      }
      await new Promise((r) => setTimeout(r, 50));
      const tsLongTasks = [...longTasks];

      const directSamples = [];
      for (let r = 0; r < sc.runs; r++) {
        const t0 = performance.now();
        await sc.run(directFmt);
        directSamples.push(performance.now() - t0);
      }

      await new Promise((r) => setTimeout(r, 50));
      longTasks = [];
      const workerSamples = [];
      const xferSamples = [];
      for (let r = 0; r < sc.runs; r++) {
        const t0 = performance.now();
        const res = await sc.run(workerFmt);
        workerSamples.push(performance.now() - t0);
        xferSamples.push(res.transferOverheadMs);
      }
      await new Promise((r) => setTimeout(r, 50));
      const workerLongTasks = [...longTasks];

      const tsMed = stats(tsSamples).median;
      const directMed = stats(directSamples).median;
      const workerMed = stats(workerSamples).median;

      formatResults.push({
        name: sc.name,
        runs: sc.runs,
        inputKb: sc.inputKb,
        ts: stats(tsSamples),
        directWasm: stats(directSamples),
        workerWasm: stats(workerSamples),
        workerTransferOverhead: stats(xferSamples),
        speedupDirectPct: Number((((tsMed - directMed) / Math.max(0.001, tsMed)) * 100).toFixed(1)),
        speedupWorkerPct: Number((((tsMed - workerMed) / Math.max(0.001, tsMed)) * 100).toFixed(1)),
        tsMainThreadLongTasks: tsLongTasks.length,
        workerMainThreadLongTasks: workerLongTasks.length,
      });
    }

    if (observer) observer.disconnect();
    await workerFmt.dispose();
    await workerArchive.dispose();
    await directSearch.dispose();
    await workerSearch.dispose();
    await workerOps.dispose();
    await workerWasm.dispose();

    const jsHeapMb =
      performance.memory && typeof performance.memory.usedJSHeapSize === 'number'
        ? Number((performance.memory.usedJSHeapSize / (1024 * 1024)).toFixed(1))
        : null;

    return {
      directColdInitMs,
      workerColdInitMs,
      workerUsesWorker: workerInfo.usesWorker,
      directVersion: directInfo.version,
      streamResults,
      pdfOpsResults,
      securityResults,
      searchResults,
      archiveResults,
      formatResults,
      e2eEditSave: {
        ts: stats(e2eTs),
        rustWorker: stats(e2eRust),
        rustEngineUsed: lastRustEngine,
      },
      memStatsAfter20,
      jsHeapMb,
    };
  });

  if (errors.length > 0) {
    throw new Error(`Browser benchmark console/page errors:\n${errors.join('\n')}`);
  }

  console.log('=== Ant PDF Studio — Real Microsoft Edge Browser WASM & E2E Benchmark ===');
  console.log(`OS: ${os.type()} ${os.release()} (${os.arch()}) | CPU: ${os.cpus()[0]?.model}`);
  console.log(
    `Cold Init: Direct WASM=${report.directColdInitMs} ms | Worker WASM=${report.workerColdInitMs} ms (usesWorker=${report.workerUsesWorker})`,
  );
  console.log('\n--- Candidate #01: Content-Stream Excision ---');
  for (const r of report.streamResults) {
    console.log(
      `${r.name.padEnd(25)} (${String(r.sizeKb).padStart(7)} KB) | ` +
        `TS med=${r.tsExcise.median}ms (LT=${r.tsMainThreadLongTasks}) | ` +
        `WASM-Direct med=${r.directWasmExcise.median}ms (${r.speedupDirectPct}%) | ` +
        `WASM-Worker med=${r.workerWasmExcise.median}ms (${r.speedupWorkerPct}%, xfer=${r.workerTransferOverhead.median}ms, LT=${r.workerMainThreadLongTasks}) | ` +
        `CachedHandle med=${r.workerCachedExcise.median}ms (${r.speedupCachedPct}%)`,
    );
  }
  console.log('\n--- Candidate #02: PDF Binary Operations (pdf-lib vs Rust/WASM) ---');
  for (const r of report.pdfOpsResults) {
    console.log(
      `${r.name.padEnd(28)} (in=${String(r.inputKb).padStart(7)} KB) | ` +
        `TS med=${r.ts.median}ms (LT=${r.tsMainThreadLongTasks}, out=${r.tsOutKb}KB) | ` +
        `WASM-Direct med=${r.directWasm.median}ms (${r.speedupDirectPct}%) | ` +
        `WASM-Worker med=${r.workerWasm.median}ms (${r.speedupWorkerPct}%, xfer=${r.workerTransferOverhead.median}ms, LT=${r.workerMainThreadLongTasks}, out=${r.rustOutKb}KB [${r.sizeDeltaPct}%], dedup=${r.dedupObjects})`,
    );
  }
  console.log('\n--- Candidate #03: Full-Text & Turkish Search Index (Optimized TS vs Rust/WASM Trigram Index) ---');
  for (const r of report.searchResults) {
    console.log(
      `${(r.corpus + '/' + r.query).padEnd(39)} (${String(r.sizeKb).padStart(7)} KB, sync=${r.workerSyncMs}ms) | ` +
        `TS med=${r.ts.median}ms (LT=${r.tsMainThreadLongTasks}, hits=${r.tsHitCount}) | ` +
        `WASM-Direct med=${r.directWasm.median}ms (${r.speedupDirectPct}%) | ` +
        `WASM-Worker med=${r.workerWasm.median}ms (${r.speedupWorkerPct}%, xfer=${r.workerTransferOverhead.median}ms, LT=${r.workerMainThreadLongTasks}, hits=${r.rustHitCount})`,
    );
  }
  console.log('\n--- Candidate #04: Binary Archive Guard & Bounded Extract (JSZip vs Rust/WASM) ---');
  for (const r of report.archiveResults) {
    console.log(
      `${r.name.padEnd(24)} (zip=${String(r.compKb).padStart(6)} KB -> ${String(r.uncompKb).padStart(7)} KB) | ` +
        `JSZip med=${r.ts.median}ms (LT=${r.tsMainThreadLongTasks}) | ` +
        `WASM-Direct med=${r.directWasm.median}ms (${r.speedupDirectPct}%) | ` +
        `WASM-Worker med=${r.workerWasm.median}ms (${r.speedupWorkerPct}%, xfer=${r.workerTransferOverhead.median}ms, LT=${r.workerMainThreadLongTasks})`,
    );
  }
  console.log('\n--- Candidate #05: Structural PDF Security Inspector & Deep Sanitizer (pdf-lib+Regex vs Rust/WASM) ---');
  for (const r of report.securityResults) {
    console.log(
      `${r.name.padEnd(20)} (in=${String(r.inputKb).padStart(7)} KB${r.objectCount ? `, objs=${r.objectCount}` : ''}) | ` +
        `TS med=${r.ts.median}ms (LT=${r.tsMainThreadLongTasks}) | ` +
        `WASM-Direct med=${r.directWasm.median}ms (${r.speedupDirectPct}%) | ` +
        `WASM-Worker med=${r.workerWasm.median}ms (${r.speedupWorkerPct}%, xfer=${r.workerTransferOverhead.median}ms, LT=${r.workerMainThreadLongTasks})`,
    );
  }
  console.log('\n--- Candidate #06: UYAP (.udf) Codec & DOCX Structural Pre-Flight (JSZip+DOMParser vs Rust/WASM) ---');
  for (const r of report.formatResults) {
    console.log(
      `${r.name.padEnd(24)} (in=${String(r.inputKb).padStart(6)} KB) | ` +
        `TS med=${r.ts.median}ms (LT=${r.tsMainThreadLongTasks}) | ` +
        `WASM-Direct med=${r.directWasm.median}ms (${r.speedupDirectPct}%) | ` +
        `WASM-Worker med=${r.workerWasm.median}ms (${r.speedupWorkerPct}%, xfer=${r.workerTransferOverhead.median}ms, LT=${r.workerMainThreadLongTasks})`,
    );
  }
  console.log('');
  console.log(
    `E2E Full PDF Edit+Save (10 runs): TS med=${report.e2eEditSave.ts.median}ms | Rust-Worker med=${report.e2eEditSave.rustWorker.median}ms (engine=${report.e2eEditSave.rustEngineUsed})`,
  );
  console.log(
    `20-Cycle Leak Audit: openHandles=${report.memStatsAfter20.openHandles}, storedStreamBytes=${report.memStatsAfter20.storedStreamBytes}, wasmLinearMemoryKB=${Math.round((report.memStatsAfter20.wasmLinearMemoryBytes || 0) / 1024)}, jsHeapMB=${report.jsHeapMb}`,
  );
  console.log('\nBENCH_JSON:' + JSON.stringify(report));
} finally {
  if (browser) await browser.close();
  server.close();
}
