# Migration Candidate #06 Report — UYAP `.udf` Codec & DOCX Structural Pre-Flight (`ant-formats`)

> **Status:** COMPLETED & VERIFIED (`10/10` Local Verification Gates Passing, Exit Code `0` — **All 6 Planned Hybrid Migration Candidates Complete**)  
> **Date:** 2026-12-08  
> **ADR:** [`docs/adr/ADR-012-rust-udf-and-docx-codec.md`](../adr/ADR-012-rust-udf-and-docx-codec.md)  
> **Evaluation:** [`docs/audits/CANDIDATE_06_EVALUATION.md`](CANDIDATE_06_EVALUATION.md)

---

## 1. Architecture & Scope Summary

- **New Platform-Independent Crate (`rust/crates/ant-formats`, `#![forbid(unsafe_code)]`, `0` New External Crates):**
  - **`udf::parse_udf_archive`:** Replaces the legacy double-ZIP-parse (`ant-archive` + `JSZip.loadAsync`) and main-thread Blink `DOMParser` tree allocation in `src/core/formats/udfCodec.ts` with a single-pass `ant-archive` security audit (Zip Bomb, spoofed headers, overlapping ranges, path traversal, XML `<!ENTITY` XXE), `*.sgn` e-İmza detection, bounded zero-DOM streaming XML scanner (`xml_stream.rs`, depth `<= 64`, elements `<= 500,000`), and exact `Vec<u16>` UTF-16 `startOffset`/`length` slicing (preserving Turkish `ğüşiöçĞÜŞİÖÇ`, astral-plane emoji surrogate pairs, Java ARGB colors, `colspan`/`rowspan` tables, and safe raster base64 images). TypeScript keeps `DOMPurify` (`sanitizeHtmlToString`) as defense-in-depth on the UI boundary.
  - **`udf::build_udf_archive`:** Serializes Tiptap JSON + `PageSetupConfig` directly into UYAP `format_id="1.8"` `content.xml` (exact UTF-16 code-unit offsets, safe `]]>` CDATA splitting) and compresses via pure-Rust `flate2`/`crc32fast` PKWARE ZIP 2.0 (`zip_writer.rs`), eliminating `JSZip` completely from `udfCodec.ts`.
  - **`docx::inspect_docx_archive`:** Single-pass `ant-archive` security audit + entry inventory (`vbaProject.bin`, `word/diagrams/`, `word/comments.xml`, required `word/document.xml`) + zero-copy SIMD `memchr` Track Changes (`<w:ins>`/`<w:del>`) and Drawing/VML (`<v:shape>`, `<w:drawing>..<wps:wsp`) scanner — eliminating `JSZip` completely from `src/core/docx/docxCodec.ts`.
- **Honest Retention (Sections 3 & 20):**
  - `mammoth` is retained for semantic OOXML WordprocessingML → HTML conversion inside `importDocxEditable`.
  - `docx` npm (`Packer`) is retained for full OOXML `.docx` generation inside `exportEditorToDocx`.

---

## 2. Measured 3-Layer Benchmarks

### Layer A — Native Rust Criterion (`cargo bench -p ant-formats --bench formats_bench`)

| Operation | Small | Medium | Large |
|---|---:|---:|---:|
| `udf_import` (`40p+10r` / `400p+80r` / `2000p+300r`) | **`253.32 µs`** | **`2.19 ms`** | **`11.76 ms`** |
| `udf_export` (`40p+10r` / `400p+80r` / `2000p+300r`) | **`389.50 µs`** (`51.3 MiB/s`) | **`3.50 ms`** (`54.7 MiB/s`) | **`17.09 ms`** (`53.9 MiB/s`) |
| `docx_inspect` (`100p` / `1,000p` / `5,000p`) | **`14.90 µs`** (`42.2 MiB/s`) | **`84.11 µs`** (`37.0 MiB/s`) | **`546.78 µs`** (`25.0 MiB/s`) |

### Layer B — Real Microsoft Edge `158.0.4370.45` Browser WASM Worker (`scripts/benchmark-hybrid-browser.mjs`)

