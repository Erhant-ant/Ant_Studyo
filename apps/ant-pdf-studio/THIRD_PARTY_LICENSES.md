# Third-Party Licenses & Commercial Distribution Audit

> **Policy (Section 2 & 35):** Every dependency bundled in Ant PDF Studio is audited for SPDX license compatibility prior to inclusion. Strong copyleft licenses (`AGPL-3.0`, `GPL-3.0-only`) that create commercial distribution barriers are **excluded** from the core browser bundle.

---

## 1. Runtime Dependencies (Audited & Approved)

| Package | Version (Audited) | License (SPDX) | Commercial Safe? | Role in Ant PDF Studio |
|---|---|---|---|---|
| `react` | `19.3.x` | `MIT` | Yes | UI component framework |
| `react-dom` | `19.3.x` | `MIT` | Yes | DOM rendering |
| `pdfjs-dist` | `6.5.x` | `Apache-2.0` | Yes | Virtualized PDF rendering, text/coordinate extraction, metadata, outline, search |
| `pdf-lib` | `1.17.x` | `MIT` | Yes | Client-side non-destructive PDF merge, split, rotate, watermark, metadata, Unicode PDF export |
| `@pdf-lib/fontkit` | `1.1.x` | `MIT` | Yes | TrueType/OpenType/WOFF font embedding for Turkish Unicode PDF exports |
| `@expo-google-fonts/noto-sans` | `0.4.x` | `MIT AND OFL-1.1` | Yes | Bundled offline full unsubsetted Noto Sans TTF (ASCII + Turkish `ğüşiöçĞÜŞİÖÇ`) |
| `@tiptap/react`, `@tiptap/core`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-*` | `3.35.x` | `MIT` | Yes | ProseMirror-based Word-like rich text editor & custom source-quote nodes |
| `docx` | `9.16.x` | `MIT` | Yes | True editable OOXML `.docx` generation |
| `mammoth` | `1.13.x` | `BSD-2-Clause` | Yes | Semantic `.docx` import |
| `jszip` | `3.10.x` | `(MIT OR GPL-3.0-or-later)` — **MIT elected** | Yes | OOXML inspection & portable `.antstudio.zip` workspace archive |
| `idb` | `8.0.x` | `ISC` | Yes | Promise-based IndexedDB wrapper for workspaces, auto-save & snapshots |
| `dompurify` | `3.5.x` | `(MPL-2.0 OR Apache-2.0)` — **Apache-2.0 elected** | Yes | Untrusted HTML/SVG sanitization fallback where native Sanitizer API is absent |
| `lucide-react` | `1.88.x` | `ISC` | Yes | Consistent crisp vector UI icons |
| `tesseract.js` + `tesseract.js-core` | `7.0.x` / `6.1.x` | `Apache-2.0` | Yes | 100% offline WASM OCR worker runtime |
| `@tesseract.js-data/tur`, `@tesseract.js-data/eng` | `1.0.x` | `MIT` | Yes | Bundled offline Turkish (`tur`) & English (`eng`) LSTM OCR models |
| `diff` | `9.0.x` | `BSD-3-Clause` | Yes | Word-level & line-level multi-document comparison engine |
| `serde` + `serde_json` *(Rust/WASM)* | `1.0.x` | `MIT OR Apache-2.0` | Yes | Typed metadata & error serialization across Rust/WASM boundary |
| `thiserror` *(Rust/WASM)* | `2.0.x` | `MIT OR Apache-2.0` | Yes | Zero-overhead structured Rust error taxonomy (`ant-core`) |
| `memchr` *(Rust/WASM)* | `2.8.x` | `Unlicense OR MIT` | Yes | SIMD-accelerated byte scanning inside PDF content streams |
| `smallvec` *(Rust/WASM)* | `1.16.x` | `MIT OR Apache-2.0` | Yes | Stack-allocated PDF operator operand vectors |
| `wasm-bindgen` *(Rust/WASM)* | `0.2.130` | `MIT OR Apache-2.0` | Yes | Local browser WebAssembly ES module bridge (`ant-wasm`) |
| `lopdf` *(Rust/WASM, `default-features = false`)* | `0.48.0` | `MIT` | Yes | `#![forbid(unsafe_code)]` PDF object container merge, split, page-plan rebuild, compression & Object Streams (`ant-pdf-operations`) |
| `flate2` + `miniz_oxide` *(Rust/WASM)* | `1.1.11` / `0.9.1` | `MIT OR Apache-2.0` | Yes | Pure-Rust `FlateDecode` stream compression & decompression (zero C zlib) |
| `sha2` *(Rust/WASM)* | `0.11.3` | `MIT OR Apache-2.0` | Yes | Deterministic SHA-256 content-addressed font/image resource deduplication |
| `nom`, `encoding_rs`, `brotli-decompressor`, `weezl`, `indexmap`, `aes`, `stringprep`, `unicode-normalization`, `crc32fast` *(Rust transitive / `ant-search` / `ant-archive`)* | Locked in `rust/Cargo.lock` | `MIT` / `Apache-2.0` / `BSD-3-Clause` | Yes | Verified via `cargo metadata`: `132` locked crates (`0` new deps in Candidates #03 & #04), `0` copyleft-only licenses |

---

## 2. Development & Verification Dependencies (Not Shipped to Users)

| Package | License (SPDX) | Role |
|---|---|---|
| `vite` | `MIT` | Module bundler & dev server |
| `@vitejs/plugin-react` | `MIT` | React build integration |
| `typescript` | `Apache-2.0` | Static type checking |
| `@types/react`, `@types/react-dom`, `@types/chrome` | `MIT` | TypeScript declarations |
| `vitest` | `MIT` | Unit, integration, round-trip & security test runner |
| `jsdom` | `MIT` | DOM test environment for Vitest |
| `playwright` | `Apache-2.0` | Real Microsoft Edge E2E browser verification |

---

## 3. Evaluated & Rejected / Deferred Libraries

| Library | License | Decision & Reason |
|---|---|---|
| **MuPDF** | `AGPL-3.0` | **Rejected** — AGPL copyleft conflicts with unrestricted commercial/closed distribution unless paid Artifex license is purchased. |
| **Ghostscript** | `AGPL-3.0` | **Rejected** — Same AGPL licensing constraint. |
| **PDFium** | `BSD-3-Clause` | **Approved for future Phase 3B / 7** (deferred due to 10–15MB WASM size; ideal for future native/Tauri or lazy WASM module). |
| **QPDF** | `Apache-2.0` | **Approved for future Phase 3B / 7** (repair, encryption, optimization). |
| **Tesseract.js / Tesseract OCR** | `Apache-2.0` | **Approved for Phase 5** (offline modular Turkish + English OCR). |
| **LibreOffice (optional external)** | `MPL-2.0` | **Approved only as optional user-installed local companion** in Phase 4 (never bundled inside browser extension). |
