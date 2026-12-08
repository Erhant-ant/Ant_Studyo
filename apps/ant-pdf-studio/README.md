# Ant PDF Studio

**Offline-first professional PDF editing, Word-compatible document authoring, and academic research workspace — built first as a Microsoft Edge Manifest V3 extension and architected for Chrome, Firefox, and standalone desktop apps.**

> **Centralized Brand Configuration:** The temporary product name **Ant PDF Studio** is managed centrally in [`src/config/brand.ts`](src/config/brand.ts) and can be updated across the entire application from one location.

---

## Core Principles

- **100% Offline-First:** Core viewing, text extraction, editing, DOCX/PDF export, citation formatting, and PDF manipulation run completely on your device.
- **Zero Subscriptions & Zero Mandatory Accounts:** No sign-in walls, no telemetry, no unauthorized document uploads.
- **Honest Engineering:** Every button, menu item, and format capability exposed in the UI genuinely works. Planned roadmap features are clearly marked in [`ROADMAP.md`](ROADMAP.md) and [`FORMAT_SUPPORT_MATRIX.md`](FORMAT_SUPPORT_MATRIX.md) rather than faked.
- **Data Safety First:** Continuous debounced auto-save to IndexedDB, version snapshots, soft-delete trash recovery, crash recovery, non-destructive PDF operations, and portable `.antstudio.zip` workspace backups.
- **Full Turkish (`tr-TR`) & English (`en-US`) Support:** Built-in i18n with Turkish `I / İ / ı / i` locale-aware search, Unicode Turkish PDF font embedding, and RTL-ready layout tokens.

---

## Key Capabilities (Current Release `v1.1.0` — Direct In-Place PDF Editing, UYAP `.udf` & Phases 0–8 Production Release)

1. **Virtualized Multi-Tab PDF & Document Viewer (`pdfjs-dist`):**
   - Multi-tab viewing, drag-and-drop, File System Access API + fallback picker.
   - Viewport-virtualized lazy canvas rendering for smooth performance on 500–1,000+ page documents.
   - Zoom, Fit Width/Page, Single/Two-Page/Continuous Scroll, Rotate, Presentation Mode, Night Reading Mode.
   - Full-text search (case-sensitive, whole-word, Turkish locale folding) with match list & jump-to-highlight.
   - Rectangular Area Selection tool (extract crisp image snippet or coordinate-clustered editable table directly into the editor).
2. **Research & Bidirectional Text Transfer System (Core Differentiator):**
   - Floating Quick-Action Selection Menu on PDF text selection.
   - **Smart Text Cleaning Engine:** Fixes broken PDF line wraps, rejoins hyphenated words (EN & TR), reconstructs multi-column reading order, strips headers/footers/page numbers, preserves Turkish Unicode, with toggleable side-by-side Original vs. Cleaned diff preview.
   - **Verified Metadata Extraction (Zero Fabrication):** Reads PDF Info/XMP + heuristic DOI/ISBN/Year extraction, clearly distinguishes auto-detected vs. verified fields, never invents missing metadata.
   - **Bidirectional Source Backlinks:** Clicking any transferred quote/citation in the right editor immediately opens the source PDF, navigates to the exact page, and highlights the exact bounding-box region—with source file relocation if moved.
   - **Citations & Reference Exchange:** APA 7, MLA, Chicago, Harvard, IEEE, Vancouver formatters + BibTeX (`.bib`), RIS (`.ris`), CSL-JSON import/export.
   - **Local Read Aloud & EN-TR Vocabulary Deck:** Offline Web Speech API narration + personal flashcard glossary with CSV/Anki TSV export.
