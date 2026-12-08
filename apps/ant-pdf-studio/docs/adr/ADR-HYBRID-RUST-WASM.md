# ADR-007: Hybrid Rust + TypeScript + WebAssembly Architecture (`ADR-HYBRID-RUST-WASM`)

- **Status:** Accepted (Phase 2 & 3 Engineering Decision)
- **Date:** 2026-12-08
- **Supersedes:** None (extends `ADR-002-pdf-engine-strategy.md` and `ADR-005-edge-mv3-constraints-and-security.md`)

---

## 1. Context

Ant PDF Studio v1.1.0 is a production offline-first PDF viewer, in-place PDF content editor, UYAP `.udf` & DOCX authoring studio, offline TR+EN OCR workbench, and academic research platform running in Microsoft Edge/Chrome/Firefox MV3 and architected for future Tauri desktop builds.

Our Phase 0 audit (`docs/audits/HYBRID_ARCHITECTURE_BASELINE.md`) identified that CPU- and byte-intensive PDF content-stream parsing, graphics/text-state tracking, and safe operator rewriting (`src/core/pdf/pdfContentEditor.ts`) currently run synchronously on the browser main thread using Latin-1 JS string copies, lack full PDF text-state (`Tf`/`Tc`/`Tw`/`Tz`/`Ts`/`Tr`) and glyph-span tracking, and enforce no strict malformed-stream DoS limits.

Meanwhile, existing browser engines (**PDF.js** for rendering, **Tiptap/ProseMirror** for Word authoring, **Tesseract.js WASM** for offline OCR, **IndexedDB** for persistence, and **Web Crypto API** for ECDSA/AES-GCM) already perform well and must be preserved.

---

## 2. Decision

Adopt an **incremental, measurement-gated Hybrid Rust + TypeScript + WebAssembly architecture** with strict layering:

1. **Minimal Cargo Workspace (`rust/`):**
   Create ONLY crates with clear technical ownership (zero empty placeholder crates):
   - `crates/ant-core` — Platform-independent error types, strict security/DoS resource budgets, geometry/matrix primitives (`Mat6`, `BBox`), and common data structures. Zero browser or WASM dependencies (100% reusable by future Tauri native builds).
   - `crates/ant-pdf-content` — Platform-independent PDF content-stream tokenizer, operator parser, full graphics & text state machine (`q`/`Q`/`cm`/`BT`/`ET`/`Tm`/`Td`/`TD`/`TL`/`T*`/`Tf`/`Tc`/`Tw`/`Tz`/`Ts`/`Tr`/`Tj`/`TJ`/`'`/`"`), glyph-span estimator, safe non-overlapping byte-slice operator rewriter, and malformed-stream DoS guard.
   - `crates/ant-wasm` — Thin browser `wasm32-unknown-unknown` / `wasm-bindgen` binding layer exposing binary byte-slice entrypoints, session document/page stream handle registry (avoiding repeated full-stream serialization across calls), memory stats, and explicit disposal (`free_document`).
2. **TypeScript Engine Abstraction Layer (`src/engines/`):**
   - React UI components NEVER import WASM bindings directly.
   - `src/engines/contracts/pdfContentEngine.ts` defines the typed `PdfContentEngine` contract (initialization, capabilities, version, document handles, analyze/excise operations, cancellation, progress, error taxonomy, memory stats, disposal).
   - `src/engines/typescript/tsPdfContentEngine.ts` wraps the proven TypeScript engine cleanly as the baseline & diagnosable fallback.
   - `src/engines/wasm/wasmPdfContentEngine.ts` communicates with the dedicated Web Worker (`src/workers/rust.worker.ts`) via a typed protocol (`src/workers/protocol.ts`) and bounded priority scheduler (`src/workers/scheduler.ts`).
   - **Controlled Fallback Policy:** Every execution explicitly records `engineUsed: 'rust-wasm' | 'typescript'` and `fallbackReason?`. A partial/corrupted rewrite NEVER triggers fallback; fallback only occurs if WASM initialization fails or an explicit unrecoverable worker fault happens before any mutation, preserving the source bytes untouched and never double-applying an edit.
3. **Worker Concurrency & MV3 Security Compliance:**
   - **No `SharedArrayBuffer` / WASM Atomics:** Enabling `SharedArrayBuffer` requires `COOP: same-origin` + `COEP: require-corp`, which interferes with extension asset/blob interop and cross-browser MV3 packaging. Instead, single-threaded Rust/WASM runs inside an isolated Web Worker using **Transferable `ArrayBuffer`s** (`postMessage(msg, [buf])`) — keeping the main thread responsive while preserving the exact existing MV3 CSP (`script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`).
   - **Lazy WASM Loading:** The Rust/WASM worker initializes on demand (when entering PDF edit mode or invoking content-stream analysis), imposing **0 ms** penalty on initial PDF open / Time-to-First-Page.

---

## 3. Dependency & License Evaluation (Phase 3)

### Evaluated Rust Crates

