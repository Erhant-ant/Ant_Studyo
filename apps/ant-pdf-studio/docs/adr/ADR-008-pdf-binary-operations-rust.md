# ADR-008: Rust/WASM PDF Object & Binary Operations Engine (`ant-pdf-operations`)

- **Status:** Accepted & Verified (Candidate #02 — Section 20 Benchmark Gate Passed)
- **Date:** 2026-12-08
- **Extends:** `ADR-HYBRID-RUST-WASM.md` (ADR-007)

---

## 1. Context

Following the verified success of Migration Candidate #01 (`ant-pdf-content`, achieving `-69.8%` to `-85.7%` latency reduction in Microsoft Edge WASM with `0` regressions), the next highest-impact CPU and memory bottleneck identified in `HYBRID_ARCHITECTURE_BASELINE.md` is container-level PDF binary manipulation (`src/core/pdf/pdfTools.ts` and `src/core/pdf/pdfAdvancedPages.ts`):
- `mergePdfs` (no cross-document resource deduplication in `pdf-lib`; synchronous main-thread execution),
- `extractPdfPages` & `splitOddAndEvenPages` (`269.3 ms` main-thread block on 1,000-page PDFs in Phase 0),
- `rebuildPdfFromPagePlan` (reorder, delete, duplicate, rotate, blank page insertion),
- Stream compression (`FlateDecode`), orphan pruning, and SHA-256 content-addressed resource deduplication (`optimizePdf`).

---

## 2. Decision

1. **Add Platform-Independent Crate `rust/crates/ant-pdf-operations` (`#![forbid(unsafe_code)]`):**
   - Uses **`lopdf 0.48.0`** with `default-features = false` (MIT license, `#![forbid(unsafe_code)]`, pure-Rust `flate2`/`miniz_oxide` + `sha2`, zero `rayon`/`tokio`/`chrono` bloat, built-in `LoadOptions::max_decompressed_size` decompression-bomb guard).
   - Enables `lopdf/wasm_js` strictly inside `rust/crates/ant-wasm` for `wasm32-unknown-unknown` target compatibility.
   - Implements cycle-safe `/Pages` tree traversal, inherited attribute materialization (`/MediaBox`, `/CropBox`, `/Resources`, `/Rotate`), isolated reachable-subgraph copying, content-addressed SHA-256 resource deduplication (excluding `/Page -> /Contents` streams for per-page edit safety), selective `FlateDecode` stream compression, and strict DoS resource budgets in `ant-core::EngineLimits`.
2. **Reuse Single Dedicated Web Worker (`src/workers/rust.worker.ts`) with Packed Binary Transfers:**
   - Multi-PDF merge packs input buffers into a single Transferable `ArrayBuffer` + `Uint32Array` byte-length table (zero Base64, zero JSON byte arrays, zero extra Worker startup overhead).
   - Output PDF bytes return as raw `Uint8Array` transferred via `ArrayBuffer` ownership transfer.
3. **Strict Engine Abstraction & Section 9 Controlled Fallback (`src/engines/operationsRegistry.ts`):**
   - Defines `PdfOperationsEngine` contract with `TypeScriptPdfOperationsEngine` (`pdf-lib`) and `WasmPdfOperationsEngine` (Rust/WASM Worker + direct Node/Vitest adapter).
   - Every result carries `engineUsed: 'rust-wasm' | 'typescript'`, `fallbackReason?`, latency, transfer overhead, and byte/dedup telemetry.
   - Security rejections (`EncryptedPdf`, `InputTooLarge`, `InvalidPageSelection`, `CANCELLED`) NEVER trigger fallback; only recoverable WASM initialization or Worker transport failures before document mutation invoke clean single-pass fallback to `pdf-lib`.
4. **Measurement-Gated Acceptance (Section 20):**
   - All 4 operations will be benchmarked across Native Criterion, Real Microsoft Edge Browser WASM, and End-to-End workloads (10p–1,000p + bilingual embedded-font merge/optimize), plus WASM binary size delta.
   - Any operation that fails correctness parity or exhibits net slowdown in Browser WASM will remain routed to TypeScript (`pdf-lib`) by default and be documented transparently.

---

## 3. Consequences

- **Positive:** Offloads large multi-hundred-page PDF merge/split/reorder/optimize off the browser main thread (eliminating UI jank/Long Tasks), dramatically shrinks merged PDF sizes via font/image deduplication, and keeps 100% of core logic reusable in future native Tauri builds.
- **Trade-Off:** Adding `lopdf` increases `ant_wasm_bg.wasm` from `187.27 KB` (`85.37 KB` gzip) to **`1,076.44 KB` (`462.58 KB` gzip)** (`+0.38 MB` / `+3.2%` on the `12.23 MB` MV3 ZIP), loaded strictly lazily inside the Web Worker (`0 ms` initial PDF open impact; `22.1 ms` cold worker init). In exchange, real Microsoft Edge Browser WASM benchmarks achieved **10×–62× latency reduction** (`-90.2%` to `-98.4%`) on 100–1,000-page merge/extract/reorder workloads and **`-49.6%` smaller output binaries** on embedded-font merges via SHA-256 resource deduplication.
