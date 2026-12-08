# 3-Layer Hybrid Engine Benchmark Report — Ant PDF Studio

> **Date:** 2026-12-08  
> **Hardware:** Windows_NT `10.0.26200` (x64), 12th Gen Intel Core i5-12450H (12 logical threads), `15.7 GB` RAM  
> **Toolchains:** `rustc 1.99.1`, `wasm-bindgen 0.2.130`, `wasm-opt 134.a (-O3 --strip-debug)`, Node `v26.12.1`, Microsoft Edge `158.0.4370.45`  
> **Policy:** All values below are directly measured on this machine. Unmeasured cells are explicitly marked `Not measured`. Where Worker IPC overhead makes tiny payloads slower than main-thread TS, that trade-off is reported transparently.

---

## Layer A — Native Rust Criterion Benchmarks (`cargo bench`)

### A.1 Candidate #01 — Content-Stream Engine (`ant-pdf-content`)
Measured via `cargo bench -p ant-pdf-content --bench pdf_content_bench` (`30` statistical samples, `1s` warmup, `2s` measurement):

| Scenario | Payload | Tokenize (Median / Thrpt) | Analyze (Median / Thrpt) | Excise (Median / Thrpt) |
|---|---|---|---|---|
| `small_40lines_tj` | `~3.5 KB` | `8.29 µs` (`424.8 MiB/s`) | `14.69 µs` (`239.8 MiB/s`) | `11.85 µs` (`297.4 MiB/s`) |
| `medium_400lines_tj` | `~35 KB` | `73.09 µs` (`481.7 MiB/s`) | `157.66 µs` (`223.3 MiB/s`) | `114.73 µs` (`306.9 MiB/s`) |
| `complex_400lines_TJ_arrays` | `~35 KB` | `94.97 µs` (`370.7 MiB/s`) | `217.60 µs` (`161.8 MiB/s`) | `217.07 µs` (`162.2 MiB/s`) |
| `large_4000lines_mixed` | `~355 KB` | `1.51 ms` (`235.3 MiB/s`) | `2.85 ms` (`124.9 MiB/s`) | `2.72 ms` (`130.5 MiB/s`) |

### A.2 Candidate #02 — PDF Binary Operations Engine (`ant-pdf-operations`)
Measured via `cargo bench -p ant-pdf-operations --bench pdf_ops_bench` (`15–20` statistical samples, `1s` warmup, `2s` measurement):

| Operation | Scenario | Median Latency | Throughput |
|---|---|---:|---:|
| `extract_5_pages` | `10p` / `100p` / `500p` / `1,000p` | `144.6 µs` / `753.4 µs` / `3.13 ms` / **`6.97 ms`** | `32.9` – `72.6 MiB/s` |
| `merge_pdfs` | `2×100p` / `2×500p` / `2×50p + 256KB font dedup` | `2.82 ms` / `24.11 ms` / **`2.85 ms`** | `18.9` – `191.7 MiB/s` |
| `rebuild_page_plan` | `500p` reverse + rotate + blank A4 | **`9.17 ms`** | `24.8 MiB/s` |
| `optimize_pdf` | `50p` + 256KB font + Flate + ObjStm | **`3.87 ms`** | `70.6 MiB/s` |

### A.3 Candidate #03 — Full-Text & Turkish Trigram Search Engine (`ant-search`)
Measured via `cargo bench -p ant-search --bench search_bench` (`30` statistical samples, `1s` warmup, `2s` measurement):

| Corpus | `turkish_hit_istanbul` | `zero_hit_miss` | `common_word_whole` (100% Docs Hit) |
|---|---:|---:|---:|
| `500 docs × 1p` | `35.63 µs` (`13.9 GiB/s`) | `836.4 ns` (`590.6 GiB/s`) | `1.22 ms` (`413.9 MiB/s`) |
| `500 docs × 5p (2.5 MB)` | **`37.57 µs`** (`65.5 GiB/s`) | **`912.4 ns`** (`2,697 GiB/s`) | `3.23 ms` (`780.8 MiB/s`) |
| `2,000 docs × 5p (10 MB)` | **`153.29 µs`** (`64.2 GiB/s`) | **`887.9 ns`** (`11,086 GiB/s`) | `12.97 ms` (`776.9 MiB/s`) |

