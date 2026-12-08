# Migration Candidate #05 Report — Structural PDF Security Inspector & Deep Sanitizer (`ant-pdf-operations::security`)

> **Status:** COMPLETED & VERIFIED (`10/10` Local Verification Gates Passing, Exit Code `0`)  
> **Date:** 2026-12-08  
> **ADR:** [`docs/adr/ADR-011-rust-pdf-security-inspector.md`](../adr/ADR-011-rust-pdf-security-inspector.md)  
> **Evaluation:** [`docs/audits/CANDIDATE_05_EVALUATION.md`](CANDIDATE_05_EVALUATION.md)

---

## 1. Security Gaps Closed Over Legacy `pdf-lib` + Latin-1 Regex

1. **PDF 1.5+ Compressed `/ObjStm` Evasion Blindness (CLOSED):** Legacy `inspectPdfSecurity` ran Latin-1 regex over raw file bytes, completely missing `/JavaScript`, `/OpenAction`, `/AA`, `/Launch`, and `/EmbeddedFile` objects stored inside Flate-compressed Object Streams (`/Type /ObjStm`). Rust `ant-pdf-operations::security::inspect_pdf_security` parses and decompresses the full structural object graph via `lopdf 0.48.0` (`#![forbid(unsafe_code)]`) with bounded decompression limits (`EngineLimits`).
2. **ISO 32000-1 `#XX` Hex-Escaped Name Obfuscation (CLOSED):** Obfuscated PDF names such as `/J#61vaScript` bypassed literal regex checks. Structural object parsing automatically decodes canonical PDF Name tokens before matching.
3. **Non-JavaScript Active Threat Coverage (CLOSED):** Now detects `/Launch`, `/SubmitForm`, `/ImportData`, `/GoToR`, `/GoToE`, `/AA`, `/XFA`, `/RichMedia`, XMP `/Metadata`, `/AcroForm`, and `/Sig`/`/ByteRange` digital signatures in addition to `/JavaScript`, `/JS`, `/OpenAction`, `/EmbeddedFile`, and `/URI`, while retaining a zero-copy `memchr` Layer-2 polyglot/trailing-comment fallback scan.
4. **Shallow Sanitization of Page & Annotation Actions (CLOSED):** Legacy `sanitizePdfMetadataAndActions` only removed top-level Catalog keys. `sanitize_pdf_security` strips trailer `/Info`, all XMP `/Metadata`, Catalog/Page/Annotation `/OpenAction`/`/AA`/`/JavaScript`/`/JS`/`/XFA`/`/RichMedia`, Catalog `/Names -> /JavaScript` & `/EmbeddedFiles`, `/AcroForm -> /XFA`, and dangerous `/A` actions (`/JavaScript`, `/Launch`, `/SubmitForm`, `/ImportData`, `/GoToR`, `/GoToE`), then calls `prune_objects()` + `renumber_objects()`.
5. **Double Main-Thread `PDFDocument.load` Eliminated:** Single-pass Turkish UTF-16BE `/Info` metadata extraction via `lopdf::decode_text_string` off the main thread inside `rust.worker.ts`.

---

## 2. Measured 3-Layer Benchmarks

### Layer A — Native Rust Criterion (`cargo bench -p ant-pdf-operations --bench pdf_ops_bench -- security_inspector`)

| Operation | 100 Pages (`27.2 KB`) | 500 Pages (`133.9 KB`) | 1,000 Pages (`269.1 KB`) |
|---|---:|---:|---:|
| `inspect_pdf_security` | **`524.50 µs`** (`86.45 MiB/s`) | **`5.13 ms`** (`44.33 MiB/s`) | **`11.31 ms`** (`40.65 MiB/s`) |
| `sanitize_pdf_security` | **`1.61 ms`** (`28.19 MiB/s`) | **`8.50 ms`** (`26.74 MiB/s`) | **`18.58 ms`** (`24.73 MiB/s`) |

### Layer B — Real Microsoft Edge `158.0.4370.45` Browser WASM Worker (`scripts/benchmark-hybrid-browser.mjs`)

