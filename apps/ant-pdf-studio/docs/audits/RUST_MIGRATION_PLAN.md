# Rust + TypeScript Hybrid Migration Plan — Ant PDF Studio

> **Scope Rule (Section 15 & 30):** Migrate **Candidate #01 (`pdfContentEditor.ts`) FIRST**. Do NOT migrate Candidates #02–#06 until Candidate #01 passes parity, PDF correctness, memory-leak, and 3-layer browser WASM benchmark acceptance criteria.

---

## Migration Sequence & Acceptance Gates

| Stage | Milestone | Deliverables | Gate Criteria |
|---|---|---|---|
| **Stage 0** | Baseline & Parity Inventory | `HYBRID_ARCHITECTURE_BASELINE.md`, `FEATURE_PARITY_MATRIX.md`, `ADR-HYBRID-RUST-WASM.md` | Baseline tests (`68/68`), benchmarks, and `dist/` sizes recorded cleanly |
| **Stage 1** | Local Rust/WASM Toolchain Readiness | Match `rust-std-1.99.1-wasm32-unknown-unknown` to installed `rustc 1.99.1` (zero compiler upgrade), verify `wasm-bindgen-cli`, `wasm-opt` (`binaryen`), `rustfmt`, `clippy` | Native `cargo test` + `cargo build --target wasm32-unknown-unknown --release` succeed locally |
| **Stage 2** | Minimal Rust Workspace & Core Engine | `rust/Cargo.toml`, `crates/ant-core` (`#![forbid(unsafe_code)]`), `crates/ant-pdf-content` (tokenizer, full graphics/text state tracker, glyph-span bounding analyzer, safe byte-slice rewriter, DoS bounds), `crates/ant-wasm` (handle registry + binary bridge) | `cargo test --workspace` + proptest fuzz suite + zero clippy warnings |
| **Stage 3** | TypeScript Engine Abstraction & Worker Bridge | `src/engines/contracts/pdfContentEngine.ts`, `src/engines/typescript/`, `src/engines/wasm/`, `src/engines/engineRegistry.ts`, `src/workers/rust.worker.ts`, `protocol.ts`, `scheduler.ts` | Clean typed contract, Transferable `ArrayBuffer`, bounded priority queue, cancellation, timeout, stale-response rejection, diagnosable fallback |
| **Stage 4** | Engine Parity & PDF Correctness Suite | `tests/engine-parity/`, `tests/regression/` covering 20+ PDF correctness scenarios (same-operator multi-word, adjacent text, Turkish glyphs, rotated text/pages, CID/ToUnicode, Form XObject, multi-stream, complex CTM, 100 consecutive edits, save/reopen/re-edit, cancel, corrupt/encrypted PDFs) | 100% parity & correctness pass on both TS and Rust/WASM engines |
| **Stage 5** | 3-Layer Real Benchmarks | Native Criterion + Browser Edge WASM (`Performance API`) + End-to-End application across 10/100/500/1000-page + complex/Turkish/vector/XObject/large PDFs (`>=10` iterations, cold/warm, median/p95/max) | `ENGINE_BENCHMARK_REPORT.md` confirms Acceptance Policy (>=25% parsing/analysis latency reduction or honest decision to retain TS where slower) |
| **Stage 6** | Controlled Integration + Phase 8/9 Optimizations | Integrate validated engine into `pdfContentEditor.ts` + `PdfViewerPane.tsx` (in-session undo/redo, page-scoped dirty tracking, deferred outline/first-page text in `pdfViewerEngine.ts`, inactive-tab cleanup, memoized `PdfEditOverlay`) | `0` feature regressions, `68+` Vitest + `23+` Edge E2E pass, 20-open/close memory stability verified |
| **Stage 7** | Local Verification Pipeline & Release Packaging | `scripts/build-rust.ps1`, `scripts/build-wasm.ps1`, `scripts/benchmark-engines.ps1`, `scripts/verify-local.ps1`, updated docs & MV3 packages (`npm run package:all`) | Entire local verification pipeline exits `0`; offline WASM verified in Edge MV3 |

---

## Completed & Queued Candidates

- **Candidate 01 (COMPLETED & VERIFIED):** PDF content-stream parsing, state machine & surgical excision (`ant-pdf-content`, `pdfContentEditor.ts`) — `-69.8%` to `-85.7%` Edge WASM speedup.
- **Candidate 02 (COMPLETED & VERIFIED):** PDF container binary ops (`ant-pdf-operations`, `pdfTools.ts` merge/split/reorder/rotate/optimize & `pdfAdvancedPages.ts` odd/even split) — **`-90.2%` to `-98.4%` Edge WASM latency reduction** on 100p–1,000p PDFs and **`-49.6%` output size reduction** on embedded-font merges via SHA-256 resource deduplication.
- **Candidate 03 (COMPLETED & VERIFIED):** Full-text & Turkish search indexing (`ant-search`, `turkishLocale.ts` 1:1 BMP fast path, `searchRegistry.ts`, non-blocking `LeftSidebar.tsx`) — **`-72.8%` to `-97.8%` Edge WASM latency reduction** (`3.7×`–`45.8×` faster than Optimized TS across 500–2,000 multi-page docs / 10 MB, `0` Long Tasks, `0` new external crates).
- **Candidate 04 (COMPLETED & VERIFIED):** Binary archive/ZIP/XML security guard & bounded extractor (`ant-archive`, `zipGuard.ts`, `extendedCodecs.ts` ODT/EPUB/XLSX/PPTX) — **`-68.9%` to `-81.8%` Edge WASM speedup** (`3.2×`–`5.5×` faster than `JSZip`), closes spoofed-header Zip Bomb, overlapping `zbsm.zip`, pre-parse `maxEntries` DoS & XML `<!ENTITY` XXE gaps (`0` new external crates).
- **Candidate 05 (COMPLETED & VERIFIED):** Structural PDF security & object inspector + deep sanitizer (`ant-pdf-operations::security`, `inspectPdfSecurity`, `sanitizePdfMetadataAndActions`) — **`-81.3%` to `-94.6%`** (`5.3×–18.5×`) Edge WASM inspection speedup & **`-93.0%` to `-97.7%`** (`14.3×–43.1×`) deep sanitization speedup (`0` Long Tasks, closes compressed `/ObjStm`, `#XX` hex-name & page-level `/AA`/`/Launch` gaps, `0` new external crates).
- **Candidate 06 (COMPLETED & VERIFIED):** Memory-intensive format codecs (`ant-formats`, `udfCodec.ts` UYAP `.udf` import/export & `docxCodec.ts` OOXML structural pre-flight; `mammoth` & `docx` npm honestly retained for OOXML HTML/write fidelity) — **`-39.5%` to `-77.7%`** (`1.7×–4.5×`) Edge WASM UYAP `.udf` import speedup (`0` Long Tasks vs `6` LT), **`-31.9%`** large `.udf` export speedup, **`-46.2%` to `-54.1%`** `.docx` pre-flight speedup, removes `JSZip` from both codecs (`0` new external crates).