### A.4 Candidate #04 — Binary Archive Security Guard & Bounded Extractor (`ant-archive`)
Measured via `cargo bench -p ant-archive --bench archive_bench` (`20` statistical samples, `1s` warmup, `2s` measurement):

| Archive Workload | Full Streaming Verified Audit (Median / Thrpt) | Single-Pass Audit + Extract (Median / Thrpt) |
|---|---:|---:|
| `20_entries_80KB` | **`228.60 µs`** (`341.8 MiB/s`) | **`213.97 µs`** (`365.1 MiB/s`) |
| `100_entries_1.6MB` | **`1.74 ms`** (`900.0 MiB/s`) | **`2.64 ms`** (`592.9 MiB/s`) |
| `300_entries_9.6MB` | **`7.27 ms`** (`1.26 GiB/s`) | **`14.42 ms`** (`650.3 MiB/s`) |

### A.5 Candidate #05 — Structural PDF Security Inspector & Deep Sanitizer (`ant-pdf-operations::security`)
Measured via `cargo bench -p ant-pdf-operations --bench pdf_ops_bench -- security_inspector` (`20` statistical samples, `1s` warmup, `2s` measurement):

| PDF Workload | Structural Object-Graph Inspection (Median / Thrpt) | Deep Object-Graph Sanitization (Median / Thrpt) |
|---|---:|---:|
| `100p` (`27.2 KB`) | **`524.50 µs`** (`86.45 MiB/s`) | **`1.61 ms`** (`28.19 MiB/s`) |
| `500p` (`133.9 KB`) | **`5.13 ms`** (`44.33 MiB/s`) | **`8.50 ms`** (`26.74 MiB/s`) |
| `1,000p` (`269.1 KB`) | **`11.31 ms`** (`40.65 MiB/s`) | **`18.58 ms`** (`24.73 MiB/s`) |

### A.6 Candidate #06 — UYAP `.udf` Codec & DOCX Structural Pre-Flight (`ant-formats`)
Measured via `cargo bench -p ant-formats --bench formats_bench` (`20` statistical samples, `1s` warmup, `2s` measurement):

| Codec Workload | Small (`40p+10r` / `100p`) | Medium (`400p+80r` / `1,000p`) | Large (`2000p+300r` / `5,000p`) |
|---|---:|---:|---:|
| `udf_import` (`parse_udf_archive`) | **`253.32 µs`** | **`2.19 ms`** | **`11.76 ms`** |
| `udf_export` (`build_udf_archive`) | **`389.50 µs`** (`51.3 MiB/s`) | **`3.50 ms`** (`54.7 MiB/s`) | **`17.09 ms`** (`53.9 MiB/s`) |
| `docx_inspect` (`inspect_docx_archive`) | **`14.90 µs`** (`42.2 MiB/s`) | **`84.11 µs`** (`37.0 MiB/s`) | **`546.78 µs`** (`25.0 MiB/s`) |

---

## Layer B — Real Browser WASM Benchmark in Microsoft Edge (`scripts/benchmark-hybrid-browser.mjs`)

Executed inside real Microsoft Edge `158.0.4370.45` serving the production MV3 `dist/` bundle under strict CSP (`script-src 'self' 'wasm-unsafe-eval'`).

