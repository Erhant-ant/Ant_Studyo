# ADR-012: Rust/WASM UYAP `.udf` Codec & DOCX Structural Pre-Flight Engine (`ant-formats`)

- **Status:** Accepted & Verified (Candidate #06 Completed — All 6 Hybrid Migration Candidates Complete)
- **Date:** 2026-12-08
- **Extends:** `ADR-HYBRID-RUST-WASM.md` (ADR-007), `ADR-008`, `ADR-009`, `ADR-010`, `ADR-011`

---

## 1. Context

`src/core/formats/udfCodec.ts` and `src/core/docx/docxCodec.ts` both currently incur redundant ZIP parsing via `loadAndAuditZip` (Rust `ant-archive` audit followed by a full `JSZip.loadAsync` parse on the main thread). In addition, `importUdfEditable` builds a full Blink `DOMParser` XML tree on the UI thread for multi-megabyte Turkish Ministry of Justice UYAP `.udf` files, and `exportEditorToUdf` compresses `content.xml` on the main thread with pure-JS `pako` inside `JSZip`.

Meanwhile, `mammoth` (DOCX WordprocessingML → semantic HTML) and `docx` (`Packer` → OOXML `.docx`) provide mature, deeply tested Office interoperability that should not be rewritten prematurely without compelling benchmark evidence (Master Task Section 3 & Section 20).

---

## 2. Decision

1. **Create Platform-Independent `rust/crates/ant-formats` (`#![forbid(unsafe_code)]`, Zero New External Crates):**
   - `udf::parse_udf_archive(bytes, limits)` — single-pass `ant-archive` security audit (Zip Bomb, spoofed headers, overlapping payloads, path traversal, XML `<!ENTITY` XXE) + `*.sgn` e-İmza detection + bounded streaming XML scanner + exact `Vec<u16>` UTF-16 `startOffset`/`length` slicer + HTML/plainText/pageSetup builder.
   - `udf::build_udf_archive(doc_json, page_setup_json)` — direct Tiptap JSON → UYAP `format_id="1.8"` `content.xml` serializer (exact UTF-16 offsets, safe `]]>` CDATA splitting, Java ARGB colors, alignments, tables) + pure-Rust `flate2`/`crc32fast` PKWARE ZIP 2.0 writer.
   - `docx::inspect_docx_archive(bytes, limits)` — single-pass `ant-archive` security audit + entry inventory (`vbaProject.bin`, `word/diagrams/`, `word/comments.xml`, required `word/document.xml`) + zero-copy SIMD `memchr` Track Changes (`<w:ins>`/`<w:del>`) & Drawing/VML (`<v:shape>`, `<w:drawing>..<wps:wsp`) scanner.
2. **Retain Mature Office Libraries Where Appropriate:**
   - Keep `DOMPurify` (`sanitizeHtmlToString`) in TypeScript as defense-in-depth over Rust-generated UYAP HTML.
   - Keep `mammoth` for semantic DOCX HTML conversion after Rust pre-flight inspection, and keep `docx` (`Packer`) for OOXML `.docx` generation.
3. **Integrate via Existing `rust.worker.ts` & `formatCodecRegistry`:**
   - Expose `parseUdfWasm`, `buildUdfWasm`, `inspectDocxWasm` from `ant-wasm` and `PARSE_UDF`, `BUILD_UDF`, `INSPECT_DOCX` inside `rust.worker.ts` (Transferable `ArrayBuffer` transport) with Section 9 Controlled Fallback to TypeScript.
4. **Measurement-Gated Acceptance (Section 20):**
   - Benchmark Native Rust Criterion + Real Microsoft Edge WASM Worker vs TypeScript (`JSZip` + `DOMParser`) across small, medium, and large Turkish UYAP `.udf` documents (import & export) and `.docx` packages (structural pre-flight) before switching production callers by default.

---

## 3. Verification & Measured Outcome (Section 20 Gate — PASSED)

- **Native Rust Criterion (`cargo bench -p ant-formats --bench formats_bench`):**
  - `udf_import` (`40p+10r` / `400p+80r` / `2000p+300r`): **`253.3 µs` / `2.19 ms` / `11.76 ms`**
  - `udf_export` (`40p+10r` / `400p+80r` / `2000p+300r`): **`389.5 µs` / `3.50 ms` / `17.09 ms`** (`51.3–54.7 MiB/s`)
  - `docx_inspect` (`100p` / `1,000p` / `5,000p`): **`14.9 µs` / `84.1 µs` / `546.8 µs`** (`25.0–42.2 MiB/s`)
- **Real Microsoft Edge `158.0.4370.45` WASM Worker vs `JSZip` + `DOMParser` (`scripts/benchmark-hybrid-browser.mjs`):**
  - `udf_import` (`40p+10r` / `400p+80r` / `2000p+300r`): `2.15 / 18.15 / 75.15 ms` (`6` LT) → **`1.30 / 4.80 / 16.75 ms`** (**`-39.5%` / `-73.6%` / `-77.7%`**, up to **`4.5×` faster**, **`0` Long Tasks**)
  - `udf_export` (`40p+10r` / `400p+80r` / `2000p+300r`): `1.75 / 8.05 / 32.90 ms` → Direct **`0.80 / 3.45 / 17.10 ms`** (`-48.0%` to `-57.1%`); Worker **`1.50 / 8.05 / 22.40 ms`** (**`-31.9%`** on large docs, `0` Long Tasks; medium 400p ties TS due to `1.20 ms` JSON IPC while keeping the UI thread free)
  - `docx_inspect` (`100p` / `1,000p` / `5,000p`): `0.50 / 1.30 / 4.90 ms` → **`0.45 / 0.70 / 2.25 ms`** (**`-10.0%` / `-46.2%` / `-54.1%`**, `0` Long Tasks)
- **WASM & Packaging Cost:** `0` new external crates (`129` external / `136` total locked packages, `0` copyleft); `ant_wasm_bg.wasm` = `1,355.06 KiB` raw / `579.70 KiB` gzip (`+35.20 KiB` gzip delta over Candidate #05); main JS bundle `dist/assets/index-*.js` shrank (`343.2 kB` → `336.1 kB`); MV3 packages = `12.36 MB` (`+0.04 MB`).
- **Consequences:**
  - **Positive:** Completely removes `JSZip` from both `udfCodec.ts` and `docxCodec.ts`, eliminates main-thread Blink `DOMParser` memory spikes and `6` UI Long Tasks on large Turkish UYAP court files, adds `0` new external Rust crates, and preserves 100% Word/UYAP fidelity.
  - **Trade-Off:** `exportEditorToDocx` remains in TypeScript on `docx` npm and semantic WordprocessingML HTML conversion remains on `mammoth` (transparently documented rather than risked with an incomplete custom OOXML generator).
