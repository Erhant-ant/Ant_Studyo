# Hybrid Architecture Baseline Audit — Ant PDF Studio

> **Audit Date:** 2026-12-08  
> **Audit Scope:** Phase 0 — Empirical baseline prior to any Rust/WASM hybrid architecture changes.  
> **Engineering Standard:** Zero fabricated claims; every metric below was directly measured on this machine before modifying any source code.

---

## 1. Repository & Environment Baseline

| Dimension | Measured Value |
|---|---|
| **Active Development Repo** | `ant_pdf_studio` — branch `main`, HEAD `83587aac4d8cd88c245c7c6e99455611cb5a28a4` |
| **Monorepo Target** | `Ant_Studyo` (`apps/ant-pdf-studio/`) — branch `main`, HEAD `d94473b018b3dd70225bf5ae316988cefc9943e4` |
| **Uncommitted User Changes Detected** | `docs/screenshots/store-studio-dark-en.png` (preserved untouched) |
| **Application Version** | `v1.1.0` |
| **OS & Hardware** | `Windows_NT 10.0.26200 (x64)`, 12th Gen Intel Core i5-12450H (12 logical threads), `15.7 GB` RAM |
| **Node.js / npm** | Node `v26.12.1`, npm `11.20.0` |
| **Target Browser Tested** | Microsoft Edge `158.0.4370.45` (Chromium MV3, Evergreen) |
| **Pre-Existing Rust Toolchain** | `rustc 1.99.1 (58cf8f9c3 2026-10-13)` & `cargo 1.99.1` via Scoop (`x86_64-pc-windows-msvc` target installed) |
| **Missing Rust/WASM Subtools at Baseline** | `rustup` (not installed — Scoop standalone Rust), `wasm32-unknown-unknown` stdlib (`rust-std-1.99.1`), `wasm-bindgen-cli`, `wasm-pack`, `wasm-opt` (`binaryen`), `rustfmt`, `clippy`, `cargo-audit`, `cargo-deny`, `qpdf`, `pdftotext` |

---

## 2. Baseline Verification Results (Pre-Migration)

- **Vitest (`npm test`):** `10 / 10` test files, **`68 / 68` tests passed** in `7.87 s`.
- **Dependency Security Audit (`npm audit --omit=dev`):** **`0` vulnerabilities** across all production dependencies.
- **Baseline Production Build (`dist/`):** `37` files, **`23.47 MB`** total uncompressed (`11.76 MB` zipped MV3 extension archive).
  - Main startup JS (`assets/index-Lyb-cRpk.js`): `335.54 KB` (`~102.7 KB` gzip)
  - PDF.js worker (`assets/pdf.worker.min-*.mjs`): `1,242.10 KB`
  - `pdf-lib` + `fontkit` vendor (`assets/vendor-pdflib-*.js`): `1,104.27 KB`
  - Bundled Noto Sans Regular + Bold TTF: `1,230.46 KB`
  - Bundled offline Tesseract WASM + `tur`/`eng` models (`ocr/`): `18.17 MB` uncompressed

### Baseline Hardware Benchmark (`npm run bench`, 2026-12-08)

