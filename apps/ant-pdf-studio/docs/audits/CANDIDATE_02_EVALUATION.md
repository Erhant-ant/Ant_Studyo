# Candidate #02 Evaluation — PDF Object Processing & Binary Operations

> **Date:** 2026-12-08  
> **Scope:** Master Migration Plan Section 15 — Candidate #02 (`src/core/pdf/pdfTools.ts`, `src/core/pdf/pdfAdvancedPages.ts`)  
> **Prerequisite Gate:** Candidate #01 (`ant-pdf-content` + `ant-wasm` + Web Worker) PASSED all 10 local verification gates and achieved `-69.8%` to `-85.7%` latency reduction in real Microsoft Edge WASM benchmarks.

---

## 1. Current TypeScript Implementation Audit

| Function | File | Callers | Current Tech | Identified Bottlenecks & Gaps |
|---|---|---|---|---|
| `mergePdfs(sources)` | `src/core/pdf/pdfTools.ts:72` | `StudioDialogs.tsx:253`, `batchQueue.ts:81`, `tests/pdf-tools.test.ts` | `pdf-lib` (`PDFDocument.load` + `copyPages` + `save`) | Runs synchronously on main thread; **zero cross-document resource deduplication** (merging 2 bilingual PDFs duplicates ~1.2 MB Noto Sans TTF streams 2× -> ~2.4 MB output); heavy JS GC churn on 100–1,000p merges |
| `extractPdfPages(bytes, pages)` | `src/core/pdf/pdfTools.ts:91` | `StudioDialogs.tsx:287`, `tests/pdf-tools.test.ts` | `pdf-lib` | Main-thread synchronous parse of full document object graph (`269.3 ms` on 1,000p PDF in Phase 0 baseline) |
| `rebuildPdfFromPagePlan(bytes, plan)` | `src/core/pdf/pdfTools.ts:124` | `StudioDialogs.tsx:415`, `tests/pdf-tools.test.ts` | `pdf-lib` | Main-thread synchronous copy-per-page loop; duplicating the same page copies its streams/fonts repeatedly |
| `splitOddAndEvenPages(bytes)` | `src/core/pdf/pdfAdvancedPages.ts:13` | `StudioDialogs.tsx:574`, `tests/phase4-and-phase7.test.ts` | `pdf-lib` | Parses and builds two separate PDFs synchronously on main thread |
| Stream compression & resource deduplication | *Not available in `pdf-lib`* | Internal engine optimization + automatic merge dedup | None | `pdf-lib` cannot deduplicate identical font/image streams across merged documents or selectively re-compress uncompressed streams |

### Explicitly Retained in TypeScript (`pdf-lib` + `fontkit`)
The following functions in `pdfTools.ts` and `pdfAdvancedPages.ts` depend on TrueType/OpenType Unicode font shaping/embedding (`@pdf-lib/fontkit`) or PDF visual drawing helpers and remain in TypeScript (no premature rewrite):
- `addTextWatermarkToPdf`, `addHeaderFooterToPdf`, `generateSampleAcademicPdf` (Unicode TTF glyph shaping via `fontkit`)
- `convertImagesToPdf` (PNG/JPEG layout helper)
- `readPdfMetadata`, `updatePdfMetadata`, `sanitizePdfMetadataAndActions` (fast O(1) dictionary edits)
- `createTwoUpPdf`, `splitBookSpreads` (Form XObject embedding & CropBox geometry)
- `inspectPdfSecurity` (deferred to Candidate #05)

---

## 2. Rust Crate Selection (`lopdf 0.48.0`)

| Criterion | `lopdf 0.48.0` (`default-features = false`) | Custom Parser from Scratch | QPDF (Emscripten WASM) | MuPDF (WASM) |
|---|---|---|---|---|
| **License** | `MIT` (100% permissive) | `MIT` | `Apache-2.0` | **AGPL-3.0 (REJECTED)** |
| **Memory Safety** | **`#![forbid(unsafe_code)]`** | `#![forbid(unsafe_code)]` | C++ (`unsafe` ABI) | C (`unsafe` ABI) |
| **`wasm32-unknown-unknown`** | First-class (`wasm_js` feature, `wasm-bindgen-test` in upstream) | Native | Emscripten C++ toolchain | Emscripten C toolchain |
| **PDF 1.5+ `/ObjStm` & `/XRef`** | Built-in read + write (`SaveOptions`) | Multi-month effort | Built-in | Built-in |
| **Decompression Bomb Guard** | Built-in `LoadOptions::max_decompressed_size` | Manual | Manual | Manual |
| **Pure-Rust Flate + SHA-256** | `flate2` (`miniz_oxide`) + `sha2 0.11` already in dep graph | Extra deps | C `zlib` | C `zlib` |
| **Decision** | **SELECTED** | Rejected (high risk/effort) | Deferred (future Tauri desktop) | Rejected (AGPL) |

---

## 3. Critical PDF Correctness & Security Invariants

1. **Inherited Page Attributes (`ISO 32000-1 §7.7.3.4`):** Every copied page explicitly materializes inherited `/MediaBox`, `/CropBox`, `/Resources`, and `/Rotate` from ancestor `/Pages` nodes (with cycle detection) before insertion into a fresh `/Pages` root.
2. **Independent Page Dictionaries for Duplicates:** In `rebuild_page_plan`, duplicated source pages always receive distinct `/Page` object IDs so per-slot rotation (`/Rotate`) never mutates sibling copies, while safely sharing immutable `/Resources` objects.
3. **Subgraph Isolation (Zero Ghost Pages):** Extract/rebuild copies ONLY objects reachable from selected pages into a brand-new `Document` with clean `/Catalog`, excluding old `/Pages` tree nodes, stale `/Outlines`, `/StructTreeRoot`, and cross-page links to unselected pages — ensuring deleted pages are truly removed (privacy + byte reduction).
4. **Content-Stream Isolation During Resource Deduplication:** Cross-document & intra-document SHA-256 resource deduplication skips `/Page -> /Contents` streams so future per-page in-place content editing (`pdfContentEditor.ts`) can never inadvertently alter another page, while still deduplicating embedded fonts (`FontFile`/`FontFile2`/`FontFile3`), `ToUnicode` CMaps, `Image` XObjects, `ICCBased` profiles, and identical `/Font`/`/FontDescriptor` dicts.
5. **Encrypted PDFs & Malformed Input Protection:** Encrypted PDFs fail cleanly with `AntError::EncryptedPdf` (matching `pdf-lib`'s `ignoreEncryption: false`). Strict DoS budgets enforce max PDF byte size, max merge input count, max total merge bytes, max object count, max page count, max decompression size, max recursion depth, and cycle guards — with zero `unwrap()`/`expect()` panics on untrusted input.
6. **Section 20 Measurement Gate:** Final default engine routing for each operation (`mergePdfs`, `extractPdfPages`, `rebuildPdfFromPagePlan`, `splitOddAndEvenPages`) will be decided **only after** measuring real 3-layer benchmarks (Native Criterion, Microsoft Edge Browser WASM, and End-to-End) plus WASM bundle size delta.
