# PDF Engine Migration Report — Candidate #01 (`pdfContentEditor`)

> **Date:** 2026-12-08  
> **Scope:** Incremental migration of PDF content-stream tokenization, graphics/text state analysis, and surgical text operator rewriting (`src/core/pdf/pdfContentEditor.ts`) to a platform-independent Rust core (`ant-core`, `ant-pdf-content`) + browser WebAssembly Worker bridge (`ant-wasm`, `rust.worker.ts`).  
> **Deferred Candidates (NOT Migrated Simultaneously):** Candidates #02–#06 remain queued per Section 15 until separately evaluated.

---

## 1. What Was Migrated to Rust

| Capability | Rust Location | Improvements Over Baseline TS |
|---|---|---|
| Core geometry, DoS limits, structured errors | `rust/crates/ant-core` (`#![forbid(unsafe_code)]`) | Explicit `EngineLimits` (`32 MiB` max stream, `1.5M` max tokens, `500k` max ops, `64` max nesting, `128` max `q` stack, `64` max open handles); zero panics on untrusted bytes. |
| Offset-preserving byte-slice tokenizer | `rust/crates/ant-pdf-content/src/tokenizer.rs` | Zero-copy `&[u8]` scanning via `memchr`; eliminates JS Latin-1 string conversion; safely skips binary inline images `BI..ID..EI`; parses `TJ` sub-items & 2-byte CID hex strings. |
| ISO 32000-1 Graphics & Text State Tracker | `rust/crates/ant-pdf-content/src/state.rs`, `analyzer.rs` | Tracks full `q`/`Q`, `cm`, `BT`/`ET`, `Tm`, `Td`/`TD`, `TL`, `T*`, `Tf`, `Tc`, `Tw`, `Tz`, `Ts`, `Tr`; advances `Tm` across chained `Tj` operators; detects rotated text, invisible OCR (`Tr=3`), and Form XObjects (`Do`). |
| Surgical Byte-Slice Operator Rewriter | `rust/crates/ant-pdf-content/src/rewriter.rs` | Single-pass `O(N + E)` byte assembly + **surgical sub-`TJ` array splitting** (when `[(Left) -8000 (Right)] TJ` contains sibling words and only `Left` is targeted, `Left` is replaced by an equivalent kerning shift so `Right` survives untouched at its exact coordinates!). |
| Session Handle WASM Bridge | `rust/crates/ant-wasm/src/lib.rs` | Raw `&[u8]` → `Uint8Array` binary envelope (zero JSON/Base64 byte encoding), bounded session handle cache (`openDocument`/`registerPageStream`/`exciseRegisteredStream`/`closeDocument`), live `memoryStatsJson`. |

---

## 2. What Stayed in TypeScript (By Design)

- React 19 Studio UI, Tiptap v3 Word Editor, PDF.js v6 rendering worker, Tesseract.js v7 offline OCR WASM, IndexedDB v2 storage, Web Crypto API (ECDSA P-256 & AES-GCM-256), MV3 Extension service worker, UYAP `.udf` & DOCX/ODT/EPUB/XLSX/PPTX codecs, citations, and i18n (`tr-TR`/`en-US`).
- `TypeScriptPdfContentEngine` (`src/engines/typescript/tsPdfContentEngine.ts`) is preserved as the verified reference baseline and **controlled diagnosable fallback** (never silent, never invoked after partial mutation or user cancellation).
- `pdf-lib` + `fontkit` remain responsible for PDF container parsing/serialization and unsubsetted Unicode Noto Sans embedding (optimized in Phase 8 with **lazy selective font embedding** so unused bold/regular weights are not embedded).

---

## 3. Additional Phase 8 & Phase 9 Stability & Responsiveness Improvements

- **Dedicated Web Worker Isolation (`src/workers/rust.worker.ts`, `scheduler.ts`, `protocol.ts`):** Heavy stream excision runs off the UI main thread via Transferable `ArrayBuffer` ownership handoff, bounded priority queue (`maxQueueSize = 64`), real worker termination on cancel/timeout, and stale-response rejection.
- **Bounded Page-Text LRU Cache (`src/core/pdf/pdfViewerEngine.ts`):** Caches up to `120` extracted pages per open PDF proxy (cleared on `dispose()`), accelerating repeated searches without unbounded RAM growth.
- **Inactive Tab Cache Release (`StudioApp.tsx`, `pdfViewerEngine.ts`):** Switching away from a PDF tab calls `releaseInactiveMemory()` (`proxy.cleanup()`) to release decoded off-screen PDF.js page/font caches.
- **Overlay Render Isolation (`PdfEditOverlay.tsx`):** Wrapped in `React.memo` so typing in Page 1's overlay does not re-render overlays on other pages.
- **Import Race Bug Discovered & Fixed (`WordEditorPane.tsx`, `StudioApp.tsx`):** Eliminated a React 19 `requestAnimationFrame` vs `useEffect([activeDoc.id])` timing race on DOCX/UYAP `.udf`/ODT imports by syncing `activeDocIdRef.current = targetDocId` inside `setHtmlContent(html, targetDocId)`.

---

## 4. Acceptance Policy Verdict (Section 20)

**ACCEPTED.** Every criterion in Section 20 passed:
- Exact parity + strictly superior sub-`TJ` & rotated-text accuracy verified by 8 Rust tests (`proptest` 256-case fuzz) + 8 TS/WASM parity tests + 76 total Vitest tests + 23 live Edge E2E checks.
- **69.8% – 89.3% latency reduction** in real Microsoft Edge Browser WASM on 36 KB – 10.7 MB content streams (far above the 25% target).
- **`0 ms`** impact on initial PDF open (lazy worker/WASM load); only **`+0.09 MB`** delta on packaged MV3 ZIP (`11.76 MB` → `11.85 MB`).
- Zero unresolved leaks (`openHandles = 0`, `storedStreamBytes = 0` after 20 consecutive cycles).
