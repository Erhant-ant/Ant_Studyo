# System Architecture — Ant PDF Studio

## 1. Architectural Vision

Ant PDF Studio is designed as a **layered, offline-first, multi-platform document studio**. While packaged first as a **Microsoft Edge Manifest V3 extension**, every domain engine lives in pure TypeScript under `src/core/` behind a thin `PlatformAdapter` boundary so the same codebase powers:
- Microsoft Edge & Chrome Manifest V3 Extensions (`dist/`)
- Firefox MV3 Extension (future packaging adapter)
- Standalone Desktop Application via Tauri (future native OS wrapper + optional companion services for heavy native OCR / LibreOffice headless / QPDF)

```mermaid
flowchart TB
  subgraph UI["UI Layer (React 19 + Accessible Studio Shell)"]
    TopMenu["Top Menu Bar & Command Palette (Ctrl+K)"]
    LeftPanel["Left Navigation Panel (Thumbnails, TOC, Search, Bookmarks, Annotations, Sources, Workspaces)"]
    CenterPane["Center Multi-Tab Document Viewer (Virtualized PDF.js + Area Capture + Multi-Format)"]
    RightPane["Right Word-Like Authoring Studio (Tiptap/ProseMirror + Source Quote Nodes + Page Setup)"]
    StatusBar["Bottom Status Bar (Page, Zoom, Words, Auto-Save, Offline, Tasks)"]
  end

  subgraph Core["Pure Domain Core (src/core/ — Framework & Extension Agnostic)"]
    PdfEngine["PDF Read/Search Engine (pdfjs-dist Web Worker + Virtualizer)"]
    PdfManip["Non-Destructive PDF Tool Engine (pdf-lib + fontkit)"]
    TextClean["Smart Text Cleaner & Column Sorter (TR/EN Hyphenation & Locale)"]
    Citation["Citation & Metadata Engine (APA7/MLA/Chicago/Harvard/IEEE/Vancouver + BibTeX/RIS/CSL)"]
    DocxCodec["DOCX & Export Codec (docx + mammoth + OOXML Inspector + Unicode PDF)"]
    FormatReg["Extensible Format Adapter Registry"]
    SecGuard["Security & Sanitization Guard (Zip Bomb, XSS, URL, Path Traversal, PDF JS Audit)"]
    Storage["Workspace & Crash-Recovery Store (IndexedDB idb + Snapshots + Trash + .antstudio.zip)"]
  end

  subgraph Platform["Platform Boundary (src/platform/)"]
    EdgeMV3["Edge / Chromium MV3 Extension Adapter (background.ts, contextMenus, storage)"]
    WebStd["Standard Web Adapter (File System Access API / Blob Download)"]
    TauriFuture["Future Tauri Desktop / Secure Native Messaging Adapter"]
  end

  UI --> Core
  Core --> Platform
```

---

## 2. Core Data Flows

### 2.1 PDF-to-Editor Bidirectional Transfer Pipeline

```mermaid
sequenceDiagram
  actor User
  participant Viewer as Center PDF Viewer (PDF.js)
  participant Cleaner as Smart Text Cleaner
  participant Meta as Metadata & Citation Engine
  participant Editor as Right Word Editor (Tiptap)
  participant Store as IndexedDB Auto-Save

  User->>Viewer: Select text or rectangular area on Page N
  Viewer->>Cleaner: Raw text items + normalized bounding-box rects + page metadata
  Cleaner-->>Viewer: Cleaned text + optional Original vs Cleaned diff
  User->>Viewer: Click "Transfer with Source" (at cursor / end / under heading)
  Viewer->>Meta: Resolve verified/auto-detected metadata (zero fabrication)
  Meta-->>Editor: Insert custom SourceQuote ProseMirror node {docId, fileHash, page, rects, citation}
  Editor->>Store: Debounced auto-save (800ms) + crash-recovery checkpoint
  Note over User,Editor: Later, user clicks citation badge in Right Editor
  Editor->>Viewer: Activate/open source PDF tab (or prompt Relocate File if moved)
  Viewer->>Viewer: Scroll to Page N & pulse bounding-box highlight at normalized rects
```

### 2.2 Virtualized Large-PDF Memory Management

1. PDF parsing and font decoding execute off the main thread in a bundled local **PDF.js Web Worker**.
2. Document scroll container estimates page dimensions from page viewports without allocating canvases for off-screen pages.
3. `IntersectionObserver` tracks visible pages and maintains an active render window (`visiblePages ± 2`).
4. Pages scrolling outside the eviction threshold (`> 8` pages away) cancel pending render tasks and release GPU/bitmap memory (`canvas.width = 0; canvas.height = 0`).

