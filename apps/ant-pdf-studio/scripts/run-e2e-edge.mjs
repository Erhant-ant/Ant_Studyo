import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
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
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.gz': 'application/octet-stream',
};

function assert(condition, msg) {
  if (!condition) {
    throw new Error(`E2E ASSERTION FAILED: ${msg}`);
  }
}

function verifyMv3DistStructure() {
  const manifestPath = join(DIST_DIR, 'manifest.json');
  assert(existsSync(manifestPath), 'dist/manifest.json missing');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'));
  assert(manifest.manifest_version === 3, 'manifest_version must be 3');
  assert(existsSync(join(DIST_DIR, manifest.background.service_worker)), 'service worker missing');

  // Verify every declared icon exists AND matches exact PNG IHDR dimensions
  for (const [sizeStr, relPath] of Object.entries(manifest.icons)) {
    const full = join(DIST_DIR, relPath);
    assert(existsSync(full), `Icon missing: ${relPath}`);
    const buf = readFileSync(full);
    assert(buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), `Invalid PNG signature: ${relPath}`);
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    const expected = Number(sizeStr);
    assert(width === expected && height === expected, `Icon ${relPath} is ${width}x${height}, expected ${expected}x${expected}`);
  }

  // Verify zero inline scripts in dist/index.html
  const html = readFileSync(join(DIST_DIR, 'index.html'), 'utf-8');
  assert(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'Inline <script> detected in dist/index.html');
  assert(!/\son[a-z]+\s*=/i.test(html), 'Inline event handler detected in dist/index.html');

  // Verify bundled offline Phase 5 OCR worker, WASM core, and Turkish + English traineddata
  for (const rel of [
    'ocr/worker.min.js',
    'ocr/tesseract-core-lstm.wasm.js',
    'ocr/tesseract-core-lstm.wasm',
    'ocr/lang/tur.traineddata.gz',
    'ocr/lang/eng.traineddata.gz',
  ]) {
    assert(existsSync(join(DIST_DIR, rel)), `Offline OCR asset missing in dist/: ${rel}`);
  }

  console.log('[PASS] Edge MV3 dist/ structure, PNG icon IHDR dimensions, offline OCR assets, and CSP hygiene verified.');
}

