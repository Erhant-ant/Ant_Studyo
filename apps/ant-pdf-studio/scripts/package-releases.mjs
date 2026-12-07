import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import JSZip from 'jszip';

const ROOT = process.cwd();
const DIST_DIR = resolve(ROOT, 'dist');
const OUT_DIR = resolve(ROOT, 'releases');

if (!existsSync(join(DIST_DIR, 'manifest.json'))) {
  throw new Error('dist/manifest.json missing. Run "npm run build" before packaging releases.');
}

const baseManifest = JSON.parse(readFileSync(join(DIST_DIR, 'manifest.json'), 'utf-8'));
const version = baseManifest.version || '1.0.0';

function walkFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

const FORBIDDEN_PATTERNS = [/\.env$/i, /\.map$/i, /\.git/i, /node_modules/i, /CHROMEWEBSTORE\.md$/i];

async function buildBrowserPackage(targetName, transformManifest) {
  const zip = new JSZip();
  const files = walkFiles(DIST_DIR);

  for (const full of files) {
    const rel = relative(DIST_DIR, full).replace(/\\/g, '/');
    if (FORBIDDEN_PATTERNS.some((re) => re.test(rel))) {
      throw new Error(`Forbidden file detected inside dist/: ${rel}`);
    }
    if (rel === 'manifest.json') {
      const adapted = transformManifest(structuredClone(baseManifest));
      zip.file('manifest.json', JSON.stringify(adapted, null, 2) + '\n');
    } else {
      zip.file(rel, readFileSync(full));
    }
  }

  const outName = `ant-pdf-studio-${targetName}-v${version}.zip`;
  const outPath = join(OUT_DIR, outName);
  const bytes = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });
  writeFileSync(outPath, bytes);

  const sha256 = createHash('sha256').update(bytes).digest('hex');
  return { outName, sizeMb: (bytes.byteLength / (1024 * 1024)).toFixed(2), sha256 };
}

mkdirSync(OUT_DIR, { recursive: true });

const edgePkg = await buildBrowserPackage('edge-mv3', (m) => m);

const chromePkg = await buildBrowserPackage('chrome-mv3', (m) => ({
  ...m,
  minimum_chrome_version: '120',
}));

const firefoxPkg = await buildBrowserPackage('firefox-mv3', (m) => ({
  ...m,
  background: {
    scripts: ['background.js'],
    type: 'module',
  },
  browser_specific_settings: {
    gecko: {
      id: 'ant-pdf-studio@antstudio.local',
      strict_min_version: '128.0',
    },
  },
}));

const manifestSummary = [edgePkg, chromePkg, firefoxPkg]
  .map((p) => `${p.sha256}  ${p.outName}`)
  .join('\n') + '\n';
writeFileSync(join(OUT_DIR, 'SHA256SUMS.txt'), manifestSummary, 'utf-8');

console.log('=== Ant PDF Studio Multi-Browser MV3 Release Packager ===');
for (const p of [edgePkg, chromePkg, firefoxPkg]) {
  console.log(`[PASS] ${p.outName} (${p.sizeMb} MB) | SHA-256: ${p.sha256.slice(0, 16)}...`);
}
console.log(`Checksums written to releases/SHA256SUMS.txt`);
