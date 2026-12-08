# Changelog — Ant PDF Studio

All notable changes to this project will be documented in this file.

## [1.1.0] - 2026-12-08
### Added — Hybrid Rust + TypeScript + WebAssembly UYAP `.udf` Codec & DOCX Structural Pre-Flight (Migration Candidate #06 — Final Planned Candidate)
- **Platform-Independent Rust Format Codec Crate (`rust/crates/ant-formats`, `#![forbid(unsafe_code)]`, 0 New External Crates):**
  - Reuses `ant-archive`, `flate2`/`miniz_oxide`, `crc32fast`, `memchr`, `serde`, and `serde_json` already locked in `rust/Cargo.lock` (`+35.20 KiB` gzip WASM delta only; main JS entry chunk `dist/assets/index-*.js` shrank from `343.2 kB` to `336.1 kB`).
  - **UYAP `.udf` Single-Pass Importer & DEFLATE Exporter (`udf.rs`, `xml_stream.rs`, `zip_writer.rs`):** Replaces redundant `JSZip` parsing and main-thread Blink `DOMParser` XML tree allocation with single-pass `ant-archive` security auditing, `*.sgn` e-İmza detection, bounded streaming XML parsing, exact `Vec<u16>` UTF-16 `startOffset`/`length` slicing, and pure-Rust DEFLATE PKWARE ZIP 2.0 export (keeping `DOMPurify` defense-in-depth on the TypeScript boundary).
  - **OOXML `.docx` Single-Pass Pre-Flight Inspector (`docx.rs`):** Replaces `JSZip` + main-thread `word/document.xml` regex copies with single-pass `ant-archive` security auditing + SIMD `memchr` VBA/SmartArt/Comments/Track Changes/VML detection while honestly retaining `mammoth` for semantic HTML and `docx` (`Packer`) for `.docx` export.
- **Worker-Isolated Integration (`udfCodec.ts`, `docxCodec.ts`, `formatCodecRegistry.ts`, `rust.worker.ts`):**
  - Real Microsoft Edge (`158.0.4370.45`) benchmarks vs `JSZip` + `DOMParser` (`0` Main-Thread Long Tasks across all 9 scenarios): UYAP `.udf` import **`-39.5%` to `-77.7%`** (`1.7×–4.5×`; 2,000p+300r court file `75.15 ms / 6 LT` → **`16.75 ms / 0 LT`**), large `.udf` export **`-31.9%`** (`22.40 ms`), and `.docx` pre-flight **`-46.2%` to `-54.1%`** (`0.70 / 2.25 ms`).
  - Verified with `31/31` Rust tests (`768` `proptest` fuzz cases), `94/94` Vitest tests (`15` suites incl. cross-engine UYAP/DOCX parity & XXE rejection), `23/23` live Edge E2E checks, `12.36 MB` MV3 packages, `0` copyleft crates, and `0` npm CVEs.

### Added — Hybrid Rust + TypeScript + WebAssembly Structural PDF Security Inspector & Deep Sanitizer (Migration Candidate #05)
- **Structural PDF Object-Graph Security Module (`rust/crates/ant-pdf-operations/src/security.rs`, `#![forbid(unsafe_code)]`, 0 New External Crates):**
  - Reuses `lopdf 0.48.0` and `memchr` already locked in `rust/Cargo.lock` (`+11.60 KiB` raw / `+4.47 KiB` gzip WASM delta only).
  - Closes 4 security blind spots in legacy `pdf-lib` + Latin-1 regex auditing: decompresses PDF 1.5+ `/ObjStm` streams with bounded DoS limits, decodes ISO 32000-1 `#XX` hex-escaped PDF Names (`/J#61vaScript`), detects `/Launch`, `/SubmitForm`, `/ImportData`, `/GoToR`, `/GoToE`, `/AA`, `/XFA`, `/RichMedia`, XMP `/Metadata`, `/AcroForm`, and `/Sig`/`/ByteRange` alongside a zero-copy `memchr` Layer-2 polyglot/comment fallback scan, and reads Turkish UTF-16BE `/Info` metadata in a single pass.
  - Deep object-graph sanitizer (`sanitize_pdf_security`) strips trailer `/Info`, all XMP `/Metadata`, Catalog/Page/Annotation `/OpenAction`/`/AA`/`/JavaScript`/`/JS`/`/XFA`/`/RichMedia`, Catalog `/Names -> /JavaScript` & `/EmbeddedFiles`, `/AcroForm -> /XFA`, and dangerous `/A` actions, followed by `prune_objects()` + `renumber_objects()`.
