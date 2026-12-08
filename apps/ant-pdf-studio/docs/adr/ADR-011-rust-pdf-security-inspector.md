# ADR-011: Structural Rust/WASM PDF Security Inspector & Deep Sanitizer

- **Status:** Accepted & Verified (Candidate #05 Completed)
- **Date:** 2026-12-08
- **Extends:** `ADR-HYBRID-RUST-WASM.md` (ADR-007), `ADR-008`, `ADR-009`, `ADR-010`

---

## 1. Context

`src/core/pdf/pdfTools.ts::inspectPdfSecurity` currently loads the PDF **twice** with `pdf-lib` on the browser main thread and scans raw bytes via Latin-1 regular expressions — missing threats inside PDF 1.5+ compressed `/ObjStm` streams, `#XX` hex-escaped PDF Names (`/J#61vaScript`), and non-JS active threats (`/Launch`, `/SubmitForm`, `/AA`, `/XFA`). Meanwhile, `sanitizePdfMetadataAndActions` cleans only top-level Catalog keys while leaving page/annotation `/AA` and `/A` active actions intact.

---

## 2. Decision

1. **Add `src/security.rs` to `rust/crates/ant-pdf-operations` (`#![forbid(unsafe_code)]`, Zero New External Crates):**
   - `inspect_pdf_security(bytes, limits)` performs single-pass structural object-graph inspection (decompressing `/ObjStm` & decoding `#XX` PDF Names via `lopdf 0.48.0`) combined with a zero-copy raw-byte polyglot/comment fallback scan, extracting Turkish UTF-16BE metadata via `lopdf::decode_text_string` without double parsing.
   - `sanitize_pdf_security(bytes, limits)` strips trailer `/Info`, XMP `/Metadata`, Catalog & Page & Annotation `/OpenAction`/`/AA`, dangerous `/A` actions (`/JavaScript`, `/Launch`, `/SubmitForm`, `/ImportData`, `/GoToR`, `/GoToE`), `/Names -> /JavaScript` & `/EmbeddedFiles`, and `/AcroForm -> /XFA`, then prunes all orphaned threat/metadata streams (`prune_objects`) and renumbers cleanly.
2. **Expose via Existing `ant-wasm`, `rust.worker.ts`, and `pdfOperationsRegistry`:**
   - Adds `inspectPdfSecurityWasm` and `sanitizePdfSecurityWasm` to `ant-wasm` and `rust.worker.ts` (Transferable `ArrayBuffer` transport).
   - Extends `PdfOperationsEngine` (`TypeScriptPdfOperationsEngine`, `DirectWasmPdfOperationsEngine`, `WasmPdfOperationsEngine`, `pdfOperationsRegistry`) so `inspectPdfSecurity` and `sanitizePdfMetadataAndActions` inherit Section 9 Controlled Fallback automatically with zero new Worker threads and 100% API compatibility.
3. **Measurement-Gated Acceptance (Section 20):**
   - Benchmark Native Rust Criterion + Real Microsoft Edge Browser WASM Worker vs `pdf-lib` on 100p, 500p, and 1,000p PDFs (both `inspectPdfSecurity` and `sanitizePdfMetadataAndActions`) and verify security parity + evasion detection (`ObjStm`-hidden JS, `#XX` hex-escaped `/J#61vaScript`, `/Launch`, page-level `/AA`).

---

## 3. Verification & Measured Outcome (Section 20 Gate — PASSED)

- **Native Rust Criterion (`cargo bench -p ant-pdf-operations --bench pdf_ops_bench -- security_inspector`):** `inspect` `100p`/`500p`/`1,000p` = **`524.5 µs` / `5.13 ms` / `11.31 ms`** (`40.6–86.4 MiB/s`); `sanitize` `100p`/`500p`/`1,000p` = **`1.61 ms` / `8.50 ms` / `18.58 ms`** (`24.7–28.2 MiB/s`).
- **Real Microsoft Edge `158.0.4370.45` WASM Worker vs `pdf-lib` + Regex (`scripts/benchmark-hybrid-browser.mjs`):**
  - `inspect_100p / 500p / 1000p`: `11.50 / 64.85 / 122.05 ms` → **`2.15 / 5.10 / 6.60 ms`** (**`-81.3%` / `-92.1%` / `-94.6%`**, `5.3×–18.5×` faster, `0` Long Tasks).
  - `sanitize_100p / 500p / 1000p`: `41.45 / 215.35 / 424.90 ms` → **`2.90 / 5.00 / 12.70 ms`** (**`-93.0%` / `-97.7%` / `-97.0%`**, `14.3×–43.1×` faster, `0` Long Tasks).
- **WASM & Packaging Cost:** `0` new external crates (`129` external / `135` total locked packages unchanged, `0` copyleft); `ant_wasm_bg.wasm` = `1,268.45 KiB` raw / `544.50 KiB` gzip (`+11.6 KiB` raw / `+4.5 KiB` gzip delta over Candidate #04); MV3 packages = `12.32 MB` (`+0.02 MB`).
- **Consequences:**
  - **Positive:** Closes real `/ObjStm` & `#XX` PDF security inspection bypasses, deepens action/attachment sanitization across Catalog/Pages/Annotations/AcroForm, eliminates double `pdf-lib` parsing on the main thread, and adds zero external crates.
  - **Trade-Off:** Encrypted PDFs cannot be sanitized without decryption (rejected cleanly with `AntError::EncryptedPdf`, matching `pdf-lib`), while `inspect_pdf_security` gracefully inspects encrypted PDFs and reports `isEncrypted: true`.
