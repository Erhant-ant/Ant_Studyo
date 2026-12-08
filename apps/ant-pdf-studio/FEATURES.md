# Feature Inventory — Ant PDF Studio

> **Honesty Rule:** Every feature marked `Implemented` is backed by working code and exposed in the UI. Features marked `Planned` are NOT presented as fake buttons in the UI.

## Summary Legend
- **Implemented:** Fully built, wired to real backend/client logic, verified by tests.
- **Partial (Explicit Scope):** Working core subset implemented; documented technical boundaries clearly communicated to users.
- **Planned:** Scheduled in `ROADMAP.md`; intentionally omitted from active menus until implemented.

| Module | Feature | Status | Notes |
|---|---|---|---|
| **Core Platform** | Centralized brand config (`src/config/brand.ts`) | Implemented | Rename product globally from one file |
| **Core Platform** | Microsoft Edge Manifest V3 extension (`dist/`) | Implemented | Unpacked developer-mode loadable; minimal permissions |
| **Core Platform** | Context menu "Open PDF link in Ant PDF Studio" | Implemented | Explicit consent before any remote fetch |
| **Core Platform** | Desktop-class resizable/collapsible 3-pane Studio UI | Implemented | Top Menu, Left Sidebar, Center Viewer, Right Editor, Status Bar |
| **Core Platform** | Themes: Light, Dark, System, Reading (Sepia), High Contrast | Implemented | CSS `color-scheme` + accessible contrast tokens |
| **Core Platform** | Full i18n: Turkish (`tr-TR`) & English (`en-US`), RTL-ready | Implemented | Runtime switching preserves open tabs & editor state |
| **Core Platform** | Command Palette (`Ctrl+K`) & Keyboard Shortcuts | Implemented | Full keyboard navigability |
| **PDF Viewer** | Multi-tab document viewing & drag-and-drop | Implemented | PDF, DOCX, Markdown, TXT, HTML (sanitized), Images |
| **PDF Viewer** | Virtualized lazy canvas rendering (`pdfjs-dist` Worker) | Implemented | Renders visible pages ± buffer; evicts distant canvases |
| **PDF Viewer** | Zoom, Fit Width/Page, Single/Two-Page/Continuous, Rotate | Implemented | Smooth zoom & layout modes |
| **PDF Viewer** | Presentation / Fullscreen mode & Night Reading mode | Implemented | Keyboard arrow navigation |
| **PDF Viewer** | Document Search (Case, Whole Word, Turkish `I/İ/ı/i`) | Implemented | Aggregated results panel + page jump & highlight |
| **PDF Viewer** | Last-read page recall & session restore | Implemented | Persisted in IndexedDB |
| **PDF Viewer** | Text Selection & Rectangular Area Selection | Implemented | Image capture & coordinate-clustered table extraction |
| **PDF Viewer** | Safe external link handling | Implemented | Rejects unsafe schemes; prompts before opening external URLs |
| **Research Transfer** | Floating Quick-Action Selection Menu | Implemented | Customizable actions on PDF selection |
| **Research Transfer** | 1-click Transfer (Cursor, End, Start, Under Heading, New Doc) | Implemented | Never overwrites existing prose or switches screens |
| **Research Transfer** | Smart Text Cleaner (Line wrap, Hyphenation, Columns, TR) | Implemented | Toggleable + Original vs Cleaned comparison preview |
| **Research Transfer** | Verified Source Metadata Extraction (PDF Info/DOI/ISBN/Year) | Implemented | Never fabricates missing fields; user-editable & verifiable |
| **Research Transfer** | Bidirectional Clickable Source Backlinks | Implemented | Jumps to PDF tab + page + bounding-box highlight; supports file relink |
| **Research Transfer** | Image & Editable Table Capture from PDF Area | Implemented | High-DPI PNG or structured editable Tiptap table |
| **Research Transfer** | Citation Styles (APA 7, MLA, Chicago, Harvard, IEEE, Vancouver) | Implemented | Deterministic CSL-model formatter + inline & bibliography insert |
| **Research Transfer** | BibTeX (`.bib`), RIS (`.ris`), CSL-JSON Import/Export | Implemented | Interoperable with Zotero & academic tools |
| **Research Transfer** | Local Read Aloud (OS Web Speech API, TR/EN, speed) | Implemented | 100% local OS voices |
| **Research Transfer** | Offline EN-TR Academic Glossary & Flashcards (CSV/Anki TSV) | Implemented | Save unknown words + export to Anki |
| **Word Editor** | Rich formatting (fonts, sizes, styles, colors, alignment, lists) | Implemented | Tiptap v3 / ProseMirror |
| **Word Editor** | Tables, Images, Links, Footnotes, Auto TOC, Page Breaks | Implemented | Full interactive authoring |
| **Word Editor** | Find & Replace, Page Setup (A4/A5/Letter/Margins), Print | Implemented | Real print stylesheet & paginated/continuous/focus/fullscreen modes |
| **Word Editor** | True Editable DOCX Export & Import + Conversion Report | Implemented | Genuine OOXML text/tables/headings; flags unsupported Word elements |
| **Word Editor** | Unicode-Safe PDF Export (Noto Sans embedded), MD, HTML, TXT | Implemented | Full Turkish `ğüşiöçĞÜŞİÖÇ` fidelity |
| **PDF Tools** | Merge PDFs, Split/Extract Range, Delete/Duplicate/Blank/Rotate/Reorder | Implemented | Non-destructive via `pdf-lib`; always outputs verified new copy |
| **PDF Tools** | Add Page Numbers, Headers/Footers, Text Watermark | Implemented | Unicode-safe via embedded Noto Sans |
| **PDF Tools** | Metadata View/Edit & Privacy Sanitizer + Security Inspector | Implemented | Detects PDF JS, attachments, external links; strips metadata |
| **PDF Tools** | Highlights, Sticky Notes, Color Categories, Filter & Export | Implemented | Stored per document & exportable to Markdown/JSON/PDF annotations |
| **PDF Tools** | Advanced Page Tools (Odd/Even Split, 2-Up Sheets, Book Spread Split, Blank/Duplicate Audit) | Implemented | Non-destructive client-side page reorganization & scan splitting |
| **PDF Tools** | Direct In-Place PDF Content Editor (Text, Tables, Images & Find/Replace) | Implemented | Rewrites real PDF `/Contents` (`BT..ET`/`Tj`/`TJ`) streams with Unicode Noto Sans (NOT white-box fakery); supports editing/moving/deleting existing text, inserting tables & PNG/JPG images, and PDF-wide Find & Replace; transparently discloses opaque Form XObjects/scans |
| **Data Safety** | Auto-save, Version Snapshots, Crash Recovery, Trash Bin | Implemented | IndexedDB + `beforeunload` dirty guard |
| **Data Safety** | Workspaces & Portable `.antstudio.zip` Backup/Restore | Implemented | Optional source PDF bundling |
| **OCR** | Local TR+EN OCR (`tur`, `eng`, `tur+eng`) in offline WASM worker | Implemented | Zero CDN downloads; pause/resume/cancel controls |
| **OCR** | Image preprocessing (contrast, shadow, 3×3 denoise, Otsu binarize, auto-deskew) | Implemented | Pure client-side pixel pipeline |
| **OCR** | Searchable PDF generation (invisible Unicode text layer), DOCX export, Table detect | Implemented | Preserves original scan + flags low-confidence words (< 75%) |
| **Academic Suite** | Literature Review Matrix (13 default cols + add/delete/reorder + direct PDF-to-cell) | Implemented | Exports to real OOXML XLSX, CSV, DOCX, PDF, JSON |
| **Academic Suite** | Infinite Visual Research Board (draggable quote/note/hypothesis cards + arrows) | Implemented | Clickable backlinks to PDF pages + PNG/PDF export |
| **Academic Suite** | Multi-Document Side-by-Side Comparison (PDF↔PDF, PDF↔DOCX, PDF↔Draft) | Implemented | Synchronized scroll, word/line diff stats, Markdown report |
| **Academic Suite** | Local Multi-Folder Full-Text Document Indexer & Search (Turkish-aware) | Implemented | User-permitted folders only; type/author/title filters |
| **Extended Formats** | UYAP `.udf` (Read, Edit & Multi-Format Export), ODT Import/Export, DRM-Free EPUB 3 Reader/Export, Unicode RTF Export, CSV/TSV Tables, XLSX Multi-Sheet Reader/Export, PPTX Slide & Notes Reader | Implemented | Full Turkish UYAP `format_id="1.8"` import/edit/export (detects `sign.sgn` e-İmza, exports to `.udf`/`.pdf`/`.docx`/`.odt`/`.rtf`/`.epub`/`.html`/`.md`/`.txt`); Zip Bomb & XSS audited; 1-click CSV/XLSX → editable Word table; local folder indexed |
| **Pro Tools (Phase 7)** | Interactive AcroForms (Fill, Validate, Create, Flatten, Export CSV) | Implemented | Supports text, checkbox, dropdown, radio, date & signature fields |
| **Pro Tools (Phase 7)** | Visual Signatures & ECDSA P-256 Cryptographic Integrity Seal | Implemented | Detects 1-byte tampering mathematically; explicit 5070 / eIDAS QES legal disclaimer |
| **Pro Tools (Phase 7)** | Verified Physical Redaction & PII Scanner (T.C. Kimlik, IBAN, Email, Phone, Card, Custom) | Implemented | Destroys underlying text streams + metadata via rasterized masking & runs clean binary/PDF.js audit |
| **Pro Tools (Phase 7)** | Concurrent Batch Processing & Task Queue Manager (1–4 Workers, Pause/Cancel/ZIP) | Implemented | Non-destructive batch sanitize, watermark, page numbers, text extract, merge & rename |
| **Optional AI (Phase 7)** | Strictly Opt-In AI Assistant (Ollama, LM Studio, OpenAI, Gemini, Claude) | Implemented | 100% disabled by default; AES-GCM-256 key vault, prompt-injection defense, per-action consent |
| **Production & Packaging (Phase 8)** | Code-Split Lazy Chunks (-91% Entry JS), Security Fuzz Corpus, Live WCAG 2.2 AA Audit, Multi-Browser Edge/Chrome/Firefox MV3 Packager & Tauri v2 Config | Implemented | Verified `1280×800` store screenshots, `npm run package:all` SHA-256 ZIP archives, `2.25 ms` 500-doc search |