- **Worker-Isolated Integration (`pdfTools.ts`, `operationsRegistry.ts`, `rust.worker.ts`):**
  - Wired `inspectPdfSecurity` and `sanitizePdfMetadataAndActions` through `pdfOperationsRegistry` over `rust.worker.ts` with Section 9 Controlled Fallback to single-parse TypeScript `pdf-lib`.
  - Real Microsoft Edge (`158.0.4370.45`) benchmarks vs single-parse TS (`0` main-thread Long Tasks): `inspect` **`-81.3%` to `-94.6%`** (`5.3×–18.5×`; `2.15 / 5.10 / 6.60 ms` on 100p/500p/1,000p) and `sanitize` **`-93.0%` to `-97.7%`** (`14.3×–43.1×`; `2.90 / 5.00 / 12.70 ms`).
  - Verified with `26/26` Rust tests (640-case `proptest` fuzz), `90/90` Vitest tests (14 suites incl. `/ObjStm` evasion parity), `23/23` live Edge E2E checks, `12.32 MB` MV3 packages, and `0` npm CVEs.

### Added — Hybrid Rust + TypeScript + WebAssembly Binary Archive Security Guard & Extractor (Migration Candidate #04)
- **Platform-Independent Rust Archive Crate (`rust/crates/ant-archive`, `#![forbid(unsafe_code)]`, 0 New External Crates):**
  - Reuses `flate2`/`miniz_oxide`, `crc32fast`, and `memchr` already locked in `rust/Cargo.lock` (`+33.4 KB` gzip WASM delta only).
  - Closes 4 structural security gaps in header-only `JSZip` checks: pre-allocation `maxEntries` enforcement, constant-RAM (`16 KiB`) streaming real Deflate verification + CRC-32 (defeating spoofed-header Zip Bombs), non-overlapping compressed payload range validation (`zbsm.zip` defense), and chunk-boundary-safe XML `<!ENTITY` (XXE/Billion Laughs) rejection alongside exact `pathGuard.ts` rules.
- **Single-Pass Worker Extraction & Security Pre-Gate (`zipGuard.ts`, `extendedCodecs.ts`, `archiveRegistry.ts`):**
  - `loadAndAuditZip` now executes the Rust/WASM security pre-audit before `JSZip.loadAsync` (hardening DOCX, UYAP `.udf`, and `.antstudio.zip` backups).
  - Migrated `importOdtEditable`, `importEpubReadable`, `importXlsxEditable`, and `importPptxReadable` to single-pass `auditAndExtractZipEntries`, eliminating redundant `JSZip` parsing.
  - Real Microsoft Edge (`158.0.4370.45`) benchmarks vs `JSZip`: **`-81.8%`** (`5.5×`) on `85 KB` / 20 entries (`0.40 ms`), **`-73.2%`** (`3.7×`) on `1.67 MB` / 100 entries (`3.90 ms`), and **`-68.9%`** (`3.2×`) on `9.98 MB` / 300 entries (`15.30 ms`).
  - Verified with `25/25` Rust tests (640-case `proptest` fuzz), `89/89` Vitest tests (14 suites incl. spoofed Zip Bomb & XXE tests), `23/23` live Edge E2E checks, `12.30 MB` MV3 packages, and `0` npm CVEs.

### Added — Hybrid Rust + TypeScript + WebAssembly Full-Text & Turkish Search Index (Migration Candidate #03)
- **Platform-Independent Rust Trigram Search Crate (`rust/crates/ant-search`, `#![forbid(unsafe_code)]`, 0 New External Crates):**
  - Reuses `unicode-normalization` and `memchr` already locked in `rust/Cargo.lock` (`+34.7 KB` gzip WASM delta only).
  - Implements exact Unicode NFC + Turkish `tr-TR` (`İ -> i`, `I -> ı`) & standard case folding, Unicode `\p{L}\p{N}_` whole-word boundary matching, and a session-resident 64-bit packed superset trigram inverted index (`HashMap<u64, Vec<u32>>`) serving all 4 search modes with 100% recall + SIMD `memchr::memmem` verification, incremental upsert/remove/clear, and strict DoS limits.
