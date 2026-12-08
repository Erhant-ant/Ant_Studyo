# Candidate #05 Evaluation — Structural PDF Security & Object Inspector

> **Date:** 2026-12-08  
> **Scope:** Master Migration Plan Section 15 — Candidate #05 (`src/core/pdf/pdfTools.ts`: `inspectPdfSecurity`, `sanitizePdfMetadataAndActions`)  
> **Prerequisite Gates:** Candidates #01–#04 PASSED all 10 local verification gates & Section 20 3-layer benchmarks.

---

## 1. Current TypeScript Implementation Audit & Security Blind Spots

| Function | File | Callers | Current Implementation | Security & Performance Gaps |
|---|---|---|---|---|
| `inspectPdfSecurity(bytes)` | `src/core/pdf/pdfTools.ts:333` | `StudioDialogs.tsx:692`, `tests/pdf-tools.test.ts`, `tests/phase8-fuzz-and-packaging.test.ts` | Calls `PDFDocument.load(bytes)` **twice** (once directly, once inside `readPdfMetadata`), decodes entire binary to Latin-1 JS string, runs regexes `/\/JavaScript\b/`, `/\/JS\s*[\(<]/`, `/\/URI\s*\((...)\)/` | **4 real security blind spots:** (1) **Blind to PDF 1.5+ compressed `/ObjStm` object streams** — JavaScript, phishing URIs, `/Launch` actions, and attachments stored inside `/ObjStm` are invisible to raw-byte regex; (2) **Blind to ISO 32000-1 `#XX` hex-escaped PDF Names** (e.g., `/J#61vaScript`); (3) **Misses non-JS dangerous actions** (`/Launch`, `/SubmitForm`, `/ImportData`, `/GoToR`, `/GoToE`, `/AA`, `/XFA`, `/RichMedia`); (4) **2× full main-thread `pdf-lib` parse + full Latin-1 string allocation** (`200–500+ ms` on 500–1,000p PDFs) |
| `sanitizePdfMetadataAndActions(bytes)` | `src/core/pdf/pdfTools.ts:302` | `StudioDialogs.tsx:791`, `StudioApp.tsx:1196`, `batchQueue.ts:132`, `tests/pdf-tools.test.ts` | Clears Info fields & deletes Catalog `Metadata`, `OpenAction`, `AA`, `Names.JavaScript` via `pdf-lib` on main thread | **Incomplete sanitization:** leaves page-level `/AA`, annotation `/A` (`/JavaScript`, `/Launch`, `/SubmitForm`), `/Names -> /EmbeddedFiles`, `/AcroForm -> /XFA`, and orphaned streams intact; blocks main thread on large documents and batch queues |

---

## 2. Architecture Strategy (Zero New External Crates!)

`rust/crates/ant-pdf-operations` ALREADY includes `lopdf 0.48.0` (`MIT`, `#![forbid(unsafe_code)]`, built-in `/ObjStm` decompression, `#XX` PDF Name decoding, `decode_text_string` UTF-16BE/PDFDocEncoding, and `LoadOptions::max_decompressed_size` bomb protection).

Extending `ant-pdf-operations` with **`src/security.rs`** adds **ZERO new external crates** and minimal WASM footprint (`~15–30 KB` gzip):

1. **Two-Layer Defense-in-Depth Structural Inspector (`inspect_pdf_security`):**
   - **Layer 1 (Full Parsed Object Graph):** Decompresses `/ObjStm` and walks every indirect dictionary/array in `doc.objects`:
     - Detects `/JavaScript`, `/JS`, `/OpenAction`, `/AA`, `/Launch`, `/SubmitForm`, `/ImportData`, `/GoToR`, `/GoToE`, `/RichMedia`, `/XFA` (including `#XX` hex-escaped names automatically decoded by `lopdf`!).
     - Extracts all `/URI` targets (Literal & Hex strings decoded via `decode_text_string`).
     - Counts `/Type /EmbeddedFile` streams and `/EF` file specs.
     - Reads `/Info` metadata (`Title`, `Author`, `Subject`, `Keywords`, `Creator`, `Producer`) with full Turkish UTF-16BE fidelity in the **same single parse** (eliminating double parsing!).
     - Reports enriched structural telemetry (`objectCount`, `hasXmpMetadata`, `hasAcroForm`, `hasDigitalSignature`, `suspiciousActions`) while preserving 100% backward compatibility with `PdfSecurityAuditReport`.
     - Handles password-encrypted PDFs gracefully (`isEncrypted: true`, no crash), while rejecting non-PDF / corrupt inputs cleanly (`AntError::InvalidPdf`).
   - **Layer 2 (Raw-Byte Polyglot / Trailing-Comment Scanner):** Fast zero-copy byte scan catching trailing comment or unreferenced incremental-update `/JavaScript`, `/JS`, `/EmbeddedFile`, `/URI` indicators.
2. **Deep Object-Graph Privacy & Threat Sanitizer (`sanitize_pdf_security`):**
   - Strips trailer `/Info`, removes Catalog `/Metadata` (XMP), `/OpenAction`, `/AA`, `/Names -> /JavaScript` & `/EmbeddedFiles`, removes `/AcroForm -> /XFA`, removes `/AA` from every `/Page` and `/Annot`, strips dangerous `/A` actions (`/JavaScript`, `/Launch`, `/SubmitForm`, `/ImportData`, `/GoToR`, `/GoToE`) across all objects, runs `doc.prune_objects()` to physically delete orphaned JS/attachment/XMP streams, and renumbers cleanly!
3. **Section 20 Measurement Gate:**
   - Benchmark Native Rust Criterion + Real Microsoft Edge Browser WASM Worker vs TypeScript (`pdf-lib`) across 100p, 500p, and 1,000p PDFs (plus bilingual metadata PDFs) before finalizing default routing!
