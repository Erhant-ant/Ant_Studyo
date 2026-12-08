# Migration Candidate #06 Evaluation — Memory-Intensive Format Codecs (`udfCodec.ts` & `docxCodec.ts`)

> **Date:** 2026-12-08  
> **Target Modules:** `src/core/formats/udfCodec.ts` (Turkish Ministry of Justice UYAP `.udf`), `src/core/docx/docxCodec.ts` (OOXML `.docx`)  
> **Scope Policy (Sections 3, 4 & 20):** Zero new external Rust crates, `#![forbid(unsafe_code)]`, zero regressions on Tiptap/Word/UYAP fidelity, zero premature replacement of mature JS libraries where benchmarks or interoperability justify keeping them in TypeScript.

---

## 1. Current Bottlenecks & Architecture Audit

| Function | Current Implementation | Bottlenecks / Issues Observed in Source Code | Rust Migration Verdict |
|---|---|---|---|
| `importUdfEditable` (`udfCodec.ts`) | `loadAndAuditZip` (Rust audit **+ redundant `JSZip.loadAsync`**) → full `DOMParser().parseFromString` on main thread → recursive DOM tree walk | **Double ZIP parse** + massive main-thread Blink DOM tree allocation (`10×–20×` XML size on 1–10 MB Turkish court files / bilirkişi raporları) + synchronous UTF-16 slicing & string concatenation | **MIGRATE TO RUST/WASM (`ant-formats::udf`)** — single-pass `ant-archive` security audit + `*.sgn` e-İmza check + streaming XML parser + exact `Vec<u16>` UTF-16 `startOffset`/`length` slicer off main thread (`JSZip` & `DOMParser` completely removed; `DOMPurify` defense-in-depth preserved in TS) |
| `exportEditorToUdf` (`udfCodec.ts`) | Main-thread Tiptap JSON walk + `cdataBuffer += ...` + `JSZip.generateAsync({ compression: 'DEFLATE' })` (pure-JS `pako`) | Main-thread pure-JS Deflate compression + string churn on large legal petitions/tables | **MIGRATE TO RUST/WASM (`ant-formats::udf`)** — direct Rust Tiptap JSON → UYAP `format_id="1.8"` `content.xml` serializer (exact UTF-16 offsets + `]]>` CDATA escaping) + pure-Rust `flate2`/`crc32fast` PKWARE ZIP writer off main thread (`JSZip` completely removed) |
| `importDocxEditable` (`docxCodec.ts`) | `loadAndAuditZip` (Rust audit **+ redundant `JSZip.loadAsync`**) → full `word/document.xml` string extraction + JS regex → `mammoth.convertToHtml` | **3× ZIP parse** (Rust audit + `JSZip` pre-flight + `mammoth` ZIP open) + main-thread `word/document.xml` regex copy | **HYBRID (Category C):** Migrate security audit + OOXML structural pre-flight (`vbaProject.bin`, `word/diagrams/`, `word/comments.xml`, `<w:ins>`/`<w:del>` Track Changes, `<v:shape>`/`<wps:wsp>` Drawing shapes) to **single-pass Rust/WASM (`ant-formats::docx`)**, eliminating `JSZip` completely from `docxCodec.ts`, while **retaining `mammoth`** for full WordprocessingML semantic HTML conversion |
| `exportEditorToDocx` (`docxCodec.ts`) | `docx` npm (`Document` + `Packer.toArrayBuffer`) | Generates 10+ interrelated OOXML XML schemas (`styles.xml`, `numbering.xml`, `[Content_Types].xml`, relationships, twips, borders, shading, PNG/JPEG/GIF/BMP `ImageRun`) | **KEEP IN TYPESCRIPT (Category A)** — Section 3 & 20 discipline: `docx` npm is mature, fully verified by Word/LibreOffice round-trip tests, and rewriting 10+ OOXML XML schemas in Rust carries high Word-interoperability regression risk with minimal latency payoff on typical user saves |

---

## 2. Exact Rust Workspace & Dependency Impact

- **New Crate:** `rust/crates/ant-formats` (`#![forbid(unsafe_code)]`, platform-independent — directly reusable by future Tauri desktop builds).
- **Dependencies:** `ant-core`, `ant-archive`, `flate2`, `crc32fast`, `memchr`, `serde`, `serde_json` (all **already locked** in `rust/Cargo.lock`!).
- **New External Crates Added:** **`0`** (`129` external crates / `0` copyleft crates strictly unchanged).
- **Zero Extra Web Workers:** Extends existing `src/workers/rust.worker.ts` with `PARSE_UDF`, `BUILD_UDF`, and `INSPECT_DOCX` messages using Transferable `ArrayBuffer` transport.

---

## 3. Acceptance Gate Criteria (Section 20)

Before routing `udfCodec.ts` or `docxCodec.ts` to Rust/WASM by default:
1. `cargo fmt --check`, `cargo clippy --workspace --all-targets -- -D warnings`, and `cargo test --workspace` (including `proptest` fuzzing on untrusted `.udf` & `.docx` payloads) must pass with zero panics.
2. Exact parity verified across Turkish characters (`ğüşiöçĞÜŞİÖÇ`), exact UTF-16 `startOffset`/`length` (including astral-plane surrogate pairs), `]]>` CDATA escaping, Java signed 32-bit ARGB color conversion, `colspan`/`rowspan` tables, safe raster base64 images, `sign.sgn` e-İmza detection, XSS neutralization, path traversal/Zip Bomb/XXE blocking, and DOCX VBA/SmartArt/Comments/Track Changes/VML detection.
3. Native Rust Criterion + Real Microsoft Edge WASM Worker benchmarks across small, medium, and large Turkish UYAP `.udf` & `.docx` documents must demonstrate genuine latency/Long-Task improvement over `JSZip` + `DOMParser`.