- **TypeScript 1:1 BMP Fast Path & Non-Blocking Sidebar Search (`turkishLocale.ts`, `searchRegistry.ts`, `LeftSidebar.tsx`):**
  - Optimized `findTextMatches` in `turkishLocale.ts` to skip per-character ICU `toLocaleLowerCase` loops on 1:1 BMP NFC strings.
  - Replaced synchronous JSX render scanning in `LeftSidebar.tsx` with a cancellation-safe async `useEffect` calling `searchEngineRegistry` inside `rust.worker.ts` (zero corpus transfer per keystroke, Section 9 controlled TS fallback).
  - Real Microsoft Edge (`158.0.4370.45`) benchmarks vs Optimized TS: **`-95.1%` to `-97.8%`** (`20.3×–45.8×`) on selective Turkish queries (`0.60 ms` / `1.05 ms`, `0` Long Tasks) and **`-72.8%` to `-77.3%`** (`3.7×–4.4×`) on all-pages common-word scans across `500–2,000` multi-page docs (`2.5–10 MB`).
  - Verified with `20/20` Rust tests (512-case `proptest` fuzz), `85/85` Vitest tests (13 suites incl. 11-mode search parity), `23/23` live Edge E2E checks, `12.26 MB` MV3 packages, and `0` npm CVEs.

### Added — Hybrid Rust + TypeScript + WebAssembly PDF Binary Operations Engine (Migration Candidate #02)
- **Platform-Independent Rust Operations Crate (`rust/crates/ant-pdf-operations`, `#![forbid(unsafe_code)]`):**
  - Built on `lopdf 0.48.0` (`MIT`, `#![forbid(unsafe_code)]`, `default-features = false` + `wasm_js`), pure-Rust `flate2`/`miniz_oxide`, and `sha2`.
  - Implements non-destructive `merge_pdfs`, `extract_pages`, `rebuild_page_plan` (reorder, delete, duplicate with independent rotation + isolated `/Contents`, blank `A4`/`A5`/`Letter`), and `optimize_pdf` (SHA-256 content-addressed font/image/CMap/ICC resource deduplication, selective `FlateDecode` stream compression, orphan pruning, and PDF 1.5+ Object Streams).
  - Hardened with ISO 32000-1 inherited attribute materialization (`/MediaBox`, `/CropBox`, `/Resources`, `/Rotate`), reachable-subgraph isolation (zero ghost pages), cycle-safe `/Pages` traversal, decompression-bomb limits, and explicit `AntError::EncryptedPdf` rejection.
- **Packed-Binary WASM Worker Integration & Controlled Fallback (`src/engines/operationsRegistry.ts`, `src/core/pdf/pdfTools.ts`, `pdfAdvancedPages.ts`):**
  - Wired `mergePdfs`, `extractPdfPages`, `rebuildPdfFromPagePlan`, `splitOddAndEvenPages`, and `optimizePdfBinary` through `pdfOperationsRegistry` over the existing dedicated `rust.worker.ts` using Transferable `ArrayBuffer`s + packed merge buffers, retaining `TypeScriptPdfOperationsEngine` (`pdf-lib`) as a Section 9 controlled fallback.
  - Real Microsoft Edge (`158.0.4370.45`) benchmarks: **`-90.2%` to `-95.3%`** (`10.2×–21.2×`) on 100p–1,000p page extraction, **`-95.9%` to `-96.9%`** (`24.3×–32.1×`) on 2×100p–2×500p merge, **`-98.4%`** (`62.2×`) on 500p reverse/rotate/blank rebuild, and **`-49.6%` smaller output PDFs** on embedded Noto Sans bilingual merges via SHA-256 resource deduplication.
  - Verified with `15/15` Rust tests (384-case `proptest` fuzz), `82/82` Vitest tests (12 suites incl. PDF.js-verified parity), `23/23` live Microsoft Edge E2E checks, `12.23 MB` MV3 packages, `0` copyleft Rust crates, and `0` npm CVEs.

### Added — Hybrid Rust + TypeScript + WebAssembly PDF Content Engine (Migration Candidate #01)
- **Platform-Independent Rust Workspace (`rust/crates/ant-core`, `rust/crates/ant-pdf-content`, `rust/crates/ant-wasm`):**
  - `#![forbid(unsafe_code)]` Rust content-stream tokenizer (`memchr` + `smallvec`), full ISO 32000-1 graphics/text state machine (`q`/`Q`, `cm`, `BT`/`ET`, `Tm`, `Td`/`TD`, `TL`, `T*`, `Tf`, `Tc`, `Tw`, `Tz`, `Ts`, `Tr`), **surgical sub-`TJ` array splitting** (preserving untouched sibling words inside the same `TJ` array), Form XObject (`Do`) & invisible OCR (`3 Tr`) diagnostics, and strict DoS bounds (`EngineLimits`).
  - Thin `wasm-bindgen` + `wasm-opt -O3` browser bridge (`187.27 KB` raw / `85.37 KB` gzip) bundled 100% locally with zero CDN dependencies and zero MV3 CSP relaxation.
