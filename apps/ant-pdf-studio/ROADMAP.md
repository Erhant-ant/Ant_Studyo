# Development Roadmap — Ant PDF Studio

Ant PDF Studio is developed in disciplined, verifiable phases. No phase is marked complete until its features genuinely work, pass automated tests, and match documentation.

---

## Phase 0 — Research & Architecture (`100%` Target in Initial Delivery)
- **Deliverables:** 19-product competitor analysis & feature matrix, technology & license audit, 6 Architecture Decision Records (ADRs), threat model & privacy design, master documentation suite.
- **Acceptance Criteria:** Every technology choice has verified SPDX licensing; all Section 4 MV3/PDF/DOCX/security constraints have concrete engineering designs.

## Phase 1 — Core Platform & Edge MV3 Extension (`100%` Target in Initial Delivery)
- **Deliverables:** Unpacked-loadable Edge MV3 extension (`manifest.json`, service worker, real PNG icons, right-click PDF link menu), desktop-grade Studio UI (top menu, resizable left sidebar, center multi-tab workspace, bottom status bar), virtualized `pdfjs-dist` viewer (zoom, fit, single/two-page/continuous, rotate, presentation, night reading, text selection, area capture, Turkish-aware search), `tr-TR`/`en-US` i18n, 5 themes (Light, Dark, System, Reading, High Contrast), IndexedDB persistence.
- **Acceptance Criteria:** Loads cleanly in Edge Developer Mode with zero console/CSP errors; smoothly opens 10–1,000 page PDFs; switches language/theme without losing open tabs.

## Phase 2 — Research Transfer & Word-Like Editor (`100%` Target in Initial Delivery — Highest Priority)
- **Deliverables:** Floating Quick-Action Selection Toolbar; Smart Text Cleaner (line breaks, hyphenation, multi-column sorting, Turkish Unicode, Original vs Cleaned diff toggle); 1-click transfer (cursor/end/start/under heading/new doc); Verified Metadata extraction (zero fabrication); Bidirectional clickable PDF coordinate backlinks with missing-file relocation; Area image & editable table capture; Tiptap Word-like editor (formatting, tables, images, footnotes, TOC, bibliography, find/replace, page setup, split/focus/paginated modes); True editable DOCX import/export with Conversion Report; Unicode-safe PDF/MD/HTML/TXT export; APA 7/MLA/Chicago/Harvard/IEEE/Vancouver citations + BibTeX/RIS/CSL-JSON; Offline EN-TR academic glossary & Anki/CSV flashcards; Read Aloud (OS Web Speech); Auto-save, version snapshots, trash recovery, portable `.antstudio.zip` workspaces.
- **Acceptance Criteria:** Round-trip DOCX tests verify real editable text/tables/headings (zero rasterized page hacks); Turkish `ğüşiöçĞÜŞİÖÇ` and `I/İ/ı/i` pass end-to-end; clicking citation links jumps to exact PDF page & bounding box; crash recovery restores edits.

## Phase 3 — Non-Destructive PDF Tools & Editing (`Core Tools Delivered; Deep Content-Stream Reflow in Phase 3B`)
- **Phase 3A (Delivered in Initial Release):** Non-destructive PDF merge, split/extract pages, delete/duplicate/insert blank/rotate/reorder pages, page numbering, header/footer, text watermark, metadata view/edit/sanitize, embedded annotation/highlight/sticky note management & export, PDF security inspection (JS/attachments/links).
- **Phase 3B (Planned — Requires PDFium/QPDF WASM or Native Module):** Deep in-place existing PDF text glyph reflow, image replacement/cropping inside existing content streams, lossless PDF structural compression/optimization, PDF structural repair, duplicate/blank page visual detection, book two-up scan splitting.
- **Acceptance Criteria:** Phase 3A operations never overwrite source files and produce valid, re-openable PDFs verified by automated tests.

## Phase 4 — Extended Multi-Format Adapters & Conversions (Planned)
- **Deliverables:** Native client-side or optional companion adapters for ODT, RTF, XLSX/ODS, PPTX/ODP, EPUB/FB2/DjVu, TIFF/HEIC/AVIF, LaTeX, bidirectional PDF↔XLSX/PPTX/EPUB conversion with conversion reports.
- **Acceptance Criteria:** Every added format accurately declares its 10 capability flags in `FORMAT_SUPPORT_MATRIX.md` and passes round-trip fidelity tests.

## Phase 5 — Offline OCR & Scanned Document Engine (Planned)
- **Deliverables:** Local modular Turkish (`tur`) + English (`eng`) + mixed (`tur+eng`) OCR via Web Worker WASM (`tesseract.js` / PaddleOCR companion), single-page/region/full/batch OCR, invisible searchable text layer injection, deskew/contrast/denoise preprocessing, confidence scoring, manual OCR verification editor, pause/cancel support.
- **Acceptance Criteria:** Scanned synthetic Turkish+English test PDFs become accurately searchable while displaying per-word confidence flags.

## Phase 6 — Advanced Academic Research Suite (Planned)
- **Deliverables:** Dedicated Literature Review Matrix (customizable columns, direct PDF-to-cell transfer, XLSX/CSV/DOCX/PDF/JSON export), Infinite Visual Research Canvas (LiquidText/MarginNote-style linked quote cards & concept maps), Side-by-Side Multi-Document Diff & Synchronized Scrolling (PDF↔PDF and PDF↔DOCX), Indexed Local Multi-Folder Full-Text Search Engine, opt-in Crossref/OpenAlex metadata verification & Zotero local bridge.
- **Acceptance Criteria:** 500-document indexed search executes locally under 200ms without uploading content.

## Phase 7 — Professional Security, Forms, Signatures, Batch & Optional AI (Planned)
- **Deliverables:** Interactive AcroForm filler & form creator, visual vs cryptographic X.509 digital signature signing/verification (explicit legal scope disclaimers), verified physical content-stream Redaction (audited to confirm zero residual text/metadata), PDF encryption/permissions via QPDF, Batch Queue Manager (pause/resume/priority/concurrency), strictly opt-in user-configured AI provider connectors (Ollama/LM Studio/OpenAI/Gemini/Claude with encrypted key storage & explicit consent).
- **Acceptance Criteria:** Redaction tests verify stripped sensitive strings cannot be extracted from raw PDF byte streams or text layers; AI remains 100% disabled by default.

## Phase 8 — Deep Optimization, Security Audit & Multi-Platform Distribution (Planned)
- **Deliverables:** Full WCAG 2.2 AA manual screen-reader audit, fuzz testing corpus, Edge Add-ons / Chrome Web Store / Firefox Add-ons submission packages, Tauri Windows/Linux/macOS desktop installers with secure allowlisted Native Messaging companion.
