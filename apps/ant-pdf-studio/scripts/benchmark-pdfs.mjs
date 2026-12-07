import os from 'node:os';
import { performance } from 'node:perf_hooks';
import { PDFDocument, PageSizes, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

async function buildSyntheticPdf(pageCount) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);

  for (let i = 1; i <= pageCount; i++) {
    const page = doc.addPage(PageSizes.A4);
    page.drawText(`Ant PDF Studio Benchmark — Page ${i} of ${pageCount}`, {
      x: 48,
      y: 780,
      size: 13,
      font,
    });
    for (let line = 0; line < 18; line++) {
      page.drawText(
        `Paragraph ${i}.${line + 1}: Offline document processing benchmark evaluating parsing, search, and virtualization.`,
        { x: 48, y: 740 - line * 22, size: 9.5, font },
      );
    }
    if (i === Math.ceil(pageCount / 2)) {
      page.drawText('TARGET_MARKER_ACADEMIC_RESEARCH_NEEDLE_2026', {
        x: 48,
        y: 300,
        size: 11,
        font,
      });
    }
  }
  return doc.save();
}

async function runScenario(pageCount) {
  if (global.gc) global.gc();
  const heapBefore = process.memoryUsage().heapUsed;

  const tGen0 = performance.now();
  const pdfBytes = await buildSyntheticPdf(pageCount);
  const genMs = performance.now() - tGen0;

  // 1. pdfjs-dist parse & load
  const tLoad0 = performance.now();
  const loadingTask = getDocument({ data: new Uint8Array(pdfBytes), verbosity: 0 });
  const proxy = await loadingTask.promise;
  const loadMs = performance.now() - tLoad0;

  // 2. Full-document text extraction + search
  const tSearch0 = performance.now();
  let needleHits = 0;
  for (let p = 1; p <= proxy.numPages; p++) {
    const page = await proxy.getPage(p);
    const tc = await page.getTextContent();
    const pageText = tc.items.map((it) => ('str' in it ? it.str : '')).join(' ');
    if (pageText.includes('TARGET_MARKER_ACADEMIC_RESEARCH_NEEDLE_2026')) {
      needleHits++;
    }
  }
  const searchMs = performance.now() - tSearch0;
  await loadingTask.destroy();

  // 3. pdf-lib split (extract first 5 pages) & reload
  const tSplit0 = performance.now();
  const srcDoc = await PDFDocument.load(pdfBytes);
  const outDoc = await PDFDocument.create();
  const extractIndices = Array.from({ length: Math.min(5, pageCount) }, (_, i) => i);
  const copied = await outDoc.copyPages(srcDoc, extractIndices);
  copied.forEach((p) => outDoc.addPage(p));
  const splitBytes = await outDoc.save();
  const splitMs = performance.now() - tSplit0;

  const heapAfter = process.memoryUsage().heapUsed;
  const heapDeltaMb = Math.max(0, (heapAfter - heapBefore) / (1024 * 1024));

  return {
    pages: pageCount,
    fileSizeKb: Number((pdfBytes.byteLength / 1024).toFixed(1)),
    genMs: Number(genMs.toFixed(1)),
    loadMs: Number(loadMs.toFixed(1)),
    searchMs: Number(searchMs.toFixed(1)),
    needleHits,
    splitMs: Number(splitMs.toFixed(1)),
    splitSizeKb: Number((splitBytes.byteLength / 1024).toFixed(1)),
    heapDeltaMb: Number(heapDeltaMb.toFixed(1)),
  };
}

console.log('=== Ant PDF Studio — Real Hardware PDF Benchmark ===');
console.log(`OS: ${os.type()} ${os.release()} (${os.arch()})`);
console.log(`CPU: ${os.cpus()[0]?.model ?? 'Unknown'} (${os.cpus().length} logical cores)`);
console.log(`Total RAM: ${(os.totalmem() / (1024 ** 3)).toFixed(1)} GB`);
console.log(`Node: ${process.version}`);
console.log('');

const results = [];
for (const pages of [10, 100, 500, 1000]) {
  const r = await runScenario(pages);
  results.push(r);
  console.log(
    `${String(r.pages).padStart(4)} pages | ${String(r.fileSizeKb).padStart(7)} KB | ` +
      `PDF.js load: ${String(r.loadMs).padStart(6)} ms | Full-text search: ${String(r.searchMs).padStart(7)} ms (hits=${r.needleHits}) | ` +
      `Split(5p): ${String(r.splitMs).padStart(6)} ms | Heap delta: ${r.heapDeltaMb} MB`,
  );
}

// 500-Document Turkish-aware Local Folder Index Search Benchmark
const docs500 = Array.from({ length: 500 }, (_, i) =>
  i % 25 === 0
    ? `Akademik Çalışma #${i}: İstanbul Üniversitesi çevrim dışı belge yönetimi ve araştırma güvenliği.`
    : `Research Paper #${i}: Virtualized offline document rendering and structured OOXML conversion.`,
);
const tIdx0 = performance.now();
let idxHits = 0;
const qFold = 'istanbul'.normalize('NFC').toLocaleLowerCase('tr-TR');
for (const docText of docs500) {
  if (docText.normalize('NFC').toLocaleLowerCase('tr-TR').includes(qFold)) {
    idxHits++;
  }
}
const idxMs = Number((performance.now() - tIdx0).toFixed(2));
console.log(`\n500-doc Turkish-aware local index search: ${idxMs} ms (hits=${idxHits} / 20 expected)`);
console.log('\nJSON_RESULTS:' + JSON.stringify({ pdfScenarios: results, folderSearch500DocsMs: idxMs, folderSearchHits: idxHits }));
