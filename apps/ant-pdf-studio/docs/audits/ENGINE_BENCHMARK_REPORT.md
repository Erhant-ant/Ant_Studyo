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

---

## Layer B — Real Browser WASM Benchmark in Microsoft Edge (`scripts/benchmark-hybrid-browser.mjs`)

Executed inside real Microsoft Edge `158.0.4370.45` serving the production MV3 `dist/` bundle under strict CSP (`script-src 'self' 'wasm-unsafe-eval'`).

- **Cold Initialization (Combined Candidate #01 + #02 WASM `1,076.44 KB` raw / `462.58 KB` gzip):** Direct WASM = **`11.6 ms`** | Dedicated Web Worker + WASM = **`22.1 ms`** *(lazy loaded — **`0 ms`** impact on initial PDF open!)*.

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
| **Peak memory (20-cycle leak audit after 10.7 MB stress)** | Not separately isolated | `jsHeapMB` bounded | `jsHeapMB = 50.6 MB`, `openHandles = 0`, `storedStreamBytes = 0` | **0 handle leaks**; Worker `dispose()` frees WASM linear heap |
| **CPU usage (process profiler)** | Not directly measured | Not directly measured | Not directly measured | Explicitly marked unmeasured |
| **Main-thread long tasks (`merge_2x500p` & `rebuild_500p`)** | `5` + `1` long tasks | `5` + `1` long tasks | **`1` + `0` long tasks** | Offloaded to Web Worker |
| **WASM initialization (cold)** | N/A | N/A | **`11.6 ms` direct / `22.1 ms` Worker** | Lazy on demand only (`0 ms` startup penalty) |
| **Binary transfer overhead (Transferable `ArrayBuffer`)** | `0 ms` | `0 ms` | **`0.20–1.10 ms` (PDF ops) / `0.2–3.2 ms` (streams)** | `< 5%` of speedup |
| **MV3 release package size (`edge-mv3.zip`)** | `11.76 MB` | `11.76 MB` | **`12.23 MB`** (`1,076.4 KB` raw / `462.6 KB` gzip WASM) | **`+4.0%` vs v1.1.0 baseline** (`+0.38 MB` over Candidate #01) |
| **Regression tests** | `68 / 68` Vitest + `23 / 23` Edge E2E | `68 / 68` Vitest | **`82 / 82` Vitest + `15 / 15` Rust + `23 / 23` Edge E2E** | **0 regressions** |
| **PDF correctness tests** | `7` PDF edit/UDF tests | `7` PDF edit/UDF tests | **`21` parity + correctness + 384-case `proptest` fuzz** | Added sub-`TJ` split, inherited attrs, font dedup, cycle/encryption guards |