- **Typed Engine Abstraction & Isolated Web Worker (`src/engines/`, `src/workers/`):**
  - `PdfContentEngine` contract, `pdfEngineRegistry` with strictly controlled & diagnosable fallback to `TypeScriptPdfContentEngine`, dedicated `rust.worker.ts` using Transferable `ArrayBuffer`s, `PriorityTaskScheduler` (bounded backpressure, priorities, real cancellation, timeout & stale-response rejection), and session document handle lifecycle.
- **Phase 8 & 9 Optimizations & Local Verification Pipeline:**
  - Lazy selective Noto Sans Regular/Bold font embedding in `applyPdfContentEdits`, bounded 120-page LRU text cache + inactive-tab `releaseInactiveMemory()` in `pdfViewerEngine.ts`, `React.memo(PdfEditOverlay)`, fixed DOCX/UYAP/ODT `rAF` vs `useEffect` race in `WordEditorPane.tsx`, and added local PowerShell verification & 3-layer benchmark suite (`scripts/build-rust.ps1`, `build-wasm.ps1`, `benchmark-engines.ps1`, `verify-local.ps1`, `benchmark-hybrid-browser.mjs`).
  - Measured `-69.8%` to `-85.7%` content-stream excision speedup in real Microsoft Edge (`36 KB` – `10.7 MB` streams) with `8/8` Rust + `76/76` Vitest + `23/23` Edge E2E tests passing (`0` CVEs).

### Added — Direct In-Place PDF Editing & UYAP `.udf`
- **Direct In-Place PDF Content Editor (`src/core/pdf/pdfContentEditor.ts`, `PdfEditOverlay.tsx`, `PdfViewerPane.tsx`):**
  - Edit existing text, tables, and visual objects directly inside uploaded PDFs **without converting to DOCX**, saving non-destructively back as a genuine edited `.pdf`.
  - **Real PDF Content-Stream Rewriting (Zero White-Box Fakery):** Lossless offset-preserving PDF stream tokenizer (`q`/`Q`/`cm`/`BT`/`ET`/`Tm`/`Td`/`TD`/`TL`/`T*`/`Tj`/`TJ`/`'`/`"`) surgically excises edited/deleted text-showing operators from decompressed `/Contents` streams while preserving surrounding vectors, borders, images, and untouched text, then writes full Turkish Unicode replacement text (`Noto Sans` TTF). Supports consecutive multi-pass re-editing and transparently reports any opaque Form XObject or raster scan fallback.
  - **Interactive WYSIWYG Editing Ribbon & Page Overlay:** Click any existing text block or table cell on a PDF to edit inline, change font size/bold/color, drag-to-reposition, delete/restore, add new Unicode text blocks, insert editable multi-row/column PDF tables, insert draggable PNG/JPEG images, run **PDF-Wide Find & Replace**, and apply directly to the open PDF or download a clean copy (`-duzenlenmis.pdf`).
- **Full Turkish UYAP Document Format (`.udf`) Support (`src/core/formats/udfCodec.ts`, `extendedCodecs.ts`, `localFolderIndexer.ts`):**
  - Native client-side import & export of Turkish Ministry of Justice **UYAP `.udf`** archives (`format_id="1.8"` ZIP containing `content.xml` with `<content><![CDATA[...]]></content>`, exact UTF-16 `startOffset`/`length` indices, alignments `0/1/2/3`, bold/italic/underline/strike/size/Java ARGB color, tables with `colspan`/`rowspan`, page margins/orientation, and safe raster images).
  - Automatically detects UYAP e-İmza (`sign.sgn`) and warns transparently that saving changes creates an unsigned new copy requiring re-signing in UYAP.
  - Open `.udf` files directly for rich editing, index them in Local Multi-Folder Search, and export edited `.udf` files back to genuine UYAP `.udf` OR convert seamlessly to `.pdf`, `.docx`, `.odt`, `.rtf`, `.epub`, `.html`, `.md`, or `.txt`.