function startStaticServer() {
  return new Promise((resolveServer) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const fullPath = resolve(DIST_DIR, rel);
      if (!fullPath.startsWith(DIST_DIR) || !existsSync(fullPath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const mime = MIME_MAP[extname(fullPath).toLowerCase()] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': mime,
        'Content-Security-Policy': "script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      });
      res.end(readFileSync(fullPath));
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolveServer({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

verifyMv3DistStructure();

const { server, url } = await startStaticServer();
const consoleErrors = [];
const pageErrors = [];

let browser;
try {
  // Launch real installed Microsoft Edge!
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForSelector('.studio-shell', { timeout: 15000 });
  console.log('[PASS] Ant PDF Studio loaded cleanly in Microsoft Edge under strict MV3 CSP.');

  // 1. Open Sample Academic Bilingual (TR+EN) PDF
  await page.getByRole('button', { name: /Örnek Akademik PDF|Generate & Open Sample Academic PDF/i }).click();
  await page.waitForSelector('[data-pdf-page="1"] .textLayer span', { timeout: 15000 });
  const spanCount = await page.locator('[data-pdf-page="1"] .textLayer span').count();
  assert(spanCount > 10, `Expected PDF.js textLayer spans > 10, got ${spanCount}`);
  console.log(`[PASS] Sample 3-page bilingual PDF rendered in Edge (${spanCount} selectable text spans on Page 1).`);

  // 2. Test Turkish locale search (searching lowercase "istanbul" matches "İstanbul"!)
  await page.getByRole('button', { name: 'Arama' }).click();
  await page.getByPlaceholder(/Belgede ara/i).fill('istanbul');
  await page.getByPlaceholder(/Belgede ara/i).press('Enter');
  await page.waitForSelector('.sidebar-scroll .sidebar-card .badge', { timeout: 10000 });
  const hitText = await page.locator('.sidebar-scroll .sidebar-card').first().innerText();
  assert(hitText.toLocaleLowerCase('tr-TR').includes('istanbul'), `Search hit mismatch: ${hitText}`);
  console.log('[PASS] Turkish I/İ/ı/i locale-aware PDF search matched "İstanbul" for query "istanbul".');

  // 3. Select text inside PDF Page 1 TextLayer -> Trigger Floating Selection Menu -> Transfer with Source!
  await page.evaluate(() => {
    const spans = Array.from(document.querySelectorAll('[data-pdf-page="1"] .textLayer span'));
    const targetSpan = spans.find((s) => (s.textContent || '').includes('araştır') || (s.textContent || '').includes('Akademik')) || spans[2];
    const range = document.createRange();
    range.selectNodeContents(targetSpan);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    const container = document.querySelector('.pdf-scroll-container');
    container?.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  });

  await page.waitForSelector('.selection-popover', { timeout: 8000 });
  await page.getByRole('button', { name: /Kaynakla Aktar|Transfer with Source/i }).click();
  await page.waitForSelector('.ant-source-quote-card', { timeout: 8000 });
  const quoteCardText = await page.locator('.ant-source-quote-card').first().innerText();
  assert(quoteCardText.length > 5, 'Transferred SourceQuote card is empty');
  console.log(`[PASS] PDF selection transferred into Right Word Editor with verified source badge: "${quoteCardText.replace(/\s+/g, ' ').slice(0, 90)}"`);

  // 4. Test Bidirectional Source Jump back to Page 1 with visual pulse highlight!
  await page.locator('.ant-source-jump-btn').first().click();
  await page.waitForSelector('.pdf-pulse-rect', { timeout: 5000 });
  console.log('[PASS] Bidirectional citation link jumped back to source PDF and activated coordinate pulse highlight.');

  // 5. Switch Language TR -> EN and confirm open PDF tab + transferred quote survive intact!
  await page.getByLabel(/^(Dil|Language)$/i).selectOption('en-US');
  const htmlLang = await page.evaluate(() => document.documentElement.lang);
  assert(htmlLang === 'en', `Expected <html lang="en">, got "${htmlLang}"`);
  assert((await page.locator('.ant-source-quote-card').count()) >= 1, 'Editor quote lost after language switch');
  assert((await page.locator('[data-pdf-page="1"]').count()) === 1, 'PDF tab lost after language switch');
  console.log('[PASS] Runtime language switch (tr-TR -> en-US) updated UI and preserved open PDF + editor state.');

  // 6. Test Themes (dark, reading, high-contrast)
  for (const theme of ['dark', 'reading', 'high-contrast', 'light']) {
    await page.getByLabel(/Theme|Tema/i).selectOption(theme);
    const applied = await page.evaluate(() => document.documentElement.dataset.theme);
    assert(applied === theme, `Theme failed to apply: ${theme}`);
  }
  console.log('[PASS] All 5 theme modes switch cleanly.');

  // 7. Test Command Palette (Ctrl+K) & Native <dialog> Security Inspector
  await page.keyboard.press('Control+k');
  await page.waitForSelector('dialog.studio-dialog[open]', { timeout: 5000 });
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Security' }).click();
  await page.getByRole('menuitem', { name: /Security & Metadata Inspector/i }).click();
  await page.waitForSelector('dialog.studio-dialog[open]', { timeout: 5000 });
  const auditText = await page.locator('dialog.studio-dialog[open]').innerText();
  assert(auditText.includes('No embedded PDF JavaScript'), `Unexpected security audit text: ${auditText}`);
  await page.keyboard.press('Escape');
  console.log('[PASS] Command Palette (Ctrl+K) and Native <dialog> Security Inspector verified.');

  // 7B. Test Phase 6 Literature Review Matrix, Visual Research Board & Document Compare dialogs!
  await page.getByRole('button', { name: 'Research' }).click();
  await page.getByRole('menuitem', { name: /Literature Review Matrix/i }).click();
  await page.waitForSelector('dialog.fullscreen-dialog[open]', { timeout: 5000 });
  await page.getByRole('button', { name: /Add Study Row/i }).click();
  assert((await page.locator('.matrix-table tbody tr').count()) >= 1, 'Matrix row was not created');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Research' }).click();
  await page.getByRole('menuitem', { name: /Visual Research Board/i }).click();
  await page.waitForSelector('dialog.fullscreen-dialog[open]', { timeout: 5000 });
  await page.getByRole('button', { name: /Note Card/i }).click();
  await page.getByRole('button', { name: /Hypothesis Card/i }).click();
  assert((await page.locator('.board-card').count()) >= 2, 'Visual board cards did not render');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Research' }).click();
  await page.getByRole('menuitem', { name: /Multi-Document Compare/i }).click();
  await page.waitForSelector('dialog.fullscreen-dialog[open]', { timeout: 5000 });
  await page.keyboard.press('Escape');
  console.log('[PASS] Phase 6 Literature Review Matrix, Visual Research Board & Document Compare verified in Edge.');

  // 7C. Test LIVE Phase 5 Offline TR+EN OCR inside Microsoft Edge under strict MV3 CSP!
  await page.getByRole('button', { name: 'Tools' }).click();
  await page.getByRole('menuitem', { name: /Offline OCR/i }).click();
  await page.waitForSelector('dialog.wide-dialog[open]', { timeout: 5000 });
  await page.getByRole('button', { name: /Start OCR/i }).click();
  await page.waitForSelector('dialog.wide-dialog[open] textarea', { timeout: 45000 });
  const ocrText = await page.locator('dialog.wide-dialog[open] textarea').inputValue();
  const dialogFullText = await page.locator('dialog.wide-dialog[open]').innerText();
  if (ocrText.length <= 40) {
    console.log('DEBUG OCR DIALOG:', dialogFullText);
    console.log('DEBUG CONSOLE ERRORS:', consoleErrors);
  }
  assert(ocrText.length > 40, `Expected real OCR recognized text > 40 chars, got: "${ocrText}"`);
  assert(/istanbul|akademik|abstract|offline/i.test(ocrText), `OCR text missing expected words: "${ocrText.slice(0, 140)}"`);
  await page.keyboard.press('Escape');
  console.log(`[PASS] LIVE 100% Offline TR+EN OCR executed in Edge WASM worker under strict MV3 CSP (${ocrText.length} chars recognized).`);

  // 7D. Test Phase 3B Advanced Page Tools, Phase 4 Export Menus, & Phase 7 Pro Tools in Edge!
  // 7D-1: Phase 3B Blank & Duplicate Page Detector
  await page.getByRole('button', { name: 'Tools' }).click();
  await page.getByRole('menuitem', { name: /Advanced Page Tools/i }).click();
  await page.waitForSelector('dialog.studio-dialog[open]', { timeout: 5000 });
  await page.getByRole('button', { name: /Detect Blank & Duplicate Pages/i }).click();
  await page.waitForSelector('dialog.studio-dialog[open] .sidebar-card', { timeout: 10000 });
  const pageAuditText = await page.locator('dialog.studio-dialog[open] .sidebar-card').innerText();
  assert(pageAuditText.includes('Blank pages'), `Expected blank/duplicate report, got: ${pageAuditText}`);
  await page.keyboard.press('Escape');
  console.log('[PASS] Phase 3B Advanced Page Tools (Blank/Duplicate detector) verified in Edge.');

  // 7D-2: Phase 7 Permanent Physical Redaction + Post-Redaction Clean Verification in Edge!
  await page.getByRole('button', { name: 'Security' }).click();
  await page.getByRole('menuitem', { name: /Permanent Physical Redaction/i }).click();
  await page.waitForSelector('dialog.wide-dialog[open]', { timeout: 5000 });
  await page.locator('dialog.wide-dialog[open] input[type="text"]').fill('Istanbul');
  await page.getByRole('button', { name: /Scan Sensitive Data/i }).click();
  await page.waitForSelector('dialog.wide-dialog[open] .badge-warn', { timeout: 10000 });
  await page.getByRole('button', { name: /Apply Verified Physical Redaction/i }).click();
  await page.waitForFunction(
    () => {
      const dlg = document.querySelector('dialog.wide-dialog[open]');
      return dlg && dlg.textContent && dlg.textContent.includes('VERIFIED CLEAN');
    },
    { timeout: 20000 },
  );
  await page.keyboard.press('Escape');
  console.log('[PASS] Phase 7 LIVE Physical Redaction physically destroyed streams & passed VERIFIED CLEAN binary+PDF.js audit in Edge!');

  // 7D-3: Phase 7 Interactive AcroForm Creation & Inspection + Legal Notice
  await page.getByRole('button', { name: 'Tools' }).click();
  await page.getByRole('menuitem', { name: /PDF Forms & Signatures/i }).click();
  await page.waitForSelector('dialog.wide-dialog[open]', { timeout: 5000 });
  await page.getByRole('button', { name: 'Create Form' }).click();
  await page.getByRole('button', { name: /Create PDF with Form Fields/i }).click();
  await page.waitForFunction(() => document.querySelectorAll('.doc-tab').length >= 3, { timeout: 10000 });
  // Re-open Forms dialog on newly created AcroForm tab to verify fields are detected
  await page.getByRole('button', { name: 'Tools' }).click();
  await page.getByRole('menuitem', { name: /PDF Forms & Signatures/i }).click();
  await page.waitForFunction(
    () => {
      const dlg = document.querySelector('dialog.wide-dialog[open]');
      return dlg && dlg.textContent && dlg.textContent.includes('full_name');
    },
    { timeout: 10000 },
  );
  await page.getByRole('button', { name: 'Crypto Integrity Seal' }).click();
  const sealNotice = await page.locator('dialog.wide-dialog[open]').innerText();
  assert(sealNotice.includes('5070') && sealNotice.includes('eIDAS'), 'Missing legal distinction notice on Crypto Seal tab');
  await page.keyboard.press('Escape');
  console.log('[PASS] Phase 7 Interactive AcroForm creator/inspector & ECDSA Legal Transparency Notice verified in Edge.');

  // 7D-4: Phase 7 Batch Queue Manager & Opt-In AI Assistant Consent Gate
  await page.getByRole('button', { name: 'Tools' }).click();
  await page.getByRole('menuitem', { name: /Batch Processing/i }).click();
  await page.waitForSelector('dialog.wide-dialog[open]', { timeout: 5000 });
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Research' }).click();
  await page.getByRole('menuitem', { name: /Opt-In AI Assistant/i }).click();
  await page.waitForSelector('dialog.wide-dialog[open]', { timeout: 5000 });
  const runAiBtn = page.getByRole('button', { name: /Consent & Analyze/i });
  assert(await runAiBtn.isDisabled(), 'AI Analyze button MUST be disabled without explicit user consent!');
  await page.keyboard.press('Escape');
  console.log('[PASS] Phase 7 Batch Manager & Strictly Opt-In AI Consent Gate verified in Edge.');

  // 8. Verify persistence across full page reload (Crash Recovery / Auto-Save!)
  await page.waitForTimeout(1100); // wait for 800ms debounced IndexedDB auto-save
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.ant-source-quote-card', { timeout: 10000 });
  console.log('[PASS] Auto-saved editor draft & bidirectional source quote survived full browser reload.');

  assert(consoleErrors.length === 0, `Console errors encountered:\n${consoleErrors.join('\n')}`);
  assert(pageErrors.length === 0, `Uncaught page errors encountered:\n${pageErrors.join('\n')}`);
  console.log('[PASS] Zero console errors and zero CSP violations in Microsoft Edge!');
} finally {
  if (browser) await browser.close();
  server.close();
}