### 2.3 Extensible Format Adapter Registry (`src/core/formats/`)

Every file format registers a typed `FormatAdapter` declaring its exact boolean capabilities across 10 dimensions (`open`, `view`, `selectText`, `extractText`, `edit`, `convert`, `export`, `search`, `readMetadata`, `preserveStructure`). New formats (e.g., EPUB, XLSX, DjVu in Phase 4) plug into the registry without modifying the shell UI.

---

## 3. Architecture Decision Records (ADRs)

All major architectural choices and technical constraint analyses are documented under [`docs/adr/`](docs/adr/):
- [`ADR-001-platform-and-runtime.md`](docs/adr/ADR-001-platform-and-runtime.md) — Edge MV3 first + multi-platform portability
- [`ADR-002-pdf-engine-strategy.md`](docs/adr/ADR-002-pdf-engine-strategy.md) — PDF.js + `pdf-lib` strategy, AGPL avoidance, honest editing scope
- [`ADR-003-word-editor-and-docx.md`](docs/adr/ADR-003-word-editor-and-docx.md) — Tiptap/ProseMirror + real editable DOCX round-trip
- [`ADR-004-storage-and-data-safety.md`](docs/adr/ADR-004-storage-and-data-safety.md) — IndexedDB, auto-save, snapshots, trash, portable `.antstudio.zip`
- [`ADR-005-edge-mv3-constraints-and-security.md`](docs/adr/ADR-005-edge-mv3-constraints-and-security.md) — Edge viewer limits, MV3 CSP/WASM, zero broad permissions, future Native Messaging safety
- [`ADR-006-i18n-and-turkish-locale.md`](docs/adr/ADR-006-i18n-and-turkish-locale.md) — `tr-TR`/`en-US` typed i18n, Turkish `I/İ/ı/i` search, Unicode PDF fonts, RTL readiness
- [`ADR-HYBRID-RUST-WASM.md`](docs/adr/ADR-HYBRID-RUST-WASM.md) — Incremental Rust + TypeScript + WebAssembly hybrid architecture, Cargo workspace (`ant-core`, `ant-pdf-content`, `ant-wasm`), Web Worker isolation, controlled fallback, and license/toolchain governance
- [`ADR-008-pdf-binary-operations-rust.md`](docs/adr/ADR-008-pdf-binary-operations-rust.md) — Candidate #02 Rust/WASM PDF object container operations (`ant-pdf-operations` using `lopdf 0.48.0`, SHA-256 font/image resource deduplication, reachable-subgraph isolation, FlateDecode & Object Streams)
- [`ADR-009-rust-search-index.md`](docs/adr/ADR-009-rust-search-index.md) — Candidate #03 Session-resident Rust/WASM full-text & Turkish inverted trigram search index (`ant-search`, zero new external crates, non-blocking `LeftSidebar` queries)
- [`ADR-010-rust-archive-zip-guard.md`](docs/adr/ADR-010-rust-archive-zip-guard.md) — Candidate #04 Rust/WASM binary archive security guard & single-pass bounded extractor (`ant-archive`, spoofed-header & overlapping Zip Bomb defense, XML `<!ENTITY` guard, zero new external crates)
- [`ADR-011-rust-pdf-security-inspector.md`](docs/adr/ADR-011-rust-pdf-security-inspector.md) — Candidate #05 Structural Rust/WASM PDF security inspector & deep object-graph sanitizer (`ant-pdf-operations::security`, compressed `/ObjStm` & `#XX` hex-name decoding, page/annotation action stripping, zero new external crates)
- [`ADR-012-rust-udf-and-docx-codec.md`](docs/adr/ADR-012-rust-udf-and-docx-codec.md) — Candidate #06 Platform-independent Rust/WASM UYAP `.udf` streaming importer/exporter & OOXML `.docx` structural pre-flight (`ant-formats`, zero new external crates; `mammoth` & `docx` npm honestly retained)

