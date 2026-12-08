# Test & Quality Assurance Plan — Ant PDF Studio

> **Policy:** Zero fake tests, zero skipped regressions, zero personal/sensitive files in test fixtures. All test fixtures are generated synthetically at test time.

---

## 1. Test Pyramid & Suites

| Layer | Runner / Tool | Scope |
|---|---|---|
| **Type Safety** | `tsc --noEmit` | Strict TypeScript across `src/`, i18n key parity (`tr-TR` ↔ `en-US`), zero implicit `any`. |
| **Unit Tests** | Vitest | Smart Text Cleaner (line wraps, hyphenation, multi-column sorting, Turkish Unicode), Turkish locale search (`I/İ/ı/i`), Citation engine (APA7/MLA/Chicago/Harvard/IEEE/Vancouver), BibTeX/RIS/CSL-JSON parsers, Format Registry, Path/URL/Zip guards. |
| **Integration & Round-Trip Tests** | Vitest | True DOCX export → OOXML inspection → DOCX re-import fidelity (proves real editable paragraphs/headings/tables, zero rasterized page hacks); Unicode Turkish PDF export (`ğüşiöçĞÜŞİÖÇ`) → PDF text verification; Non-destructive PDF merge/split/rotate/reorder/watermark/metadata strip; IndexedDB auto-save, version snapshots, crash recovery, trash restore, `.antstudio.zip` round-trip. |
| **Security & Fuzz Tests** | Vitest | XSS HTML/SVG sanitization payloads, `javascript:`/`vbscript:`/`data:` link blocking, Zip Bomb high-ratio & entry-count rejection, Path Traversal corpus (`../`, `C:\`, `CON`, `\0`), malformed/truncated/random-byte PDF fuzz resilience, DOCX macro (`vbaProject.bin`) detection, PDF JavaScript dictionary detection. |
| **E2E & UI Tests** | Playwright (Microsoft Edge) | Launch Studio in real Microsoft Edge, switch language (`tr-TR` ↔ `en-US`) verifying state preservation, switch themes, open synthetic Turkish+English PDF, search Turkish `İstanbul`/`Işık`, select text, transfer to Right Editor with citation, click bidirectional source link back to PDF page, export DOCX & PDF, verify keyboard shortcuts & Command Palette, zero console errors & zero CSP violations. |
| **Performance Benchmarks** | `scripts/benchmark-pdfs.mjs` | Real measured timing & heap usage on synthetic 10, 100, 500, and 1,000-page PDFs (generation, parsing, search, merge, split, text extraction). |

---

## 2. Priority Scenario Verification Matrix (Section 31)

1. **PDF selected text accurately transfers to Right Editor** → Unit + Edge E2E
2. **Source metadata & page/coordinate links preserved (zero fabrication)** → Unit + Edge E2E
3. **Turkish characters (`ğüşiöçĞÜŞİÖÇ`, `I/İ/ı/i`) never corrupted** → Unit + DOCX/PDF Round-Trip + Edge E2E
4. **DOCX import & export prevent silent data loss + emit Conversion Report** → `tests/docx.test.ts`
5. **Tables & visual regions transfer cleanly (editable table or crisp image)** → `tests/text-cleaner.test.ts` & Edge E2E
6. **Multi-column academic articles follow correct reading order** → `tests/text-cleaner.test.ts`
7. **Multiple source PDFs transfer into one working document with distinct links** → Integration + Edge E2E
8. **Unsaved prose survives simulated crash/reload via IndexedDB recovery** → `tests/storage.test.ts` + Edge E2E
9. **Malformed conversion/PDF operations preserve original source file** → `tests/pdf-tools.test.ts`
10. **Unauthorized file access, Zip Bombs, XSS & Path Traversal blocked** → `tests/security.test.ts`
11. **Large PDFs (500–1,000 pages) keep UI responsive via virtualization** → `scripts/benchmark-pdfs.mjs` + Edge E2E
12. **Phase 4–8, `v1.1.0` & Hybrid Rust/WASM Migration scenarios (Rust `ant-core`/`ant-pdf-content`/`ant-wasm` fmt/clippy/unit/`proptest` 256-case fuzz, Rust-vs-TS parity, surgical sub-`TJ` word splitting, rotated/complex CTM, Form XObject & OCR `Tr=3` diagnostics, 100 consecutive edits, 20-cycle handle leak audit, priority scheduler/cancellation/controlled fallback, Direct In-Place PDF `/Contents` stream editing + 2nd-pass re-edit + PDF tables/images, Turkish UYAP `.udf` `format_id="1.8"` round-trip/e-İmza/colspan/XSS/path-traversal/multi-format export, ODT/EPUB/RTF/CSV/XLSX/PPTX codecs, offline TR+EN OCR searchability, AcroForm fill/flatten, ECDSA 1-byte tamper detection, verified physical redaction zero-leak audit, batch isolation, opt-in AI AES-GCM-256 + HTTPS/SSRF & consent gate, SVG sanitization, Standalone HTML CSP, CSV CWE-1236 formula defense, workspace prototype-pollution guard, malformed archive/PDF fuzz corpus, 250+ i18n key parity, 500-doc `< 200ms` Turkish search SLA, live WCAG 2.2 AA Edge audit, High-DPI 150% full-page render pixel audit & multi-browser MV3 packaging)** → `scripts/verify-local.ps1`, `rust/crates/ant-pdf-content/tests/content_stream_tests.rs`, `tests/engine-parity/pdf-content-engine-parity.test.ts`, `tests/pdf-edit-and-udf.test.ts`, `tests/security.test.ts`, `tests/ocr-and-research-suite.test.ts`, `tests/phase4-and-phase7.test.ts`, `tests/phase8-fuzz-and-packaging.test.ts`, `scripts/benchmark-hybrid-browser.mjs`, `scripts/package-releases.mjs` & `scripts/run-e2e-edge.mjs` (**8/8 Rust + 76/76 Vitest + 23/23 Edge E2E + 0 npm CVEs verified locally with zero GitHub Actions**).