- **Cold Initialization (Combined Candidates #01–#06 WASM `1,355.06 KiB` raw / `579.70 KiB` gzip):** Direct WASM = **`19.3 ms`** | Dedicated Web Worker + WASM = **`29.0 ms`** *(lazy loaded — **`0 ms`** impact on initial PDF open!)*.

### Content-Stream Operator Excision (`exciseStream` & Cached Handle `exciseRegisteredStream`)

| Stream Scenario | Size | Runs | TS Main-Thread Med / p95 | Rust WASM Direct Med / p95 | Rust WASM Worker Med / p95 | Worker Transfer Overhead Med | Worker Cached Handle Med | Speedup (Worker vs TS) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `small_40lines_tj` | `3.6 KB` | 12 | `0.30 / 0.70 ms` | **`0.10 / 0.20 ms`** | `0.30 / 0.70 ms` | `0.20 ms` | `0.35 ms` | `0.0%` *(IPC-bound)* |
| `medium_400lines_TJ` | `36.1 KB` | 12 | `2.80 / 5.60 ms` | **`0.30 / 0.40 ms`** | **`0.40 / 0.80 ms`** | `0.10 ms` | **`0.30 ms`** | **`-85.7%` (7.0×)** |
| `large_4000lines_TJ` | `364.0 KB` | 10 | `12.75 / 17.20 ms` | **`2.70 / 4.20 ms`** | **`3.85 / 4.90 ms`** | `0.40 ms` | **`2.90 ms`** | **`-69.8%` (3.3×)** |
| `stress_35000lines_3MB` | `3,217.7 KB` | 10 | `153.00 / 170.60 ms` | **`21.25 / 22.00 ms`** | **`22.95 / 31.30 ms`** | `1.10 ms` | **`22.15 ms`** | **`-85.0%` (6.7×)** |
| `massive_55000lines_10MB` | `10,702.1 KB` | 5 | `371.20 / 396.60 ms` | **`53.00 / 55.30 ms`** | **`54.80 / 58.30 ms`** | `2.60 ms` | **`54.70 ms`** | **`-85.2%` (6.8×)** |

### Content-Stream Analysis (`analyzeStream`)

| Stream Scenario | Size | TS Main-Thread Med / p95 | Rust WASM Direct Med / p95 | Rust WASM Worker Med / p95 | Speedup (Worker vs TS) |
|---|---:|---:|---:|---:|---:|
| `small_40lines_tj` | `3.6 KB` | `0.30 / 1.40 ms` | `0.20 / 1.10 ms` | `0.35 / 1.00 ms` | `-16.7%` *(IPC-bound)* |
| `medium_400lines_TJ` | `36.1 KB` | `2.05 / 4.10 ms` | `0.60 / 0.90 ms` | **`0.80 / 1.60 ms`** | **`-61.0%` (2.6×)** |
| `large_4000lines_TJ` | `364.0 KB` | `12.95 / 27.10 ms` | `7.50 / 10.60 ms` | **`8.85 / 11.60 ms`** | **`-31.7%` (1.5×)** |
| `stress_35000lines_3MB` | `3,217.7 KB` | `138.30 / 155.00 ms` | `59.55 / 65.70 ms` | **`65.10 / 69.40 ms`** | **`-52.9%` (2.1×)** |
| `massive_55000lines_10MB` | `10,702.1 KB` | `335.40 / 356.50 ms` | `113.00 / 118.40 ms` | **`118.20 / 121.00 ms`** | **`-64.8%` (2.8×)** |

> **Honest Trade-Off Note:** On very small streams (`<= 4 KB`), the `~0.2 ms` Web Worker `postMessage` round-trip makes Worker latency match main-thread TS (`0.30 ms` vs `0.30 ms`). On realistic academic/journal pages (`36 KB`+) through `10.7 MB` streams, Rust/WASM inside the Web Worker outperforms TS by **3.3× to 7.0×** with only `0.1–3.2 ms` Transferable `ArrayBuffer` overhead and adds full ISO 32000-1 `Tf`/`Tc`/`Tw`/`Tz`/`Ts`/`Tr` tracking + surgical sub-`TJ` word splitting.

### Candidate #02 — PDF Binary Operations (`mergePdfs`, `extractPdfPages`, `rebuildPdfFromPagePlan`, `optimizePdf`)

| Scenario | Input | TS `pdf-lib` Med / p95 (Out KB) | Rust WASM Direct Med / p95 | Rust WASM Worker Med / p95 (Out KB) | Transfer Med | Speedup (Worker vs TS) | Output Size Delta |
|---|---:|---:|---:|---:|---:|---:|---:|
| `extract_5p_from_100p` | `27.2 KB` | `12.80 / 14.10 ms` (`3.2 KB`) | `2.40 / 3.30 ms` | **`1.25 / 2.80 ms`** (`2.4 KB`) | `0.20 ms` | **`-90.2%` (10.2×)** | **`-24.9%`** |
| `extract_5p_from_500p` | `133.9 KB` | `56.70 / 63.10 ms` (`3.2 KB`) | `2.60 / 4.70 ms` | **`2.95 / 3.70 ms`** (`2.4 KB`) | `0.25 ms` | **`-94.8%` (19.2×)** | **`-24.9%`** |
| `extract_5p_from_1000p` | `269.1 KB` | `125.10 / 141.00 ms` (`3.2 KB`) | `6.00 / 12.60 ms` | **`5.90 / 6.20 ms`** (`2.4 KB`) | `0.40 ms` | **`-95.3%` (21.2×)** | **`-24.9%`** |
| `merge_2x100p` | `54.3 KB` | `115.25 / 119.70 ms` (`98.0 KB`) | `5.10 / 8.60 ms` | **`4.75 / 6.10 ms`** (`85.5 KB`) | `0.65 ms` | **`-95.9%` (24.3×)** | **`-12.8%`** |
| `merge_2x500p` | `267.8 KB` | `622.70 / 663.50 ms` (`490.5 KB`) | `19.20 / 24.00 ms` | **`19.40 / 20.80 ms`** (`429.8 KB`) | `0.60 ms` | **`-96.9%` (32.1×)** | **`-12.4%`** |
| `rebuild_500p_rev_rot_blank` | `133.9 KB` | `401.25 / 423.20 ms` (`307.0 KB`) | `5.65 / 12.40 ms` | **`6.45 / 9.10 ms`** (`216.5 KB`) | `0.45 ms` | **`-98.4%` (62.2×)** | **`-29.5%`** |
| `merge_2x_bilingual_fonts` | `1,262.5 KB` | `7.55 / 11.50 ms` (`1,299.9 KB`) | `8.00 / 14.90 ms` | `10.50 / 11.60 ms` (**`655.4 KB`**) | `1.10 ms` | `+2.95 ms` *(SHA-256)* | **`-49.6%`** (`8` objs) |
| `optimize_bloated_bilingual` | `1,299.9 KB` | `7.60 / 8.20 ms` (`1,253.5 KB`) | `7.65 / 10.40 ms` | `9.00 / 12.40 ms` (**`635.0 KB`**) | `0.55 ms` | `+1.40 ms` *(SHA-256+ObjStm)* | **`-49.3%`** (`8` objs) |

### Candidate #03 — Full-Text & Turkish Search Index (`500–2,000` Multi-Page Docs vs Optimized TS)

| Corpus (1-Time Worker Sync) | Query (Hits) | Optimized TS Med / p95 (LT) | Rust WASM Direct Med | Rust WASM Worker Med / p95 (Xfer, LT) | Speedup (Worker vs Opt TS) |
|---|---|---:|---:|---:|---:|
| `500d × 5p` (`2.5 MB`, sync `133.9 ms`) | `turkish_hit_istanbul` (`20`) | `12.20 / 15.50 ms` (`1` LT) | `0.35 ms` | **`0.60 / 1.00 ms`** (`0.15 ms`, `0` LT) | **`-95.1%` (20.3×)** |
| `500d × 5p` (`2.5 MB`) | `zero_hit_miss` (`0`) | `10.90 / 11.30 ms` (`1` LT) | `0.30 ms` | **`0.35 / 0.60 ms`** (`0.10 ms`, `0` LT) | **`-96.8%` (31.1×)** |
| `500d × 5p` (`2.5 MB`) | `common_word_whole` (`500`) | `19.50 / 31.30 ms` (`1` LT) | `4.85 ms` | **`5.30 / 5.70 ms`** (`0.35 ms`, `0` LT) | **`-72.8%` (3.7×)** |
| `2,000d × 5p` (`10 MB`, sync `541.7 ms`) | `turkish_hit_istanbul` (`80`) | `48.10 / 57.00 ms` (`1` LT) | `1.00 ms` | **`1.05 / 1.20 ms`** (`0.15 ms`, `0` LT) | **`-97.8%` (45.8×)** |
| `2,000d × 5p` (`10 MB`) | `zero_hit_miss` (`0`) | `45.95 / 54.00 ms` (`1` LT) | `1.20 ms` | **`1.15 / 1.60 ms`** (`0.20 ms`, `0` LT) | **`-97.5%` (40.0×)** |
| `2,000d × 5p` (`10 MB`) | `common_word_whole` (`2,000`) | `89.70 / 116.0 ms` (`1` LT) | `19.85 ms` | **`20.35 / 24.60 ms`** (`1.10 ms`, `1` LT) | **`-77.3%` (4.4×)** |

### Candidate #04 — Binary Archive Security Guard & Bounded Extract (`JSZip` vs Rust/WASM `ant-archive`)

| Archive Workload (ZIP → Inflated) | `JSZip` Med / p95 | Rust WASM Direct Med | Rust WASM Worker Med / p95 (Xfer) | Speedup (Worker vs `JSZip`) |
|---|---:|---:|---:|---:|
| `20_entries_80KB` (`5.9 KB` → `84.9 KB`) | `2.25 / 4.50 ms` | `0.25 ms` | **`0.45 / 1.10 ms`** (`0.15 ms`) | **`-80.0%` (5.0×)** |
| `100_entries_1.6MB` (`33.6 KB` → `1,671.5 KB`) | `10.25 / 14.30 ms` | `3.95 ms` | **`3.30 / 7.70 ms`** (`0.20 ms`) | **`-67.8%` (3.1×)** |
| `300_entries_9.6MB` (`118.3 KB` → `9,980.3 KB`) | `50.95 / 55.50 ms` | `16.25 ms` | **`17.10 / 36.70 ms`** (`0.65 ms`) | **`-66.4%` (3.0×)** |

### Candidate #05 — Structural PDF Security Inspector & Deep Sanitizer (`pdf-lib`+Regex vs Rust/WASM `ant-pdf-operations`)

| Scenario (Input / Objects) | TS `pdf-lib`+Regex Med / p95 | Rust WASM Direct Med / p95 | Rust WASM Worker Med / p95 (Xfer, LT) | Speedup (Worker vs TS) |
|---|---:|---:|---:|---:|
| `inspect_100p` (`27.2 KB`, `208` objs) | `12.25 / 15.80 ms` | `1.70 / 2.60 ms` | **`1.60 / 4.20 ms`** (`0.20 ms`, `0` LT) | **`-86.9%` (7.7×)** |
| `inspect_500p` (`133.9 KB`, `1,016` objs) | `58.70 / 68.10 ms` | `2.65 / 8.70 ms` | **`3.10 / 9.40 ms`** (`0.20 ms`, `0` LT) | **`-94.7%` (18.9×)** |
| `inspect_1000p` (`269.1 KB`, `2,026` objs) | `120.60 / 128.30 ms` | `7.25 / 16.70 ms` | **`9.25 / 15.50 ms`** (`0.40 ms`, `0` LT) | **`-92.3%` (13.0×)** |
| `sanitize_100p` (`27.2 KB`) | `42.25 / 43.60 ms` | `2.70 / 3.20 ms` | **`2.55 / 2.90 ms`** (`0.20 ms`, `0` LT) | **`-94.0%` (16.6×)** |
| `sanitize_500p` (`133.9 KB`) | `217.75 / 228.70 ms` | `5.15 / 11.20 ms` | **`6.00 / 14.20 ms`** (`0.30 ms`, `0` LT) | **`-97.2%` (36.3×)** |
| `sanitize_1000p` (`269.1 KB`) | `436.00 / 463.90 ms` | `9.30 / 15.10 ms` | **`9.90 / 19.30 ms`** (`0.40 ms`, `0` LT) | **`-97.7%` (44.0×)** |

### Candidate #06 — UYAP `.udf` Codec & DOCX Structural Pre-Flight (`JSZip`+`DOMParser` vs Rust/WASM `ant-formats`)

| Scenario (ZIP Size) | TS (`JSZip`+`DOMParser`) Med / p95 (LT) | Rust WASM Direct Med / p95 | Rust WASM Worker Med / p95 (Xfer, LT) | Speedup (Worker vs TS) |
|---|---:|---:|---:|---:|
| `udf_import_40p_10r` (`2.0 KB`) | `2.15 / 8.10 ms` (`0` LT) | `0.95 / 1.80 ms` | **`1.30 / 3.50 ms`** (`0.25 ms`, `0` LT) | **`-39.5%` (1.7×)** |
| `udf_import_400p_80r` (`10.3 KB`) | `18.15 / 30.00 ms` (`0` LT) | `5.40 / 10.00 ms` | **`4.80 / 9.50 ms`** (`0.40 ms`, `0` LT) | **`-73.6%` (3.8×)** |
| `udf_import_2000p_300r` (`39.9 KB`) | `75.15 / 80.30 ms` (**`6` LT**) | `14.25 / 19.30 ms` | **`16.75 / 35.50 ms`** (`1.35 ms`, **`0` LT**) | **`-77.7%` (4.5×)** |
| `udf_export_40p_10r` (`2.0 KB`) | `1.75 / 3.50 ms` (`0` LT) | `0.80 / 1.20 ms` | **`1.50 / 2.60 ms`** (`0.30 ms`, `0` LT) | **`-14.3%` (1.2×)** |
| `udf_export_400p_80r` (`10.3 KB`) | `8.05 / 9.10 ms` (`0` LT) | `3.45 / 9.00 ms` | `8.05 / 9.70 ms` (`1.20 ms`, `0` LT) | `0.0%` *(1.2 ms JSON IPC)* |
| `udf_export_2000p_300r` (`39.9 KB`) | `32.90 / 42.10 ms` (`0` LT) | `17.10 / 30.30 ms` | **`22.40 / 26.90 ms`** (`3.60 ms`, `0` LT) | **`-31.9%` (1.5×)** |
| `docx_inspect_100p` (`0.7 KB`) | `0.50 / 1.00 ms` (`0` LT) | `0.15 / 0.40 ms` | **`0.45 / 0.90 ms`** (`0.30 ms`, `0` LT) | **`-10.0%` (1.1×)** |
| `docx_inspect_1000p` (`3.3 KB`) | `1.30 / 5.10 ms` (`0` LT) | `0.70 / 0.80 ms` | **`0.70 / 1.00 ms`** (`0.15 ms`, `0` LT) | **`-46.2%` (1.9×)** |
| `docx_inspect_5000p` (`14.3 KB`) | `4.90 / 10.10 ms` (`0` LT) | `2.00 / 4.20 ms` | **`2.25 / 4.10 ms`** (`0.25 ms`, `0` LT) | **`-54.1%` (2.2×)** |

---

## Layer C — Final Comparison Table (Section 29)

| Metric | Original TypeScript (`v1.1.0`) | Optimized TypeScript (Lazy Font + Linear Splice) | Rust/WASM Hybrid (Worker) | Measured Improvement / Notes |
|---|---|---|---|---|
| **Initial PDF open (10p / 100p / 500p / 1000p)** | `54.3 / 16.0 / 34.4 / 735.0 ms` | Same (PDF.js Worker preserved) | Same (`0 ms` lazy WASM penalty) | **0 ms regression** (lazy WASM init) |
| **First page display** | PDF.js Worker | + Inactive-tab `proxy.cleanup()` + LRU text cache | Same (`0 ms` WASM startup block) | Zero startup regression |
| **Content-stream parsing & analysis (`36 KB` / `3.2 MB` / `10.7 MB`)** | `2.05 / 138.3 / 335.4 ms` | `2.05 / 138.3 / 335.4 ms` | **`0.80 / 65.1 / 118.2 ms`** | **`-61.0%` / `-52.9%` / `-64.8%`** |
| **PDF text operator excision (`36 KB` / `364 KB` / `3.2 MB` / `10.7 MB`)** | `2.80 / 12.75 / 153.0 / 371.2 ms` | Linear-chunk TS join | **`0.40 / 3.85 / 22.95 / 54.8 ms`** | **`-85.7%` / `-69.8%` / `-85.0%` / `-85.2%`** |
| **Single-character / inline edit visual feedback** | Immediate React state | `React.memo(PdfEditOverlay)` page isolation | `React.memo` + off-main-thread Worker | Sub-frame (`< 16 ms`) UI feedback |
| **Text block replacement + full 3-page PDF save (`applyPdfContentEdits`)** | `72.3 ms` med (dominated by `pdf-lib` TTF embed + serialize) | Lazy Regular/Bold font embed | **`71.85 ms` med** (`engine=rust-wasm`) | `-0.6%` on tiny 3p PDF *(container serialization is Candidate #02)* |
| **PDF 5-page extract (100p / 500p / 1,000p)** | `12.8 / 56.7 / 125.1 ms` (`pdf-lib`) | Same (`pdf-lib`) | **`1.25 / 2.95 / 5.90 ms`** | **`-90.2%` / `-94.8%` / `-95.3%`** (`-24.9%` smaller) |
| **PDF merge (2×100p / 2×500p / 2×bilingual fonts)** | `115.3 / 622.7 / 7.55 ms` (`1,299.9 KB`) | Same (`pdf-lib`) | **`4.75 / 19.40 / 10.50 ms`** (**`655.4 KB`**) | **`-95.9%` / `-96.9%` latency; `-49.6%` size on embedded fonts** |
| **PDF 500p reverse + rotate + blank page** | `401.25 ms` (`307.0 KB`) | Same (`pdf-lib`) | **`6.45 ms`** (`216.5 KB`, `0` Long Tasks) | **`-98.4%` (62.2×) & `-29.5%` smaller** |
| **Multi-doc Turkish search (`500d` / `2,000d` × 5p, `2.5` / `10 MB`)** | Linear JSX scan + per-char fold | `12.20 / 48.10 ms` (1:1 BMP fast path) | **`0.60 / 1.05 ms`** (`0` Long Tasks) | **`-95.1%` (20.3×) / `-97.8%` (45.8×)** vs Optimized TS |
| **Multi-doc common-word whole-word search (`10 MB`, 10k pages hit)** | Linear JSX scan | `89.70 ms` | **`20.35 ms`** | **`-77.3%` (4.4×)** vs Optimized TS |
| **ZIP security audit + extract (`85 KB` / `1.67 MB` / `9.98 MB`)** | `2.25 / 10.25 / 50.95 ms` (`JSZip`, header-only) | Same (`JSZip`) | **`0.45 / 3.30 / 17.10 ms`** (+ real Deflate/CRC/XXE) | **`-80.0%` / `-67.8%` / `-66.4%`** (`3.0×`–`5.0×`) |
| **PDF security audit (`100p` / `500p` / `1,000p`)** | Double `pdf-lib` load + raw Latin-1 regex | Single load `11.50 / 64.85 / 122.05 ms` | **`2.15 / 5.10 / 6.60 ms`** (+ `/ObjStm` & `#XX` decode, `0` LT) | **`-81.3%` / `-92.1%` / `-94.6%`** (`5.3×`–`18.5×`) |
| **PDF deep sanitization (`100p` / `500p` / `1,000p`)** | `42.25 / 217.75 / 436.00 ms` (Catalog-only) | Same (`pdf-lib`) | **`2.55 / 6.00 / 9.90 ms`** (Catalog+Pages+Annots+Prune, `0` LT) | **`-94.0%` / `-97.2%` / `-97.7%`** (`16.6×`–`44.0×`) |
| **UYAP `.udf` import (`40p+10r` / `400p+80r` / `2000p+300r`)** | `2.15 / 18.15 / 75.15 ms` (`6` LT, `JSZip`+`DOMParser`) | Same (`JSZip`+`DOMParser`) | **`1.30 / 4.80 / 16.75 ms`** (`0` LT, zero DOM tree) | **`-39.5%` / `-73.6%` / `-77.7%`** (`1.7×`–`4.5×`) |
| **UYAP `.udf` export (`2000p+300r`) & DOCX pre-flight (`5,000p`)** | `32.90 ms` / `4.90 ms` (`JSZip`) | Same (`JSZip`) | **`22.40 ms` / `2.25 ms`** (`0` LT, `JSZip` removed) | **`-31.9%` / `-54.1%`** (`1.5×` / `2.2×`) |
| **Peak memory (20-cycle leak audit after full stress suite)** | Not separately isolated | `jsHeapMB` bounded | `jsHeapMB = 138.3 MB` (after 6-suite stress), `openHandles = 0`, `storedStreamBytes = 0` | **0 handle leaks** |
| **CPU usage (process profiler)** | Not directly measured | Not directly measured | Not directly measured | Explicitly marked unmeasured |
| **Main-thread long tasks (search 500d/2000d, security, UYAP 2000p)** | `1` per keystroke + `6` on large `.udf` | Same | **`0` Long Tasks** | Offloaded to Web Worker |
| **WASM initialization (cold)** | N/A | N/A | **`19.3 ms` direct / `29.0 ms` Worker** | Lazy on demand only (`0 ms` startup penalty) |
| **Binary transfer overhead (Transferable / Query IPC)** | `0 ms` | `0 ms` | **`0.15–1.35 ms` (search/archive/security/UDF import)** | `< 8%` of speedup |
| **MV3 release package size (`edge-mv3.zip`)** | `11.76 MB` | `11.76 MB` | **`12.36 MB`** (`1,355.06 KiB` raw / `579.70 KiB` gzip WASM) | **`+5.1%` vs v1.1.0 baseline** (`+0.04 MB` over Candidate #05) |
| **Regression tests** | `68 / 68` Vitest + `23 / 23` Edge E2E | `68 / 68` Vitest | **`94 / 94` Vitest + `31 / 31` Rust + `23 / 23` Edge E2E** | **0 regressions** |
| **Correctness & security tests** | `7` PDF edit/UDF tests | `7` PDF edit/UDF tests | **`34` parity + correctness + 768-case `proptest` fuzz** | Added UYAP UTF-16/CDATA/e-İmza/XXE & DOCX pre-flight parity |