### 3.1 Hybrid Rust + TypeScript + WebAssembly Engine Layer
- **`rust/crates/ant-core` & `rust/crates/ant-pdf-content` (`#![forbid(unsafe_code)]`):** Platform-independent Rust PDF content-stream tokenizer, full ISO 32000-1 graphics/text state machine (`q`/`Q`, `cm`, `BT`/`ET`, `Tm`, `Td`/`TD`, `TL`, `T*`, `Tf`, `Tc`, `Tw`, `Tz`, `Ts`, `Tr`), surgical sub-`TJ` array splitter, and strict DoS bounds — reusable verbatim by future Tauri native desktop builds.
- **`rust/crates/ant-pdf-operations` (`#![forbid(unsafe_code)]`):** Platform-independent PDF binary operations & security engine (`merge_pdfs`, `extract_pages`, `rebuild_page_plan`, `optimize_pdf`, `inspect_pdf_security`, `sanitize_pdf_security`) built on `lopdf 0.48.0` (`MIT`, `#![forbid(unsafe_code)]`), pure-Rust `flate2`/`miniz_oxide`, `sha2` content-addressed resource deduplication, and zero-copy `memchr` polyglot scanning — enforcing cycle guards, compressed `/ObjStm` & `#XX` threat decoding, deep Catalog/Page/Annotation sanitization, decompression-bomb limits, and encrypted-PDF handling.
- **`rust/crates/ant-search` (`#![forbid(unsafe_code)]`):** Platform-independent Turkish-aware Unicode NFC & 64-bit packed trigram inverted full-text search index supporting incremental upsert/remove/clear, all 4 search modes (`turkishAware`, standard, `caseSensitive`, `wholeWord`), and SIMD `memchr::memmem` verification with zero new third-party dependencies.
- **`rust/crates/ant-archive` (`#![forbid(unsafe_code)]`):** Platform-independent PKWARE ZIP/ZIP64 security auditor & bounded Deflate extractor (`flate2`/`miniz_oxide` + `crc32fast`, zero new external crates) blocking pre-parse entry floods, path traversal, overlapping payloads (`zbsm.zip`), spoofed-header Zip Bombs (constant 16 KiB streaming verification), and XML `<!ENTITY` XXE declarations across `zipGuard.ts` and `extendedCodecs.ts` (ODT/EPUB/XLSX/PPTX).
- **`rust/crates/ant-formats` (`#![forbid(unsafe_code)]`):** Platform-independent Turkish UYAP `.udf` streaming XML/UTF-16 importer & DEFLATE PKWARE ZIP exporter (`udfCodec.ts`) plus single-pass OOXML `.docx` security & structural pre-flight inspector (`docxCodec.ts`) built on `ant-archive`, `flate2`, `crc32fast`, and `memchr` with zero new external crates.
- **`rust/crates/ant-wasm` + `src/workers/rust.worker.ts`:** Locally bundled (`1,355.06 KiB` raw / `579.70 KiB` gzip optimized `.wasm`, lazy-loaded on demand) browser bridge running off the main thread via Transferable `ArrayBuffer` messages, packed binary merge/extract buffers, session document/search handle caches, and `PriorityTaskScheduler`.
- **`src/engines/`:** Typed `PdfContentEngine`, `PdfOperationsEngine`, `FullTextSearchEngine`, `ArchiveEngine`, and `FormatCodecEngine` contracts with dedicated registries preventing React UI components from importing WASM directly, while retaining TypeScript engines as diagnosable controlled fallbacks.

---

## 4. Directory Layout

```text
ant_pdf_studio/
├── docs/
│   ├── COMPETITOR_ANALYSIS.md
│   └── adr/
│       └── ADR-001..ADR-006.md
├── public/
│   ├── manifest.json             # Edge/Chrome Manifest V3
│   └── icons/                    # Real generated PNG icons (16, 32, 48, 128)
├── scripts/
│   ├── generate-icons.mjs        # Deterministic PNG icon generator
│   └── benchmark-pdfs.mjs        # Real measured 10/100/500/1000-page benchmarks
├── src/
│   ├── config/brand.ts           # Centralized product name & metadata
│   ├── i18n/                     # tr-TR & en-US catalogs + locale provider
│   ├── platform/                 # Edge MV3 / Web / future Tauri adapters
│   ├── extension/background.ts   # Thin MV3 service worker (action + contextMenus)
│   ├── core/
│   │   ├── formats/              # FormatAdapter registry & built-in adapters
│   │   ├── pdf/                  # PDF.js loader, search, metadata, pdf-lib tools, security audit
│   │   ├── text/                 # Smart text cleaner, Turkish locale search, column sorter
│   │   ├── research/             # Citations (CSL/APA/MLA/Chicago/Harvard/IEEE/Vancouver), BibTeX/RIS, glossary
│   │   ├── docx/                 # Real DOCX export/import + OOXML compatibility inspector
│   │   ├── export/               # Unicode PDF, Markdown, HTML, TXT, Workspace ZIP
│   │   ├── security/             # XSS sanitizer, URL validator, Zip Bomb & path traversal guards
│   │   └── storage/              # IndexedDB repo, auto-save, snapshots, trash, recovery
│   └── ui/                       # Desktop-grade Studio UI components & themes
└── tests/                        # Vitest unit/integration/security tests + Playwright Edge E2E
```