| Crate | Native | `wasm32` | MV3 | License | Status / Decision | Rationale |
|---|---|---|---|---|---|---|
| `serde` + `serde_json` | Yes | Yes | Yes | MIT / Apache-2.0 | **Selected (Minimal)** | Typed metadata/edit-plan JSON only; **binary PDF stream bytes are passed directly as raw `&[u8]` / `Uint8Array`**, NEVER JSON-encoded or Base64-encoded! |
| `thiserror` | Yes | Yes | Yes | MIT / Apache-2.0 | **Selected** | Clean zero-overhead structured error enums across `ant-core` & `ant-pdf-content`. |
| `memchr` | Yes | Yes | Yes | Unlicense / MIT | **Selected** | SIMD-accelerated byte scanning (comments, delimiters, `EI` inline images) on native & WASM. |
| `smallvec` | Yes | Yes | Yes | MIT / Apache-2.0 | **Selected** | Stack-allocated small operand buffers (most PDF operators take `0..6` operands), eliminating heap churn during tokenization. |
| `wasm-bindgen` | N/A | Yes | Yes | MIT / Apache-2.0 | **Selected (`ant-wasm` only)** | Standard zero-overhead JS/WASM typed bridge with direct `&[u8]` / `Vec<u8>` linear-memory slices. |
| `criterion` | Yes | Dev-only | N/A | MIT / Apache-2.0 | **Selected (dev-dep)** | Statistical native Rust benchmarking (median, p95, throughput). |
| `proptest` | Yes | Dev-only | N/A | MIT / Apache-2.0 | **Selected (dev-dep)** | Property-based fuzz testing against malformed/adversarial byte streams. |
| `lopdf` | Yes | Partial | Yes | MIT | **Deferred (Queue #2)** | Not needed for Phase 7 content-stream engine (`pdf-lib` already owns PDF container save until Candidate #2); avoids premature bloat. |
| `flate2` / `miniz_oxide` | Yes | Yes | Yes | MIT / Apache-2.0 | **Deferred (Queue #2)** | Only needed when container-level FlateDecode moves into Rust in Candidate #2. |
| `quick-xml` / `zip` / `unicode-normalization` / `sha2` | Yes | Yes | Yes | MIT / Apache-2.0 | **Deferred (Queue #3–#6)** | Not used by Candidate #1; keep binary size minimal. |

### Evaluated Mature C/C++ PDF Engines (Reference Assessment)

| Engine | License | Binary Size (WASM) | Decision | Technical & Licensing Rationale |
|---|---|---|---|---|
| **MuPDF** | **AGPL-3.0** / Commercial | `~12–18 MB` WASM | **REJECTED** | AGPL copyleft conflicts with Ant PDF Studio's permissive MIT commercial-compatible distribution model. |
| **PDFium** | BSD-3-Clause / Apache-2.0 | `~10–15 MB` WASM | **DEFERRED (Optional Future Desktop / Phase 4+)** | Permissive license, strong rendering/editing, but massive WASM footprint (+15 MB over existing 11.7 MB extension) and complex Chromium/V8/Skia C++ build toolchain; unnecessary when PDF.js already renders cleanly and pure Rust handles content-stream editing in `< 150 KB` WASM. |
| **QPDF** | Apache-2.0 | `~3–5 MB` WASM (Emscripten) | **DEFERRED (Optional Native Companion)** | Excellent lossless structural optimizer/linearizer, ideal for future Tauri desktop native binary rather than Emscripten browser bundle. |

---

## 4. Release Profile & Panic Strategy Analysis

For `ant-wasm` (`wasm32-unknown-unknown` release builds):
- `opt-level = 3` vs `opt-level = "s"` will be **measured in Phase 12 benchmarks** before locking the final profile.
- `lto = "thin"` and `codegen-units = 1` balance binary size and cross-crate inlining without excessive local build times.
- **`panic = "abort"` (WASM release only, NOT workspace test profile):** On `wasm32-unknown-unknown`, unwinding tables bloat binary size with no JS catch recovery benefit. All untrusted parsing paths in `ant-core` and `ant-pdf-content` return `Result<T, AntError>` (zero `unwrap()`/`expect()` on input bytes), and `ant-wasm` runs inside a Web Worker where any fatal trap triggers worker error recovery, diagnostic telemetry, and clean state reset without crashing the React UI.
- **Zero `unsafe` Policy:** Both `ant-core` and `ant-pdf-content` enforce `#![forbid(unsafe_code)]`.

---

## 5. Consequences

- **Positive:** Pure Rust core (`ant-core`, `ant-pdf-content`) compiles identically on native `x86_64` (future Tauri desktop + Criterion benchmarks) and `wasm32-unknown-unknown` (Edge/Chrome/Firefox MV3 Web Worker), with tiny WASM footprint, strict DoS bounds, and zero license/CSP regressions.
- **Trade-Off:** Passing streams across JS ↔ Worker ↔ WASM incurs serialization/transfer overhead; therefore every migrated operation MUST pass the **Engine Acceptance Policy** (real browser WASM benchmark demonstrating net benefit after transfer overhead).