### Fixed
- **DOMPurify Table Cell Span Preservation (`src/core/security/htmlSanitizer.ts`):** Added `ADD_URI_SAFE_ATTR` for `colspan`, `rowspan`, and `data-*` metadata attributes so strict `ALLOWED_URI_REGEXP` URL filtering never strips merged table cell spans during DOCX/ODT/HTML/UDF import.
- **Fresh Document Closure on Export Menus (`src/ui/StudioApp.tsx`):** Included `activeDoc` in Top Menu Bar memo dependencies so exports always target the currently active working document immediately after opening a `.udf`/`.docx`/`.odt` file.
### Verification
- Expanded automated suite to **68/68 Vitest unit tests** across 10 suites (`tests/pdf-edit-and-udf.test.ts` proves true `/Contents` stream excision with 0 old-text leaks + 2nd-pass re-editing + UYAP `.udf` round-trip/XSS/ZipGuard security) and **23/23 live Microsoft Edge E2E checks** (including live in-place PDF text+table editing and live UYAP `.udf` open/edit/export verification) with 0 console and 0 CSP errors.

## [1.0.2] - 2026-12-08
### Security
- **Untrusted SVG Sanitization (`htmlSanitizer.ts`, `StudioApp.tsx`, `WordEditorPane.tsx`):** Added `sanitizeSvgToString` stripping `<script>`, `<foreignObject>`, `onload`/`onerror`, and `javascript:` href payloads from imported `.svg` files before Blob URL preview or base64 editor insertion.
- **Opt-In AI Endpoint HTTPS & SSRF Hardening (`aiConnector.ts`):** Added `validateAiEndpointUrl` enforcing strictly `https:` for cloud API keys (blocking cleartext HTTP key leaks) and strictly loopback (`127.0.0.1`/`localhost`/`[::1]`) or `https:` for local endpoints (blocking SSRF & `file:`/`javascript:` schemes).
- **MV3 Service Worker IPC & Origin Guard (`background.ts`):** Enforced `sender.id === chrome.runtime.id` on `chrome.runtime.onMessage` and strict single-origin validation (`^https?://[^/*?\s#]+/\*$`) rejecting `<all_urls>` or wildcard host requests.
- **Exported Standalone HTML CSP & Link Validation (`documentExporters.ts`, `WordEditorPane.tsx`):** Re-sanitized Standalone HTML export body, validated `lang` attribute, injected strict `<meta http-equiv="Content-Security-Policy">`, validated Markdown links, and enforced Tiptap `Link` `isAllowedUri` protocol allowlist.
- **CSV Formula Injection Defense — CWE-1236 (`csvGuard.ts`, `pdfForms.ts`, `literatureMatrix.ts`, `glossary.ts`):** Neutralized leading spreadsheet formula characters (`=`, `+`, `@`, non-numeric `-`, `\t`, `\r`) across all CSV exports while preserving numeric negatives (`-42.5`).
- **Workspace Backup Prototype-Pollution & Path Guard (`workspaceStore.ts`):** Added JSON reviver stripping `__proto__`/`constructor`/`prototype`, strict array checks, and `assertSafeArchiveEntryPath` validation on `embeddedFiles` during `.antstudio.zip` restore.
- **Supply-Chain Audit:** Verified `npm audit` = **0 vulnerabilities** across 253 dependencies; expanded Vitest security suite to **61/61 passing tests** across 9 suites.

## [1.0.1] - 2026-12-07
### Fixed
- **Critical High-DPI PDF Clipping (`src/core/pdf/pdfViewerEngine.ts`):** Removed duplicate `ctx.setTransform(dpr, ...)` before `page.render({ transform: [dpr, ...] })` which previously scaled canvases by `dpr²` on 125%–200% Windows/macOS displays and chopped off the right & bottom edges of PDF pages. Verified mathematically in real Microsoft Edge at `deviceScaleFactor: 1.5`.
- **PDF.js v6 TextLayer Selection Alignment (`src/ui/styles/studio.css`):** Added official PDF.js v6 `.textLayer` CSS scaling variables (`--text-scale-factor`, `--font-height`, `--scale-x`, `--rotate`, `.markedContent`) so mouse text selection aligns pixel-for-pixel over rendered glyphs.
- **PDF Render Cancellation & Virtualization Stability (`PdfViewerPane.tsx`, `pdfViewerEngine.ts`, `LeftSidebar.tsx`):** Added synchronous cancel registration (`onRegisterCancel`), sequential per-canvas render queuing (eliminating concurrent canvas errors on fast zoom/rotate), white backdrop initialization on pages & thumbnails, and decoupled visible `currentPage` overlap tracking from the `±900px` virtualization preload buffer so off-screen pages never hijack the displayed page number.
- **Auto Fit-Width, Real Page Dimensions & CropBox Coordinates (`PdfViewerPane.tsx`, `pdfViewerEngine.ts`):** Newly opened PDFs now auto-fit cleanly to the real center pane width; `Fit Width` / `Fit Page` read true rotated page dimensions instead of hardcoded A4; text/link extraction uses `viewport.convertToViewportPoint` to support non-zero CropBox offsets (e.g., DergiPark journals).
- **Layout, Selection Popover & Shortcuts (`StudioApp.tsx`, `WordEditorPane.tsx`, `PdfViewerPane.tsx`):** Responsive initial pane widths for `<= 1400px` laptops, clean non-duplicated document switcher header, smarter floating selection popover placement, and wired `Ctrl++`/`Ctrl+-`/`Ctrl+0`/`PageUp`/`PageDown` shortcuts.