3. **Word-Like Rich Document Editor (`Tiptap` / `ProseMirror`):**
   - Headings, fonts, sizes, bold/italic/underline/strike, sub/superscript, colors, highlight, alignment, spacing, lists, editable tables, images, links, footnotes, auto Table of Contents, Bibliography generator, Find & Replace, Page Setup (A4/A5/Letter), Split/Fullscreen/Focus/Paginated modes.
   - **True Editable DOCX Export & Import:** Generates genuine editable Word `.docx` files (never rasterized page images!) and imports `.docx` with an explicit Conversion Report flagging unsupported Word constructs.
   - **Unicode-Safe PDF Export (`pdf-lib` + `@pdf-lib/fontkit`):** Embeds full unsubsetted Noto Sans TTF so Turkish characters render and search accurately.
   - **Extended Format Interoperability (Phase 4):** Native client-side **Turkish UYAP `.udf`** (`format_id="1.8"`) read/edit/export (with `sign.sgn` e-İmza detection & cross-export to `.udf`/`.pdf`/`.docx`/`.odt`/`.rtf`/`.epub`/`.html`/`.md`/`.txt`), `.odt` import/export, DRM-free sanitized `.epub` reader & EPUB 3 export, Unicode Turkish `.rtf` export, `.csv`/`.tsv` and multi-sheet `.xlsx` editable table import, and `.pptx` slide & speaker notes reader.
4. **Direct In-Place PDF Content Editing & Non-Destructive PDF Tools:**
   - **Direct In-Place PDF Editor (`Edit PDF` / `PDF Düzenle`):** Edit, move, or delete existing PDF text directly in place without converting to DOCX—rewriting real PDF `/Contents` (`BT..ET`/`Tj`/`TJ`) streams with embedded Unicode Turkish Noto Sans (transparently disclosing opaque Form XObjects/raster scans), plus adding new text blocks, editable PDF tables, PNG/JPEG images, and full-PDF Find & Replace.
   - Merge PDFs, Split/Extract Page Ranges, Delete/Duplicate/Insert Blank/Rotate/Reorder pages, Page Numbers, Headers/Footers, Text Watermark, plus **Phase 3B Advanced Page Tools** (Odd/Even split, 2-Up landscape imposition, Book two-page spread splitter, Blank & Duplicate page detector).
   - Metadata Inspector/Editor & Privacy Metadata Sanitizer; Security Inspector checking for PDF JavaScript, attachments, and external links.
5. **100% Offline TR+EN OCR Studio & Searchable PDF (Phase 5):**
   - Bundled local `tesseract.js` v7 WASM worker + Turkish (`tur`) & English (`eng`) LSTM traineddata (zero CDN downloads, strict MV3 CSP compliant).
   - Pure Canvas scan preprocessing (contrast stretch, shadow normalization, 3×3 median denoise, Otsu binarization, auto-deskew), pause/resume/cancel, per-word confidence verification editor flagging `< 75%` words, automatic table detection, invisible-layer **Searchable PDF** creation, and DOCX/Editor transfer.
6. **Academic Research Suite (Phase 6):**
   - **Literature Review Matrix:** 13 default academic columns, add/delete/reorder columns, direct PDF-to-cell transfer, clickable PDF backlinks, and exports to **XLSX**, **CSV**, **DOCX**, **PDF**, and **JSON**.
   - **Visual Research Board:** Infinite zoomable concept & quote canvas with draggable cards, clickable PDF quote backlinks, labeled SVG arrows, and PNG/PDF export.
   - **Multi-Document Comparison:** Side-by-side synchronized diff (PDF↔PDF, PDF↔DOCX, PDF↔Draft) with word/line statistics and Markdown report export.
   - **Local Multi-Folder Full-Text Search:** User-permitted local folder indexing in IndexedDB with instant Turkish (`I/İ/ı/i`) search, file-type, and author filters.