| Pages | File Size | PDF.js Load | Full-Text Search (All Pages) | `pdf-lib` 5-Page Split & Save | Peak Heap Delta | Verified Hits |
|---:|---:|---:|---:|---:|---:|---:|
| 10 | `7.8 KB` | `54.3 ms` *(cold)* | `38.6 ms` | `10.0 ms` | `9.9 MB` | `1 / 1` |
| 100 | `72.1 KB` | `16.0 ms` | `125.1 ms` | `19.4 ms` | `8.6 MB` | `1 / 1` |
| 500 | `357.9 KB` | `34.4 ms` | `520.9 ms` | `131.8 ms` | `37.4 MB` | `1 / 1` |
| 1,000 | `716.3 KB` | `735.0 ms` | `2,925.7 ms` | `269.3 ms` | `0.0 MB` *(GC'd)* | `1 / 1` |

- **500-Document Turkish Local Index Search (`istanbul` → `İstanbul`):** `4.3 ms` (`20 / 20` hits).

---

## 3. Codebase Inventory & Architectural Diagnosis

Total application source footprint under `src/`: **56 TypeScript/TSX/CSS files (~640 KB)**.

### Key Module Deep-Dive (Section 5 Focus Files)

1. **`src/core/pdf/pdfContentEditor.ts` (26.5 KB — Primary Migration Candidate #1):**
   - **What it does today:** Extracts editable blocks via PDF.js (`extractEditablePdfBlocks`), decompresses page `/Contents` streams via `pdf-lib`, runs a JavaScript offset-preserving content-stream tokenizer (`tokenizePdfContentStream`) and graphics/text-state tracker (`exciseTextOperatorsFromStream`), excises matched `Tj`/`TJ`/`'`/`"` operators, re-compresses streams via `flateStream`, and draws replacement Unicode text/tables/images via `pdf-lib` (`applyPdfContentEdits`).
   - **Measured Architectural & Accuracy Gaps Identified:**
     - **Runs synchronously on the Main Thread:** Stream decompression, tokenization, operator tracking, `pdf-lib` serialization, and Noto Sans font embedding (`~1.2 MB` TTF) all execute on the UI main thread inside `handleApplyPdfContentEdits`, blocking user interaction on multi-megabyte or complex vector PDFs.
     - **Single-Origin Coordinate Matching Risk:** `exciseTextOperatorsFromStream` tracks only the operator start origin `(px, py) = applyMat(ctm, tm[4], tm[5])` and does **not** track `Tf` (font size), `Tc` (char spacing), `Tw` (word spacing), `Tz` (horizontal scaling), `Ts` (text rise), `Tr` (render mode), or estimated glyph-span advances inside a single `Tj`/`TJ` operator. Consequently:
       - If two distinct words or adjacent table columns sit inside one `TJ` array or chained `Tj` operators without an intermediate `Td`/`Tm`, matching only the start origin can either miss a trailing substring or over-excise an adjacent phrase.
       - Rotated text (`Tm` with `b != 0` or `c != 0`) and scaled CTM matrices need bounding-span projection rather than axis-aligned point checks.
     - **Latin-1 String Materialization Overhead:** `bytesToLatin1` + `out.slice(...)` allocates intermediate JS strings for every content stream and every edit splice (`O(N * E)` string copying on streams with hundreds of edits).
     - **Full-Document Re-Serialization Per Apply:** Every edit reloads the entire `Uint8Array` via `PDFDocument.load(sourceBytes)` and re-embeds both full Noto Sans TTF fonts (`~1.2 MB`) even when editing a single word on 1 page.
     - **No Bounded Malformed-Stream Limits in Tokenizer:** Deeply nested arrays/dicts/parens or pathological streams (>100k operators) lack explicit token count, nesting depth, and byte-size budgets.
     - **Missing Text-State Awareness:** `Tc`, `Tw`, `Tz`, `Tf`, `Ts`, `Tr` are skipped rather than tracked, preventing exact glyph-span width estimation and font-size/text-matrix preservation diagnostics.

2. **`src/core/pdf/pdfViewerEngine.ts` (11.3 KB):**
   - **Strengths:** Properly offloads PDF.js decoding to bundled `pdf.worker.min.mjs`, disables XFA/scripting (`enableXfa: false`), avoids double-DPR canvas scaling, registers synchronous `cancelAll` before awaiting `renderTask.promise`.
   - **Gaps Identified:**
     - `loadPdfFromBytes` eagerly awaits `extractPageReadableText(proxy, 1)` + full recursive `resolveOutlineNodes(proxy, rawOutline)` BEFORE resolving the `LoadedPdfDocument` handle, delaying **Time-to-First-Page** on PDFs with large outlines (e.g., 500-entry book TOCs).
     - `searchPdfDocument` extracts every page sequentially from PDF.js without caching extracted page text across repeated searches on the same document.

3. **`src/core/pdf/pdfTools.ts` (19.1 KB):**
   - Runs `pdf-lib` merge/split/reorder/watermark/header-footer/metadata-audit on the main thread. Clean and tested (`7/7` tests), but a strong future **Migration Candidate #2** for binary operations on >50 MB PDFs once Candidate #1 is proven.

4. **`src/core/pdf/pdfRedaction.ts` (7.3 KB):**
   - Performs physical pixel rasterization + stream/metadata destruction + post-redaction PDF.js & binary leak verification. Security invariants **must never be weakened**; incremental saving must never be used on redacted PDFs because prior revisions would retain sensitive streams.

5. **`src/core/pdf/fontLoader.ts` (2.0 KB):**
   - Caches raw `Uint8Array` bytes for unsubsetted Noto Sans Regular (`614 KB`) and Bold (`616 KB`) locally. Avoids external CDN fetches, though `applyPdfContentEdits` re-embeds both fonts into every fresh `PDFDocument` even if only regular or bold is used.

6. **`src/core/storage/workspaceStore.ts` (24.0 KB):**
   - IndexedDB v2 (`idb`) schema with 12 object stores, atomic pre-write archive validation, prototype-pollution reviver, 800 ms debounced auto-save. Must remain in TypeScript (`Category A`) with **zero schema regressions**.

7. **`src/ui/StudioApp.tsx` (97.6 KB), `src/ui/viewer/PdfViewerPane.tsx` (68.9 KB), `src/ui/viewer/PdfEditOverlay.tsx` (13.1 KB):**
   - **Monolithic State Coupling:** `StudioApp.tsx` holds top-level state for all open tabs (`tabs: OpenDocumentTab[]`), annotations, bookmarks, sources, modals, and editor sync. Updating `currentPage` on scroll triggers a `saveWorkspace` write + full `StudioApp` re-render on every page change.
   - **Multi-Tab Memory Footprint:** `OpenDocumentTab` keeps full `bytes: Uint8Array` in React state alongside `pdf.proxy` across all open tabs; inactive tabs do not release decoded PDF.js page resources (`proxy.cleanup()`) until closed.
   - **Edit Session UX:** `PdfViewerPane` currently lacks an in-session Edit Undo/Redo stack (`Ctrl+Z`/`Ctrl+Y` for PDF block edits before Apply) and page-scoped dirty tracking telemetry; `PdfEditOverlay` re-renders all page overlays whenever any single block keystroke updates `editTextBlocks`.

---

## 4. Security & Privacy Baseline

- Strict MV3 CSP: `script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`.
- `'wasm-unsafe-eval'` is **already authorized** in `public/manifest.json` (used by local Tesseract WASM), meaning local Rust/WASM modules require **zero CSP relaxation** and **zero new browser permissions**.
- Note on **SharedArrayBuffer / WASM Threads**: Chromium MV3 extension pages can only enable `SharedArrayBuffer` with `cross_origin_embedder_policy: require-corp` + `cross_origin_opener_policy: same-origin`, which would break Blob/embed interoperability and complicate multi-browser Firefox/Edge packaging. Therefore, Phase 5/6 will run **single-threaded Rust/WASM inside dedicated Web Workers** with Transferable `ArrayBuffer` messages — achieving full main-thread responsiveness with zero security policy loosening.

---

## 5. Ranked Rust Migration Opportunities

| Priority | Target Module | Technical Bottleneck | Expected Benefit |
|---:|---|---|---|
| **1 (Active Scope)** | `pdfContentEditor.ts` (PDF Content-Stream Tokenizer, Graphics/Text State Analyzer, Glyph-Span Targeted Operator Rewriter & Malformed-Stream Guard) | Main-thread blocking, `O(N*E)` Latin-1 string slicing, missing `Tf`/`Tc`/`Tw`/`Tz`/`Ts`/`Tr` state & glyph-span tracking, unbounded stream parsing | Deterministic byte-slice parsing in Rust/WASM inside Web Worker, exact state & span-aware operator targeting, strict DoS bounds, measurable latency & main-thread blocking reduction |
| 2 (Deferred Queue) | `pdfTools.ts` / `pdfAdvancedPages.ts` | Main-thread `pdf-lib` binary object manipulation on 100+ MB PDFs | Evaluate after Candidate #1 passes Acceptance Policy |
| 3 (Deferred Queue) | `turkishLocale.ts` / `localFolderIndexer.ts` | Already `4.3 ms` for 500 docs in TS; only justify Rust if 10,000+ doc index benchmarks show gain | Benchmark-gated only |
| 4 (Deferred Queue) | `zipGuard.ts` / `udfCodec.ts` / `extendedCodecs.ts` | JSZip decompression & XML parsing overhead on large archives | Deferred behind Candidate #1 |
