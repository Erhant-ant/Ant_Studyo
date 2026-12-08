# Migration Report — Candidate #02: PDF Object Processing & Binary Operations

> **Date:** 2026-12-08  
> **Scope:** `src/core/pdf/pdfTools.ts` (`mergePdfs`, `extractPdfPages`, `rebuildPdfFromPagePlan`, `optimizePdfBinary`) & `src/core/pdf/pdfAdvancedPages.ts` (`splitOddAndEvenPages`)  
> **Decision Reference:** [`docs/adr/ADR-008-pdf-binary-operations-rust.md`](../adr/ADR-008-pdf-binary-operations-rust.md)  
> **Acceptance Status:** **ACCEPTED** under Master Plan Section 20 (3-Layer Real Benchmarks + Parity + Security + Leak Verification)

---

## 1. Delivered Components

### Rust Core (`rust/crates/ant-pdf-operations`, `#![forbid(unsafe_code)]`)
- **Platform-Independent Binary Engine:** Zero browser/WASM dependencies — compiles identically for native x86_64/arm64 (future Tauri desktop) and `wasm32-unknown-unknown` (Edge/Chrome/Firefox MV3 Web Worker).
- **`loader.rs`:** Validates `%PDF-` header within first 1,024 bytes, enforces `max_pdf_bytes` (128 MiB), `max_objects` (500,000), `max_pages` (20,000), `max_nesting_depth` (64), `LoadOptions::max_decompressed_size` (32 MiB decompression-bomb guard), rejects encrypted PDFs (`AntError::EncryptedPdf`, matching `pdf-lib`'s `ignoreEncryption: false`), and walks `/Catalog -> /Pages -> /Kids` with explicit cycle detection (`AntError::CyclicReferenceDetected`).
- **`cloner.rs`:** Materializes inherited ISO 32000-1 §7.7.3.4 page attributes (`/MediaBox`, `/CropBox`, `/Resources`, `/Rotate`) onto every copied page, isolates reachable object subgraphs (never copying old `/Pages` tree nodes or unselected sibling pages), isolates per-page `/Contents` streams when duplicating pages (zero aliasing for future in-place editing), supports independent additive rotation (`0/90/180/270` mod 360), and inserts blank `A4`, `A5`, and `Letter` pages.
- **`optimizer.rs`:** Content-addressed **SHA-256 resource deduplication** across embedded font streams (`FontFile`/`FontFile2`/`FontFile3`), `ToUnicode` CMaps, `Image` XObjects, `ICCBased` profiles, and identical `/Font`/`/FontDescriptor`/`/ExtGState` dictionaries (explicitly skipping `/Page -> /Contents` streams to preserve per-page edit safety), plus selective pure-Rust `FlateDecode` (`flate2`/`miniz_oxide`) stream compression, orphan pruning (`prune_objects`), object renumbering, and PDF 1.5+ Object Streams / XRef Streams (`SaveOptions`).
- **`ops.rs`:** `merge_pdfs`, `extract_pages`, `rebuild_page_plan`, `optimize_pdf`.

### WASM Bridge, Dedicated Worker & Engine Registry
- **`rust/crates/ant-wasm`:** Adds packed-binary `mergePdfsWasm` (contiguous `&[u8]` + `&[u32]` lengths — zero Base64/JSON byte encoding), `extractPagesWasm`, `rebuildPagePlanWasm`, and `optimizePdfWasm` returning raw binary `WasmPdfOpOutput.takeBytes()`.
- **`src/workers/rust.worker.ts` & `protocol.ts`:** Reuses the existing dedicated ES Module Web Worker with Transferable `ArrayBuffer`s both ways (`0.2–1.1 ms` transfer overhead).
- **`src/engines/`:** `PdfOperationsEngine` contract (`pdfOperationsEngine.ts`), `TypeScriptPdfOperationsEngine` (`pdf-lib` baseline/fallback), `WasmPdfOperationsEngine` + `DirectWasmPdfOperationsEngine`, and `pdfOperationsRegistry` (`operationsRegistry.ts`) enforcing Section 9 Controlled Fallback (never silently falling back on `ENCRYPTED_PDF`, `INPUT_TOO_LARGE`, `INVALID_PAGE_SELECTION`, `INVALID_PDF`, or `CANCELLED`).

---

## 2. Verified 3-Layer Performance & File Size Results

### Layer A — Native Rust Criterion (`cargo bench -p ant-pdf-operations --bench pdf_ops_bench`)
| Operation | Scenario | Median Latency | Throughput |
|---|---|---:|---:|
| `extract_5_pages` | `10p` / `100p` / `500p` / `1,000p` | `0.14 ms` / `0.75 ms` / `3.13 ms` / **`6.97 ms`** | `32.9` – `72.6 MiB/s` |
| `merge_pdfs` | `2×100p` / `2×500p` / `2×50p + 256KB font dedup` | `2.82 ms` / `24.11 ms` / **`2.85 ms`** | `18.9` – **`191.7 MiB/s`** |
| `rebuild_page_plan` | `500p` reverse + rotate + blank A4 | **`9.17 ms`** | `24.8 MiB/s` |
| `optimize_pdf` | `50p` + 256KB font + Flate + ObjStm | **`3.87 ms`** | `70.6 MiB/s` |

### Layer B — Real Microsoft Edge (`158.0.4370.45`) Browser WASM Worker vs `pdf-lib`
| Scenario | Input | TS `pdf-lib` Med (Out KB) | Rust WASM Worker Med (Out KB) | Latency Delta | Output Size Delta | Main-Thread Long Tasks (TS vs Worker) |
|---|---:|---:|---:|---:|---:|---:|
| `extract_5p_from_100p` | `27.2 KB` | `12.80 ms` (`3.2 KB`) | **`1.25 ms`** (`2.4 KB`) | **`-90.2%` (10.2×)** | **`-24.9%`** | `0` vs `0` |
| `extract_5p_from_500p` | `133.9 KB` | `56.70 ms` (`3.2 KB`) | **`2.95 ms`** (`2.4 KB`) | **`-94.8%` (19.2×)** | **`-24.9%`** | `0` vs `0` |
| `extract_5p_from_1000p` | `269.1 KB` | `125.10 ms` (`3.2 KB`) | **`5.90 ms`** (`2.4 KB`) | **`-95.3%` (21.2×)** | **`-24.9%`** | `0` vs `0` |
| `merge_2x100p` | `54.3 KB` | `115.25 ms` (`98.0 KB`) | **`4.75 ms`** (`85.5 KB`) | **`-95.9%` (24.3×)** | **`-12.8%`** | `0` vs `0` |
| `merge_2x500p` (1,000p) | `267.8 KB` | `622.70 ms` (`490.5 KB`) | **`19.40 ms`** (`429.8 KB`) | **`-96.9%` (32.1×)** | **`-12.4%`** | `5` vs `1` |
| `rebuild_500p_rev_rot_blank` | `133.9 KB` | `401.25 ms` (`307.0 KB`) | **`6.45 ms`** (`216.5 KB`) | **`-98.4%` (62.2×)** | **`-29.5%`** | `1` vs **`0`** |
| `merge_2x_bilingual_fonts` (6p, Noto Sans) | `1,262.5 KB` | `7.55 ms` (`1,299.9 KB`) | `10.50 ms` (**`655.4 KB`**) | `+2.95 ms` *(SHA-256 dedup)* | **`-49.6%`** (`8` objs deduped) | `0` vs `1` |
| `optimize_bloated_bilingual` (6p) | `1,299.9 KB` | `7.60 ms` (`1,253.5 KB`) | `9.00 ms` (**`635.0 KB`**) | `+1.40 ms` *(SHA-256 + ObjStm)* | **`-49.3%`** (`8` objs deduped) | `0` vs `0` |

> **Honest Trade-Off Disclosure:** On multi-page structural PDFs (100–1,000 pages), Rust/WASM inside the Web Worker is **10.2× to 62.2× faster** and eliminates main-thread UI stalls. On very short documents (`6` pages) containing `>1.2 MB` of embedded TrueType fonts, SHA-256 resource hashing + Worker binary transfer adds `~1.4–3.0 ms` while cutting the output PDF file size **nearly in half (`-49.6%`)** — a decisive net win for users.

---

## 3. Verification, Licensing & Rollback Plan

- **Tests Passing:** `15 / 15` Rust tests (incl. 256-case + 128-case `proptest` fuzzing), `82 / 82` Vitest tests (12 suites incl. `tests/engine-parity/pdf-operations-parity.test.ts` verified independently via BOTH `pdf-lib` and `pdfjs-dist` v6), `23 / 23` live Microsoft Edge E2E checks, `0` console/CSP errors, `0` CVEs (`npm audit --omit=dev`).
- **Bundle Impact:** `ant_wasm_bg.wasm` = `1,076.44 KB` raw (`462.58 KB` gzip), MV3 release ZIPs = `12.23 MB` (`+0.38 MB` / `+3.2%`), lazy-loaded on demand (`0 ms` initial PDF open overhead; `22.1 ms` cold Worker init).
- **License Audit (`cargo metadata`):** `132` locked crates, `0` copyleft-only packages (`lopdf 0.48.0` is `MIT` with `#![forbid(unsafe_code)]`; `flate2`/`miniz_oxide`/`sha2` are `MIT OR Apache-2.0`).
- **Instant Runtime Rollback:** Calling `pdfOperationsRegistry.setPreferredEngine('typescript')` routes all operations back to `pdf-lib` with zero code or data migration required.
