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
| **Multi-Browser Release Archives (`edge` / `chrome` / `firefox` MV3)** | **`12.36 MB`** *(incl. offline TR+EN OCR WASM, Noto fonts & `1,355.06 KiB` / `579.70 KiB` gzip Rust/WASM hybrid engine across all 6 candidates)* | Store-compliant | **PASS** |

---

## 3. Hybrid Rust/WASM Content-Stream Benchmarks (`v1.1.0` Hybrid Migration)

Measured across 3 independent layers (full breakdown in [`docs/audits/ENGINE_BENCHMARK_REPORT.md`](docs/audits/ENGINE_BENCHMARK_REPORT.md)):
- **Native Rust Criterion (`cargo bench`):** `8.29 µs` (`424.8 MiB/s`) tokenize on 40-line stream; `114.73 µs` (`306.9 MiB/s`) excise on 400-line stream; `2.72 ms` (`130.5 MiB/s`) excise on 4,000-line mixed stream.
- **Real Microsoft Edge (`158.0.4370.45`) Browser WASM Worker (`scripts/benchmark-hybrid-browser.mjs`):**
  - Cold WASM init: `8.1 ms` direct / `17.3 ms` Web Worker (lazy-loaded on demand — `0 ms` initial PDF open penalty).
  - Operator excision latency (median, Rust WASM Worker vs TS Main Thread):
    - `36.1 KB` (`400` `TJ` lines): `2.80 ms` → **`0.40 ms`** (**`-85.7%`**, `7.0×` faster; `0` main-thread long tasks)
    - `364.0 KB` (`4,000` `TJ` lines): `12.75 ms` → **`3.85 ms`** (**`-69.8%`**, `3.3×` faster; `0.4 ms` Transferable overhead)
    - `3.2 MB` (`35,000` `TJ` lines): `153.00 ms` → **`22.95 ms`** (**`-85.0%`**, `6.7×` faster; `1.1 ms` Transferable overhead)
    - `10.7 MB` (`55,000` `TJ` lines): `371.20 ms` → **`54.80 ms`** (**`-85.2%`**, `6.8×` faster; `2.6 ms` Transferable overhead)
  - 20-cycle open/close session handle leak audit: `openHandles = 0`, `storedStreamBytes = 0`.

---

## 4. Hybrid Rust/WASM PDF Binary Operations Benchmarks (Candidate #02)

Measured across Native Rust Criterion + Real Microsoft Edge (`158.0.4370.45`) Browser WASM Web Worker vs `pdf-lib` (full details in [`docs/audits/ENGINE_BENCHMARK_REPORT.md`](docs/audits/ENGINE_BENCHMARK_REPORT.md) and [`docs/audits/CANDIDATE_02_MIGRATION_REPORT.md`](docs/audits/CANDIDATE_02_MIGRATION_REPORT.md)):
- **Native Rust Criterion (`cargo bench -p ant-pdf-operations`):** `extract_5_pages/1000p` = **`6.97 ms`**, `merge_pdfs/2x100p` = **`2.82 ms`**, `merge_pdfs/2x500p` = **`24.11 ms`**, `rebuild_page_plan/500p` = **`9.17 ms`**, `optimize_pdf/50p+256KB font` = **`3.87 ms`**.
- **Real Microsoft Edge (`158.0.4370.45`) Browser WASM Worker vs `pdf-lib`:**
  - `extract_5p_from_100p / 500p / 1,000p`: `12.8 / 56.7 / 125.1 ms` → **`1.25 / 2.95 / 5.90 ms`** (**`-90.2%` / `-94.8%` / `-95.3%`**, up to **`21.2×` faster**; `-24.9%` smaller output)
  - `merge_2x100p / 2x500p`: `115.25 / 622.70 ms` → **`4.75 / 19.40 ms`** (**`-95.9%` / `-96.9%`**, up to **`32.1×` faster**; `-12.4%` smaller output)
  - `rebuild_500p_rev_rot_blank`: `401.25 ms` → **`6.45 ms`** (**`-98.4%`**, **`62.2×` faster**; `-29.5%` smaller output; `0` Long Tasks)
  - `merge_2x_bilingual_fonts` (2 × 3p Noto Sans embedded): `1,299.9 KB` (`7.55 ms`) → **`655.4 KB`** (`10.50 ms`, **`-49.6%` smaller output** via SHA-256 font deduplication)
  - `optimize_bloated_bilingual` (6p): `1,253.5 KB` (`7.60 ms`) → **`635.0 KB`** (`9.00 ms`, **`-49.3%` smaller output** via SHA-256 dedup + Object Streams)
  - Cold combined WASM init: `11.6 ms` direct / `22.1 ms` Web Worker (lazy-loaded — `0 ms` startup impact).