## [1.0.0] - 2026-12-07
### Added
- **Phase 4B — Native Client-Side XLSX & PPTX Codecs (`src/core/formats/extendedCodecs.ts`):**
  - **Excel Spreadsheet (`.xlsx`)** Zip-audited multi-sheet reader (`sharedStrings`, `inlineStr`, numeric/boolean cells, sparse column alignment, XSS-safe preview + one-click editable Word table import) paired with zero-CVE OOXML `.xlsx` Literature Matrix export.
  - **PowerPoint Presentation (`.pptx`)** Zip-audited slide-by-slide & speaker notes reader with HTML sanitization and text selection transfer.
  - Extended **Local Multi-Folder Full-Text Indexer** (`localFolderIndexer.ts`) to index `.odt`, `.epub`, `.xlsx`, and `.pptx` alongside PDF, DOCX, Markdown, TXT, and HTML.
- **Phase 8 — Production Optimization, Accessibility Audit, Security Fuzzing & Multi-Platform Packaging:**
  - **Code-Splitting & Lazy Modals (`vite.config.ts`, `StudioApp.tsx`):** Converted 8 heavy tool dialogs (`OcrStudioDialog`, `FormsSignDialog`, `RedactionDialog`, `BatchManagerDialog`, `AiAssistantDialog`, `LiteratureMatrixModal`, `VisualResearchBoardModal`, `DocumentCompareModal`) to `React.lazy` + Rolldown vendor groups, cutting main entry JS by **91%** (`3,271 kB` → `298.7 kB`).
  - **60× Faster Turkish-Aware Full-Text Search (`turkishLocale.ts`):** Added O(1)-allocation whole-string fast pre-filter — 500-document Turkish local search now completes in **`2.25 ms`** (vs 200 ms target SLA).
  - **CSS Zoom UX Fix (`studio.css`):** Changed `.pdf-scroll-container` to `align-items: safe center` so zoomed-in PDF pages never clip on the left edge.
  - **Security Fuzz Corpus & Full i18n Parity Suite (`tests/phase8-fuzz-and-packaging.test.ts`):** Tests malformed/empty/truncated PDF & ZIP fuzz inputs, ZIP path-traversal attacks across ODT/EPUB/XLSX/PPTX, recursive `tr-TR` ↔ `en-US` key parity (250+ keys), and the 500-doc `< 200 ms` search SLA.
  - **Live WCAG 2.2 AA Automated DOM Audit & Store Screenshots (`scripts/run-e2e-edge.mjs`):** Verifies `<html lang>`, skip link, all landmarks (`header`/`nav`/`main`/`aside`/`footer`), polite `aria-live`, 0 unlabeled buttons/inputs, and WCAG 2.2 target sizes in real Microsoft Edge; generates verified `1280×800` PNG store screenshots under `docs/screenshots/`.
  - **Multi-Browser Release Packager (`scripts/package-releases.mjs`, `npm run package:all`):** Produces verified SHA-256 ZIP packages for **Microsoft Edge MV3**, **Chrome MV3**, and **Firefox MV3** (adapted with `background.scripts` + `browser_specific_settings.gecko`), plus Tauri v2 desktop config (`desktop/tauri.conf.json`) and `MULTI_PLATFORM_PACKAGING.md`.
- **Verification:**
  - **56/56 Vitest tests** passing across 9 suites; **20/20 Microsoft Edge E2E checks** passing with 0 console and 0 CSP errors.

## [0.7.0] - 2026-12-07
### Added
- **Phase 4 — Extended Format Codecs (`src/core/formats/extendedCodecs.ts`):**
  - **OpenDocument Text (`.odt`)** native client-side import (Zip Bomb & path traversal audited) and export compatible with LibreOffice Writer and Microsoft Word.
  - **DRM-Free EPUB 3 (`.epub`)** sanitized multi-chapter reader tab (all XHTML scripts/event handlers stripped) + EPUB 3 e-book exporter.
  - **Rich Text Format (`.rtf`)** Unicode-safe exporter supporting full Turkish (`ğüşiöçĞÜŞİÖÇ`) escapes.
  - **CSV / TSV** structured table preview tab + one-click import as editable Word/Tiptap table.
