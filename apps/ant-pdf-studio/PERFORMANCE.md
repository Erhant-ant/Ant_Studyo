# Performance Engineering & Benchmark Report — Ant PDF Studio

> **Honesty Rule (Section 29):** Every measurement below was collected on real hardware via `npm run bench` (`scripts/benchmark-pdfs.mjs`). No estimated or extrapolated figures are reported.

---

## 1. Performance Architecture

- **Off-Main-Thread PDF Parsing:** `pdfjs-dist` runs inside a locally bundled Web Worker (`dist/assets/pdf.worker.min-*.mjs`) so decoding never blocks UI interactions.
- **Viewport-Driven Page Virtualization:** `IntersectionObserver` renders only pages inside the visible viewport + ±900px buffer and evicts distant canvases (`canvas.width = 0; canvas.height = 0`) to keep RAM bounded on 500–1,000+ page documents.
- **Capped Render DPR:** Canvas backing pixel density caps at `2x` so 4K/HiDPI screens remain crisp without excessive GPU bitmap allocation.
- **Subset Unicode Font Embedding:** Exported PDFs subset bundled SIL OFL-1.1 Noto Sans TTF fonts (`{ subset: true }`) for fast encoding and compact file size while preserving 100% of Turkish Unicode characters (`ğüşiöçĞÜŞİÖÇ`).
- **Debounced Persistence:** Editor edits batch into asynchronous IndexedDB transactions (800ms debounce).
- **Lazy Thumbnail Rendering:** Left sidebar page thumbnails render lazily on scroll at `0.22x` scale.

---

## 2. Measured Hardware Benchmark Results (`npm run bench`)

### Test Environment
- **Date:** 2026-12-07
- **OS:** Windows_NT 10.0.26200 (x64)
- **CPU:** 12th Gen Intel(R) Core(TM) i5-12450H (12 logical cores)
- **Total RAM:** 15.7 GB
- **Runtime:** Node.js `v26.12.1` (`pdfjs-dist` `6.5.438`, `pdf-lib` `1.17.1`)
- **Dataset:** Synthetic text-rich A4 PDFs with 18 paragraphs per page + embedded search needle on midpoint page (`scripts/benchmark-pdfs.mjs`).

### Measured Results

| Scenario | Pages | Generated File Size | PDF.js Parse / Load | Full-Document Text Search (All Pages) | `pdf-lib` 5-Page Split & Save | Peak Heap Delta | Verified Hits |
|---|---|---|---|---|---|---|---|
| Small PDF | 10 | `7.8 KB` | `57.7 ms` *(cold init)* | `37.0 ms` | `9.6 ms` | `9.5 MB` | `1 / 1` |
| Medium PDF | 100 | `72.1 KB` | `6.5 ms` | `140.9 ms` | `21.0 ms` | `12.1 MB` | `1 / 1` |
| Large PDF | 500 | `357.9 KB` | `22.0 ms` | `517.6 ms` | `108.7 ms` | `35.9 MB` | `1 / 1` |
| Very Large PDF | 1,000 | `716.3 KB` | `35.5 ms` | `1,005.1 ms` | `222.5 ms` | `41.0 MB` | `1 / 1` |

### Observations & Known Limits
- **1,000-page PDF load** executes in **35.5 ms** with **41.0 MB** heap delta, and scanning text across all 1,000 pages completes in **1.005 s**.
- **Pending Future Benchmarks (Phases 5 & 8):** Multi-hundred-MB scanned raster image books, concurrent OCR + live editing, and multi-thousand-file folder search indexing will be benchmarked once Phases 5–6 are implemented.