---

## 5. Hybrid Rust/WASM Full-Text & Turkish Search Index Benchmarks (Candidate #03)

Measured across Native Rust Criterion + Real Microsoft Edge (`158.0.4370.45`) Browser WASM Web Worker vs **Optimized TypeScript** (1:1 BMP fast path in `turkishLocale.ts`) — full details in [`docs/audits/CANDIDATE_03_MIGRATION_REPORT.md`](docs/audits/CANDIDATE_03_MIGRATION_REPORT.md):
- **Native Rust Criterion (`cargo bench -p ant-search`):** `500d × 5p (2.5 MB)` Turkish hit = **`37.6 µs`**, miss = **`912 ns`**; `2,000d × 5p (10 MB)` Turkish hit = **`153.3 µs`**, miss = **`888 ns`**, 10,000-page common word = **`12.97 ms`**.
- **Real Microsoft Edge (`158.0.4370.45`) Browser WASM Worker vs Optimized TS:**
  - `500d × 5p (2.5 MB)` (1-time sync `133.9 ms`): Turkish hit `12.20 ms` → **`0.60 ms`** (**`-95.1%` / `20.3×`**, `0` Long Tasks); zero-hit miss `10.90 ms` → **`0.35 ms`** (**`-96.8%` / `31.1×`**); all-docs common word `19.50 ms` → **`5.30 ms`** (**`-72.8%` / `3.7×`**).
  - `2,000d × 5p (10 MB)` (1-time sync `541.7 ms`): Turkish hit `48.10 ms` → **`1.05 ms`** (**`-97.8%` / `45.8×`**, `0` Long Tasks); zero-hit miss `45.95 ms` → **`1.15 ms`** (**`-97.5%` / `40.0×`**); all-10k-pages common word `89.70 ms` → **`20.35 ms`** (**`-77.3%` / `4.4×`**).
  - Cold combined WASM init (Candidates #01 + #02 + #03): `15.4 ms` direct / `25.6 ms` Web Worker (lazy-loaded — `0 ms` startup impact; `+34.7 KB` gzip WASM delta, `0` new external crates).

---

## 6. Hybrid Rust/WASM Binary Archive Security Guard & Extractor Benchmarks (Candidate #04)

Measured across Native Rust Criterion + Real Microsoft Edge (`158.0.4370.45`) Browser WASM Web Worker vs `JSZip` (full details in [`docs/audits/CANDIDATE_04_MIGRATION_REPORT.md`](docs/audits/CANDIDATE_04_MIGRATION_REPORT.md)):
- **Native Rust Criterion (`cargo bench -p ant-archive`):** Full verified streaming audit (`300` entries / `9.6 MB`) = **`7.27 ms`** (`1.26 GiB/s`); single-pass audit + extract = **`14.42 ms`** (`650.3 MiB/s`).
- **Real Microsoft Edge (`158.0.4370.45`) Browser WASM Worker vs `JSZip`:**
  - `20_entries_80KB` (`5.9 KB` → `84.9 KB`): `JSZip` `2.20 ms` → **`0.40 ms`** (**`-81.8%` / `5.5×`**)
  - `100_entries_1.6MB` (`33.6 KB` → `1.67 MB`): `JSZip` `14.55 ms` → **`3.90 ms`** (**`-73.2%` / `3.7×`**)
  - `300_entries_9.6MB` (`118.3 KB` → `9.98 MB`): `JSZip` `49.15 ms` → **`15.30 ms`** (**`-68.9%` / `3.2×`**)
  - Cold combined WASM init (Candidates #01–#04): `17.0 ms` direct / `21.7 ms` Web Worker (`+33.4 KB` gzip WASM delta, `0` new external crates).

---

## 7. Hybrid Rust/WASM Structural PDF Security Inspector & Deep Sanitizer Benchmarks (Candidate #05)

Measured across Native Rust Criterion + Real Microsoft Edge (`158.0.4370.45`) Browser WASM Web Worker vs single-parse `pdf-lib` + Latin-1 regex (full details in [`docs/audits/CANDIDATE_05_MIGRATION_REPORT.md`](docs/audits/CANDIDATE_05_MIGRATION_REPORT.md)):
- **Native Rust Criterion (`cargo bench -p ant-pdf-operations --bench pdf_ops_bench -- security_inspector`):** `inspect` `100p` / `500p` / `1,000p` = **`524.5 µs` / `5.13 ms` / `11.31 ms`** (`40.6–86.4 MiB/s`); `sanitize` `100p` / `500p` / `1,000p` = **`1.61 ms` / `8.50 ms` / `18.58 ms`** (`24.7–28.2 MiB/s`).
- **Real Microsoft Edge (`158.0.4370.45`) Browser WASM Worker vs `pdf-lib` + Regex (`0` Main-Thread Long Tasks across all 6 scenarios):**
  - `inspect_100p / 500p / 1000p`: `11.50 / 64.85 / 122.05 ms` → **`2.15 / 5.10 / 6.60 ms`** (**`-81.3%` / `-92.1%` / `-94.6%`**, `5.3×–18.5×` faster) while additionally decompressing `/ObjStm` and decoding `#XX` hex-escaped PDF Names.
  - `sanitize_100p / 500p / 1000p`: `41.45 / 215.35 / 424.90 ms` → **`2.90 / 5.00 / 12.70 ms`** (**`-93.0%` / `-97.7%` / `-97.0%`**, `14.3×–43.1×` faster) while deeply stripping Catalog, Page, Annotation, and AcroForm threats + pruning orphaned objects.
  - Cold combined WASM init (Candidates #01–#05): `16.9 ms` direct / `22.7 ms` Web Worker (`+4.47 KiB` gzip WASM delta, `0` new external crates).

---

## 8. Hybrid Rust/WASM UYAP `.udf` Codec & DOCX Structural Pre-Flight Benchmarks (Candidate #06)

Measured across Native Rust Criterion + Real Microsoft Edge (`158.0.4370.45`) Browser WASM Web Worker vs `JSZip` + `DOMParser` (full details in [`docs/audits/CANDIDATE_06_MIGRATION_REPORT.md`](docs/audits/CANDIDATE_06_MIGRATION_REPORT.md)):
- **Native Rust Criterion (`cargo bench -p ant-formats --bench formats_bench`):** `udf_import` (`40p+10r` / `400p+80r` / `2000p+300r`) = **`253.3 µs` / `2.19 ms` / `11.76 ms`**; `udf_export` = **`389.5 µs` / `3.50 ms` / `17.09 ms`** (`51.3–54.7 MiB/s`); `docx_inspect` (`100p` / `1,000p` / `5,000p`) = **`14.9 µs` / `84.1 µs` / `546.8 µs`**.
- **Real Microsoft Edge (`158.0.4370.45`) Browser WASM Worker vs `JSZip` + `DOMParser` (`0` Main-Thread Long Tasks across all 9 scenarios):**
  - `udf_import` (`40p+10r` / `400p+80r` / `2000p+300r`): `2.15 / 18.15 / 75.15 ms` (`6` LT) → **`1.30 / 4.80 / 16.75 ms`** (**`-39.5%` / `-73.6%` / `-77.7%`**, up to **`4.5×` faster**, **`0` LT**).
  - `udf_export` (`2000p+300r`): `32.90 ms` → Direct **`17.10 ms`** (`-48.0%`), Worker **`22.40 ms`** (**`-31.9%`**, `0` LT).
  - `docx_inspect` (`1,000p` / `5,000p`): `1.30 / 4.90 ms` → **`0.70 / 2.25 ms`** (**`-46.2%` / `-54.1%`**, `0` LT).
  - Cold combined WASM init (All 6 Candidates #01–#06): `19.3 ms` Direct / `29.0 ms` Web Worker (`+35.20 KiB` gzip WASM delta, `0` new external crates; main JS entry chunk shrank `343.2 kB` → `336.1 kB`).