| Scenario (ZIP Size) | TS (`JSZip` + `DOMParser`) Med / p95 (LT) | Rust WASM Direct Med / p95 | Rust WASM Worker Med / p95 (Xfer, LT) | Speedup (Worker vs TS) |
|---|---:|---:|---:|---:|
| `udf_import_40p_10r` (`2.0 KB`) | `2.15 / 8.10 ms` (`0` LT) | `0.95 / 1.80 ms` (`-55.8%`) | **`1.30 / 3.50 ms`** (`0.25 ms`, `0` LT) | **`-39.5%` (1.7×)** |
| `udf_import_400p_80r` (`10.3 KB`) | `18.15 / 30.00 ms` (`0` LT) | `5.40 / 10.00 ms` (`-70.2%`) | **`4.80 / 9.50 ms`** (`0.40 ms`, `0` LT) | **`-73.6%` (3.8×)** |
| `udf_import_2000p_300r` (`39.9 KB`) | `75.15 / 80.30 ms` (**`6` LT**) | `14.25 / 19.30 ms` (`-81.0%`) | **`16.75 / 35.50 ms`** (`1.35 ms`, **`0` LT**) | **`-77.7%` (4.5×)** |
| `udf_export_40p_10r` (`2.0 KB`) | `1.75 / 3.50 ms` (`0` LT) | `0.80 / 1.20 ms` (`-54.3%`) | **`1.50 / 2.60 ms`** (`0.30 ms`, `0` LT) | **`-14.3%` (1.2×)** |
| `udf_export_400p_80r` (`10.3 KB`) | `8.05 / 9.10 ms` (`0` LT) | `3.45 / 9.00 ms` (`-57.1%`) | `8.05 / 9.70 ms` (`1.20 ms`, `0` LT) | `0.0%` *(JSON IPC overhead; offloads UI)* |
| `udf_export_2000p_300r` (`39.9 KB`) | `32.90 / 42.10 ms` (`0` LT) | `17.10 / 30.30 ms` (`-48.0%`) | **`22.40 / 26.90 ms`** (`3.60 ms`, `0` LT) | **`-31.9%` (1.5×)** |
| `docx_inspect_100p` (`0.7 KB`) | `0.50 / 1.00 ms` (`0` LT) | `0.15 / 0.40 ms` (`-70.0%`) | **`0.45 / 0.90 ms`** (`0.30 ms`, `0` LT) | **`-10.0%` (1.1×)** |
| `docx_inspect_1000p` (`3.3 KB`) | `1.30 / 5.10 ms` (`0` LT) | `0.70 / 0.80 ms` (`-46.2%`) | **`0.70 / 1.00 ms`** (`0.15 ms`, `0` LT) | **`-46.2%` (1.9×)** |
| `docx_inspect_5000p` (`14.3 KB`) | `4.90 / 10.10 ms` (`0` LT) | `2.00 / 4.20 ms` (`-59.2%`) | **`2.25 / 4.10 ms`** (`0.25 ms`, `0` LT) | **`-54.1%` (2.2×)** |

> **Honest Trade-Off Note:** On medium `udf_export_400p_80r`, `JSON.stringify` + Worker message cloning adds `1.20 ms` IPC overhead, making Worker median tie main-thread `JSZip` (`8.05 ms` vs `8.05 ms`, while Direct WASM runs in `3.45 ms` / `-57.1%`). On large 2,000-paragraph + 300-row Turkish court files, Rust/WASM Worker outperforms `JSZip` by **`-31.9%`** on export and **`-77.7%` (`4.5×`)** on import while eliminating all `6` main-thread Long Tasks.

---

## 3. Verification & Dependencies Summary (`scripts/verify-local.ps1` — Exit `0`, `1m 34s`)

- **Zero New External Crates:** `129` external crates (`136` total workspace+locked packages in `rust/Cargo.lock`), `0` copyleft crates, `#![forbid(unsafe_code)]` across all 7 workspace crates.
- **WASM & Bundle Impact:** `ant_wasm_bg.wasm` = **`1,355.06 KiB` raw / `579.70 KiB` gzip** (`+35.20 KiB` gzip over Candidate #05); Cold Init = **`19.3 ms` Direct / `29.0 ms` Worker** (lazy-loaded — `0 ms` startup penalty); main entry chunk `dist/assets/index-*.js` shrank from `343.21 kB` → **`336.09 kB`** (`98.82 kB` gzip); MV3 archives = **`12.36 MB`** (`+0.04 MB`).
- **Automated Verification:** **`31 / 31` Rust tests** (`768` `proptest` fuzz cases), **`94 / 94` Vitest tests** (`15` suites incl. cross-engine UYAP/DOCX parity & XXE rejection), **`23 / 23` Live Microsoft Edge E2E checks** (`0` console/CSP errors, live UYAP `.udf` import/edit/export verified on Rust/WASM Worker), **`0` npm CVEs**, and 20-cycle leak audit clean (`openHandles = 0`, `storedStreamBytes = 0`).