7. **Professional PDF Forms, Signatures, Verified Physical Redaction, Batch Queue & Opt-In AI (Phase 7):**
   - **Interactive AcroForms:** Inspect, validate required fields, fill, flatten to non-editable PDF, export CSV, and create new form fields (text, checkbox, dropdown, radio, date, signature box).
   - **Visual Signatures & ECDSA P-256 Integrity Seal:** Draw/upload/type visual signatures + offline WebCrypto ECDSA P-256 / SHA-256 tamper-detection seal (explicitly distinguished from legally qualified 5070 e-İmza / eIDAS QES).
   - **Verified Physical Redaction & PII Scanner:** Scans T.C. Kimlik (official checksum), TR IBAN, email, phone, Luhn card & custom terms; physically rasterizes black masks, strips underlying text streams/metadata, and runs a post-redaction PDF.js + binary leak audit.
   - **Concurrent Batch Queue Manager:** Non-destructive multi-PDF queue (1–4 workers, pause/resume/cancel, retry failed, ZIP output).
   - **Strictly Opt-In AI Assistant:** Disabled by default; supports local Ollama/LM Studio and optional cloud APIs with AES-GCM-256 PBKDF2 key encryption, prompt-injection delimiters, and mandatory per-action consent.
8. **Production Optimization, Accessibility & Multi-Platform Packaging (Phase 8):**
   - Modular code-splitting & lazy dialogs (-91% startup JS chunk), `2.25 ms` 500-document Turkish local search, live WCAG 2.2 AA Edge accessibility audit, automated Edge/Chrome/Firefox MV3 release packaging (`npm run package:all`), and Tauri v2 desktop configuration (`desktop/tauri.conf.json`).

---

## Quick Start

```bash
# Install dependencies
npm install

# Run local web development studio
npm run dev

# Build unpacked Microsoft Edge Manifest V3 extension into dist/
npm run build

# Run unit, integration, security & round-trip tests
npm test

# Run real synthetic PDF & 500-doc search benchmarks
npm run bench

# Generate verified Edge, Chrome & Firefox MV3 store ZIP packages + SHA256SUMS
npm run package:all
```

To load the unpacked extension into Microsoft Edge, follow [`EDGE_INSTALLATION.md`](EDGE_INSTALLATION.md). For Chrome, Firefox MV3, and Tauri v2 desktop builds, see [`MULTI_PLATFORM_PACKAGING.md`](MULTI_PLATFORM_PACKAGING.md).

---

## Project Documentation Map

- [`ARCHITECTURE.md`](ARCHITECTURE.md) — System design, data flows, and ADRs (`docs/adr/`)
- [`docs/COMPETITOR_ANALYSIS.md`](docs/COMPETITOR_ANALYSIS.md) — 19-product competitor research & feature matrix
- [`ROADMAP.md`](ROADMAP.md) — Phased delivery plan (Phases 0–8) & acceptance criteria
- [`FEATURES.md`](FEATURES.md) — Honest inventory of implemented vs. planned capabilities
- [`FORMAT_SUPPORT_MATRIX.md`](FORMAT_SUPPORT_MATRIX.md) — Per-format capability matrix (10 dimensions)
- [`SECURITY.md`](SECURITY.md) / [`PRIVACY.md`](PRIVACY.md) / [`THREAT_MODEL.md`](THREAT_MODEL.md) — Security controls, privacy guarantees & threat model
- [`TEST_PLAN.md`](TEST_PLAN.md) & [`PERFORMANCE.md`](PERFORMANCE.md) — Verification suite & measured hardware benchmarks
- [`DEVELOPMENT_STATUS.md`](DEVELOPMENT_STATUS.md) & [`CHANGELOG.md`](CHANGELOG.md) — Live progress report & change history
- [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md) — Audited open-source dependency license register
- [`USER_GUIDE_TR.md`](USER_GUIDE_TR.md) & [`USER_GUIDE_EN.md`](USER_GUIDE_EN.md) — User guides in Turkish and English
- [`EDGE_INSTALLATION.md`](EDGE_INSTALLATION.md) & [`CHROMEWEBSTORE.md`](CHROMEWEBSTORE.md) — Extension loading & store readiness
