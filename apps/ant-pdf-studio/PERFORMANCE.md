# Performance Engineering & Benchmark Report — Ant PDF Studio

> **Honesty Rule (Section 29):** Every measurement below was collected on real hardware via `npm run bench` (`scripts/benchmark-pdfs.mjs`) and `npm run build`. No estimated or extrapolated figures are reported.

---

## 1. Performance Architecture (`v1.0.0`)

- **Lazy Modal Code-Splitting & Vendor Chunking (`vite.config.ts`):** Main application entry chunk reduced **91%** (`3,271 kB` → **`298.7 kB`** minified / **`89.2 kB`** gzip). Heavy on-demand workspaces (`OcrStudioDialog`, `FormsSignDialog`, `RedactionDialog`, `BatchManagerDialog`, `AiAssistantDialog`, `LiteratureMatrixModal`, `VisualResearchBoardModal`, `DocumentCompareModal`, `tesseract.js`) load lazily from local `dist/assets/` only when opened.
- **Off-Main-Thread PDF Parsing & OCR:** `pdfjs-dist` and `tesseract.js` run inside locally bundled Web Workers so decoding and OCR never block UI interactions.
- **Viewport-Driven Page Virtualization:** `IntersectionObserver` renders only pages inside the visible viewport + ±900px buffer and evicts distant canvases (`canvas.width = 0; canvas.height = 0`) to keep RAM bounded on 500–1,000+ page documents.
- **Fast Pre-Filtered Turkish Locale Search (`turkishLocale.ts`):** O(1)-allocation whole-string pre-filtering skips non-matching pages/documents in microseconds before running exact character-offset mapping, achieving **`2.25 ms`** across 500 indexed documents (88× faster than the 200 ms roadmap SLA).
- **Capped Render DPR & Safe Horizontal Zoom:** Canvas backing pixel density caps at `2x`; scroll container uses CSS `align-items: safe center` so zoomed-in pages never clip on the left edge.
- **Full Unsubsetted Unicode Noto Sans Embedding:** Exported PDFs embed unsubsetted open-source Noto Sans TTF (`MIT AND OFL-1.1`) ensuring 100% visual & searchable fidelity for Turkish (`ğüşiöçĞÜŞİÖÇ`) across PDF.js, Edge, and Acrobat.
- **Debounced Persistence:** Editor edits batch into asynchronous IndexedDB transactions (800ms debounce).

---

## 2. Measured Hardware Benchmark Results (`npm run bench`)

### Test Environment
- **Date:** 2026-12-07
- **OS:** Windows_NT 10.0.26200 (x64)
- **CPU:** 12th Gen Intel(R) Core(TM) i5-12450H (12 logical cores)
- **Total RAM:** 15.7 GB
- **Runtime:** Node.js `v26.12.1` (`pdfjs-dist` `6.5.438`, `pdf-lib` `1.17.1`, `vite` `8.4.1`)
- **Dataset:** Synthetic text-rich A4 PDFs with 18 paragraphs per page + embedded search needle on midpoint page (`scripts/benchmark-pdfs.mjs`), plus 500-document bilingual TR+EN local search corpus.

### Measured PDF Results

| Scenario | Pages | Generated File Size | PDF.js Parse / Load | Full-Document Text Search (All Pages) | `pdf-lib` 5-Page Split & Save | Peak Heap Delta | Verified Hits |
|---|---|---|---|---|---|---|---|
| Small PDF | 10 | `7.8 KB` | `71.7 ms` *(cold init)* | `145.2 ms` | `20.2 ms` | `8.6 MB` | `1 / 1` |
| Medium PDF | 100 | `72.1 KB` | `9.0 ms` | `211.6 ms` | `29.1 ms` | `12.8 MB` | `1 / 1` |
| Large PDF | 500 | `357.9 KB` | `24.5 ms` | `798.8 ms` | `195.5 ms` | `34.2 MB` | `1 / 1` |
| Very Large PDF | 1,000 | `716.3 KB` | `62.7 ms` | `1,287.1 ms` | `242.4 ms` | `59.2 MB` | `1 / 1` |

### Measured 500-Document Local Index Search & Bundle Metrics

| Metric | Measured Result | Target SLA | Status |
|---|---|---|---|
| **500-Document Turkish-Aware Local Index Search (`istanbul` → `İstanbul`)** | **`2.25 ms`** (`20 / 20` hits) | `< 200 ms` | **PASS (88× faster)** |
| **App Startup Entry Chunk (`dist/assets/index-*.js`)** | **`298.7 kB`** (`89.2 kB` gzip) | `< 500 kB` | **PASS (-91% vs v0.7.0)** |
| **Full Production Build (`npm run build`)** | **`1.05 s – 1.43 s`** | `< 10 s` | **PASS** |
| **Multi-Browser Release Archives (`edge` / `chrome` / `firefox` MV3)** | **`11.74 MB`** *(incl. offline TR+EN OCR WASM & Noto fonts)* | Store-compliant | **PASS** |