- **Phase 3B — Advanced PDF Page Operations (`src/core/pdf/pdfAdvancedPages.ts`):**
  - **Odd / Even Page Splitter**, **2-Up Landscape Sheet Imposition** (safely handles blank pages without `/Contents`), **Book Two-Page Spread Splitter**, and **Blank & Duplicate Page Audit Detector**, all wired into the **Advanced Pages** tab of `PdfToolsDialog`.
- **Phase 7 — Professional Forms, Signatures, Physical Redaction, Batch Queue & Opt-In AI:**
  - **Interactive PDF AcroForms (`pdfForms.ts`, `FormsSignDialog.tsx`):** Inspect, validate required fields, fill, export CSV, flatten (removing all editable widgets), and create new interactive fields (text, checkbox, dropdown, radio, date, signature box).
  - **Visual Signatures & ECDSA P-256 Cryptographic Integrity Seal (`pdfSignatures.ts`):** Draw/upload/type visual signature stamps + offline WebCrypto ECDSA P-256 / SHA-256 tamper-detection seal (detects 1-byte edits mathematically) with explicit legal transparency disclaimer distinguishing local seals from Turkish Law 5070 e-İmza / eIDAS QES.
  - **Verified Physical Redaction & PII Scanner (`pdfRedaction.ts`, `RedactionDialog.tsx`):** Detects Turkish T.C. Kimlik No (official 11-digit checksum), Turkish IBAN, email, mobile phone, Luhn payment cards, and Turkish-insensitive custom terms; physically rasterizes redacted pages with opaque black pixel masks, destroys underlying text streams + Info/XMP metadata + JavaScript/attachments, and runs a post-redaction binary + PDF.js clean audit (`VERIFIED CLEAN`).
  - **Concurrent Batch Queue Manager (`batchQueue.ts`, `BatchManagerDialog.tsx`):** 1–4 worker concurrency, pause/resume/cancel, per-file error isolation, retry failed, non-destructive batch sanitize/watermark/page numbers/text extract/merge/custom rename pattern with ZIP archive output.
  - **Strictly Opt-In AI Assistant (`aiConnector.ts`, `AiAssistantDialog.tsx`):** 100% disabled by default; supports local Ollama/LM Studio and opt-in OpenAI/Gemini/Anthropic with WebCrypto AES-GCM-256 + PBKDF2 (100,000 iterations) API key vault, `<untrusted_document_data>` prompt-injection delimiters, explicit per-action user consent, single-origin host permission prompt in MV3, and clear `[AI]` labeling on approved inserts.
- **Verification:**
  - Expanded Vitest suite to **50/50 passing tests** across 8 suites and **17/17 Microsoft Edge E2E checks** with zero console or CSP errors.

## [0.5.0] - 2026-12-07
### Added
- **Phase 5 — 100% Offline TR+EN OCR & Scanned Document Engine:**
  - Local bundled `tesseract.js` v7 WASM worker + `tur.traineddata.gz` & `eng.traineddata.gz` (`Apache-2.0` / `MIT`, zero CDN requests, strict MV3 CSP compliant).
  - Pure Canvas image preprocessing pipeline: grayscale, shadow normalization, contrast stretch, 3×3 median denoise, Otsu optimal binarization, and horizontal-projection auto-deskew estimation.
  - Interactive OCR Studio dialog (`OcrStudioDialog.tsx`) with current page / page range / full document / image file modes, pause/resume/cancel controls, per-word confidence scoring, `< 75%` low-confidence warning flags, manual verification editor, automatic table detection, Searchable PDF generation (invisible Unicode Noto Sans text layer overlaid on original scan), Editor transfer, and editable DOCX export.
- **Phase 6 — Academic Research Suite:**
  - **Literature Review Matrix:** 13 default academic columns, add/delete/reorder columns, direct PDF-to-cell transfer from the floating selection toolbar, clickable source page backlinks, and real multi-format export to **XLSX** (custom zero-CVE OOXML writer), **CSV**, **DOCX**, **Landscape PDF**, and **JSON**.
  - **Visual Research Board:** Infinite zoomable dot-grid concept canvas supporting draggable Quote/Note/Hypothesis/Group cards, one-click PDF selection pinning with clickable PDF page backlinks, labeled SVG relationship arrows, and PNG/PDF export.
  - **Multi-Document Side-by-Side Comparison:** Word & line-level diff engine (`diff`, BSD-3-Clause) comparing open PDFs, Working Editor drafts, or local PDF/DOCX/MD/TXT files with synchronized scrolling, similarity stats, editor transfer, and Markdown report export.
  - **Local Multi-Folder Full-Text Indexer & Search:** Indexes explicitly user-selected local folders into IndexedDB v2 with instant Turkish (`I/İ/ı/i`) search, file type filter, author filter, and title-only mode.