| Scenario | Input (Objects) | TS `pdf-lib`+Regex Med / p95 | Rust WASM Direct Med / p95 | Rust WASM Worker Med / p95 (Xfer, LT) | Speedup (Worker vs TS) |
|---|---:|---:|---:|---:|---:|
| `inspect_100p` | `27.2 KB` (`208` objs) | `11.50 / 14.80 ms` | `0.85 / 2.90 ms` (`-92.6%`) | **`2.15 / 2.70 ms`** (`0.30 ms`, `0` LT) | **`-81.3%` (5.3×)** |
| `inspect_500p` | `133.9 KB` (`1,016` objs) | `64.85 / 69.50 ms` | `2.70 / 5.70 ms` (`-95.8%`) | **`5.10 / 7.50 ms`** (`0.35 ms`, `0` LT) | **`-92.1%` (12.7×)** |
| `inspect_1000p` | `269.1 KB` (`2,026` objs) | `122.05 / 130.80 ms` | `6.20 / 13.90 ms` (`-94.9%`) | **`6.60 / 8.80 ms`** (`0.30 ms`, `0` LT) | **`-94.6%` (18.5×)** |
| `sanitize_100p` | `27.2 KB` | `41.45 / 46.10 ms` | `2.40 / 4.00 ms` (`-94.2%`) | **`2.90 / 4.10 ms`** (`0.20 ms`, `0` LT) | **`-93.0%` (14.3×)** |
| `sanitize_500p` | `133.9 KB` | `215.35 / 224.70 ms` | `5.20 / 12.40 ms` (`-97.6%`) | **`5.00 / 15.70 ms`** (`0.25 ms`, `0` LT) | **`-97.7%` (43.1×)** |
| `sanitize_1000p` | `269.1 KB` | `424.90 / 441.50 ms` | `10.40 / 11.10 ms` (`-97.6%`) | **`12.70 / 19.10 ms`** (`0.40 ms`, `0` LT) | **`-97.0%` (33.5×)** |

> **Fair Comparison Note:** `TypeScriptPdfOperationsEngine.inspectSecurity` already eliminates the legacy double-parse bug (single `PDFDocument.load`), so the `5.3×–18.5×` Edge inspection speedup is measured against an optimized single-parse TypeScript baseline while simultaneously closing `/ObjStm`, `#XX`, and page-level `/AA`/`/Launch` blind spots.

---

## 3. Architecture, Dependencies & Verification Summary

- **Zero New External Crates:** Reused `lopdf 0.48.0` and `memchr` already locked in `rust/Cargo.lock` (`129` external / `135` total locked packages, `0` copyleft crates, `#![forbid(unsafe_code)]`).
- **WASM Footprint Delta:** `src/engines/wasm/pkg/ant_wasm_bg.wasm` = **`1,268.45 KiB` raw / `544.50 KiB` gzip** (`+11.60 KiB` raw / `+4.47 KiB` gzip over Candidate #04); Cold Init = **`16.9 ms` direct / `22.7 ms` Worker** (lazy-loaded on demand — `0 ms` startup penalty).
- **MV3 Packaging Size:** `12.32 MB` across Edge, Chrome, and Firefox (`+0.02 MB`).
- **Automated Verification (`scripts/verify-local.ps1` — Exit `0`, `1m 39s`):**
  - `cargo fmt --check` + `cargo clippy --workspace --all-targets -- -D warnings` (`0` warnings)
  - **`26 / 26` Rust tests** (including compressed `/ObjStm` JavaScript + `/Launch` + page `/AA` deep sanitization test and 128-case `proptest` fuzzing of `inspect_pdf_security` & `sanitize_pdf_security`)
  - **`90 / 90` Vitest tests** (`14` suites, including TS vs Rust/WASM `/ObjStm` evasion parity and `phase8-fuzz-and-packaging` malformed PDF rejection)
  - **`23 / 23` Live Microsoft Edge E2E checks** (`0` console errors, `0` CSP violations — verified asynchronous Security Inspector dialog rendering via Rust/WASM Worker)
  - **`0` npm production vulnerabilities** (`npm audit --omit=dev`), 20-cycle leak audit clean (`openHandles = 0`, `storedStreamBytes = 0`, `jsHeapMB = 89.3 MB`).
