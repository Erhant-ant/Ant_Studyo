import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const ocrOut = join(root, 'public', 'ocr');
const langOut = join(ocrOut, 'lang');

if (!existsSync(join(root, 'node_modules'))) {
  console.error('\n[Ant PDF Studio] Dependencies are not installed yet.');
  console.error('Please run "npm install" once in this folder before running dev/build.\n');
  process.exit(1);
}

mkdirSync(langOut, { recursive: true });

const copies = [
  [join(root, 'node_modules', 'tesseract.js', 'dist', 'worker.min.js'), join(ocrOut, 'worker.min.js')],
  [join(root, 'node_modules', 'tesseract.js-core', 'tesseract-core-lstm.wasm.js'), join(ocrOut, 'tesseract-core-lstm.wasm.js')],
  [join(root, 'node_modules', 'tesseract.js-core', 'tesseract-core-lstm.wasm'), join(ocrOut, 'tesseract-core-lstm.wasm')],
  [join(root, 'node_modules', 'tesseract.js-core', 'tesseract-core-simd-lstm.wasm.js'), join(ocrOut, 'tesseract-core-simd-lstm.wasm.js')],
  [join(root, 'node_modules', 'tesseract.js-core', 'tesseract-core-simd-lstm.wasm'), join(ocrOut, 'tesseract-core-simd-lstm.wasm')],
  [join(root, 'node_modules', '@tesseract.js-data', 'tur', '4.0.0_best_int', 'tur.traineddata.gz'), join(langOut, 'tur.traineddata.gz')],
  [join(root, 'node_modules', '@tesseract.js-data', 'eng', '4.0.0_best_int', 'eng.traineddata.gz'), join(langOut, 'eng.traineddata.gz')],
];

for (const [src, dst] of copies) {
  if (!existsSync(src)) {
    throw new Error(`Missing required offline OCR runtime asset: ${src}`);
  }
  copyFileSync(src, dst);
}

console.log(`Copied ${copies.length} offline OCR assets (worker, WASM core, tur+eng models) to public/ocr/`);