- **Verification:**
  - Expanded Vitest suite to **40/40 passing tests** across 7 files, plus live Microsoft Edge E2E execution of offline TR+EN WASM OCR and all Phase 6 academic dialogs.

## [0.3.0] - 2026-12-07
### Added
- **Phase 1 — Core Platform & Edge Manifest V3 Extension:**
  - Centralized brand configuration (`src/config/brand.ts`), platform adapter (`src/platform/adapter.ts`), MV3 service worker (`src/extension/background.ts`) with minimal permissions (`storage`, `contextMenus`, on-demand `optional_host_permissions`), real pixel-exact PNG icons (`16/32/48/128`), strict CSP (`script-src 'self' 'wasm-unsafe-eval'`).
  - Desktop-class resizable 3-pane Studio UI (Top Menu Bar, 8-panel Left Navigation Sidebar, Center Multi-Tab Virtualized PDF & Multi-Format Viewer, Right Word-Like Editor, Bottom Status Bar, Command Palette `Ctrl+K`).
  - Full Turkish (`tr-TR`) & English (`en-US`) centralized i18n with RTL-ready logical CSS and 5 themes (Light, Dark, System, Reading Sepia, High Contrast).
- **Phase 2 — Bidirectional Research Transfer & Word-Like Editor:**
  - Floating Quick-Action Selection Menu on PDF selection with Smart Text Cleaner (rejoins hyphenated TR/EN words, unwraps hard line breaks, reconstructs 2-column reading order, strips optional headers/footers, Original vs Cleaned diff view).
  - Direct 1-click transfer (at cursor, end, start, under heading, new doc) with verified non-fabricated source metadata (PDF Info + DOI/ISBN/Year heuristics).
  - Clickable Bidirectional Source Quote cards inside Tiptap v3 Word Editor jumping directly back to exact PDF tab, page, and pulsed bounding-box coordinates (with Relocate Source flow if file was moved).
  - Rectangular Area Selection capturing high-DPI PNG images or coordinate-clustered editable tables.
  - Full Tiptap Word-like editor (formatting ribbon, tables, images, footnotes, auto TOC, APA 7/MLA/Chicago/Harvard/IEEE/Vancouver bibliography, Find & Replace, Page Setup, Paginated/Continuous/Focus modes, Print).
  - True editable OOXML `.docx` export & import with transparent Conversion Report (flagging VBA macros, SmartArt, Track Changes).
  - Unicode-safe PDF export with bundled unsubsetted Noto Sans TTF (`MIT AND OFL-1.1`) guaranteeing exact Turkish (`ğüşiöçĞÜŞİÖÇ`) visual rendering & text searchability.
  - Offline EN-TR academic glossary, Anki TSV & CSV flashcards, local Web Speech Read Aloud, BibTeX/RIS/CSL-JSON import/export.
  - IndexedDB auto-save, version snapshots, crash recovery, Recovery Trash bin, and portable `.antstudio.zip` workspace backups.
- **Phase 3A — Non-Destructive PDF Tools & Security Hardening:**
  - Merge PDFs, Split/Extract page ranges, Page Manager (reorder, rotate, delete, duplicate, insert blank), Unicode Watermark, Page Numbers & Headers/Footers, Images → PDF.
  - PDF Security & Metadata Inspector (detects `/JavaScript`, attachments, external links) and Privacy Metadata Sanitizer (strips Info dict, XMP metadata stream & `/OpenAction`).
  - Security guards: Native Sanitizer API / DOMPurify HTML sanitization, external URL allowlist + confirmation modal, path traversal guard, and Zip Bomb pre-decompression auditor.
- **Verification & Benchmarks:**
  - 34 automated Vitest unit, integration, round-trip, security & crash-recovery tests.
  - Real measured 10/100/500/1,000-page hardware benchmarks (`PERFORMANCE.md`).
  - Automated Microsoft Edge E2E verification suite (`scripts/run-e2e-edge.mjs`).

## [0.1.0-phase0] - 2026-12-07
### Added
- Phase 0 competitor research (19 products), 6 ADRs, threat model, privacy policy, license audit, and baseline project documentation.
