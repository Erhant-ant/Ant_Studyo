# Ant PDF Studio — User Guide (English)

## 1. Overview

**Ant PDF Studio** is an offline-first, subscription-free, zero-account PDF editing, Word-compatible authoring, and academic research workspace. Your documents never leave your device unless you explicitly initiate an action.

### Workspace Layout
- **Top Menu Bar:** File, Edit, View, Insert, Convert, Tools, Research, Security, Window, Help, and the Command Palette (`Ctrl+K`).
- **Left Navigation Sidebar:** Page Thumbnails, Outline (TOC), Bookmarks, Document Search, Highlights & Notes, Citation Library, EN-TR Vocabulary Deck, and Workspaces.
- **Center Document Workspace:** Multi-tab, viewport-virtualized PDF & document viewer.
- **Right Authoring Workspace:** Word-like rich document editor with DOCX/PDF export, footnotes, TOC, and citations.
- **Bottom Status Bar:** Page number, zoom ratio, word & character counts, auto-save status, offline indicator, and cancellable task status.

## 2. Opening Documents
- Open PDF, UYAP `.udf`, DOCX, ODT, EPUB, XLSX, PPTX, Markdown, TXT, HTML, Images, BibTeX, RIS, or CSL-JSON files via **File → Open**, toolbar controls, or **Drag & Drop** anywhere into the studio window.
- Right-click any web PDF link in Microsoft Edge and select **"Open in Ant PDF Studio"** (explicit confirmation is required before fetching any remote URL).

## 3. Research & Bidirectional Quote Transfer
1. Select text on any PDF page to summon the **Floating Quick-Action Menu**.
2. **Smart Text Cleaning:** Rejoins broken hard line wraps and hyphenated words, reconstructs multi-column reading order, and preserves Unicode & Turkish characters. Toggle cleaning or inspect the **Original vs. Cleaned** side-by-side comparison at any time.
3. **Transfer / Transfer with Source:** Insert directly at the editor cursor, end of document, start of document, under a specific heading, or into a new document—without overwriting existing work or switching screens.
4. **Bidirectional Source Backlinks:** Click any citation badge inside the Right Editor to jump immediately back to the source PDF tab, exact page, and highlighted bounding-box region. If the source file was moved or closed, Ant PDF Studio offers a one-click **Relocate Source** flow.
5. **Area & Table Capture:** Enable **Area Select** in the viewer toolbar and drag a rectangle over charts, figures, or tables to capture either a crisp PNG image or a coordinate-clustered editable Word table.

## 4. Word-Like Editor & True DOCX / PDF Interoperability
- Format text with fonts, sizes, styles, colors, alignment, spacing, lists, editable tables, images, footnotes, automatic TOC, Bibliography (APA 7, MLA, Chicago, Harvard, IEEE, Vancouver), and switch between Split, Focus, Fullscreen, Paginated Word View, and Continuous modes.
- **Editable DOCX Export & Import:** Exports genuine OOXML `.docx` documents (never rasterized page screenshots). Importing `.docx` generates a transparent **Conversion Report** if unsupported Word features (macros, SmartArt, revisions) are detected.
- **Unicode PDF Export:** Embeds open-source Noto Sans so international & Turkish characters render and search accurately.

## 5. Direct In-Place PDF Editing, UYAP `.udf`, Non-Destructive PDF Tools, OCR & Security
- **Direct In-Place PDF Content Editing (`Edit PDF` / `Edit → Edit PDF Content`):** Edit text, tables, and images directly inside any loaded PDF without converting to DOCX. Click **Edit PDF** in the viewer toolbar to reveal interactive text blocks: click to edit text inline, adjust font size/bold/color, drag to reposition, delete/restore, insert **+ Text**, **+ Table**, or **+ Image (PNG/JPG)**, or run **PDF Find & Replace** across all pages. Clicking **Apply to PDF** or **Apply & Download** excises edited/deleted text operators directly from real PDF `/Contents` (`BT..ET`/`Tj`/`TJ`) streams and writes Unicode Turkish/English replacement text (opaque Form XObjects or scanned rasters are transparently disclosed).
- **Turkish UYAP `.udf` Support:** Open Turkish Ministry of Justice UYAP `.udf` archives directly into the rich Working Editor with full preservation of Turkish text, alignments, styles, and tables (`colspan`/`rowspan`), edit freely, and export back to genuine UYAP `format_id="1.8"` `.udf` (**File → Export as UYAP UDF (.udf)**) or any other format (`.pdf`, `.docx`, `.odt`, `.rtf`, `.epub`, `.html`, `.md`, `.txt`). Signed `.udf` files (`sign.sgn`) are automatically detected with a clear warning that saving edits produces an unsigned new copy.
- Merge PDFs, split/extract page ranges, delete/duplicate/insert blank/rotate/reorder pages, add page numbers, headers/footers, watermarks, and run **Advanced Page Tools** (Odd/Even split, 2-Up sheets, Book two-page spread split, Blank & Duplicate page audit)—always outputting a verified new file without mutating your original.
- **Extended Formats (Phase 4):** Native client-side `.odt` import/export, DRM-free sanitized `.epub` reader & EPUB 3 export, Unicode Turkish `.rtf` export, and `.csv`/`.tsv` one-click editable table import.
- **Tools → Offline OCR (TR / EN) & Searchable PDF:** Recognize scanned PDFs or images locally in a WASM worker (Turkish, English, or mixed), apply preprocessing (contrast, shadow reduction, denoise, Otsu binarization, auto-deskew), review low-confidence words (`< 75%`), and export a **Searchable PDF** (invisible Unicode layer preserving the original scan), transfer to the Editor, or export **DOCX**.
- **Tools → PDF Forms & Signatures / Integrity Seal (Phase 7):** Inspect, validate, fill, flatten, or export CSV from AcroForms; create new interactive fields; place visual signatures or generate/verify offline **ECDSA P-256 Cryptographic Integrity Seals** detecting 1-byte tampering (with explicit legal notice distinguishing local seals from eIDAS QES / Turkish Law 5070 e-İmza).
- **Security → Permanent Physical Redaction & PII Scanner (Phase 7):** Scan T.C. Kimlik (checksum-validated), TR IBAN, email, phone, Luhn payment cards, and custom terms; physically rasterize black masks to destroy underlying text streams & metadata, followed by an automated post-redaction binary + PDF.js clean audit.
- **Tools → Batch Processing & Task Queue (Phase 7):** Run 1–4 concurrent workers with pause/resume/cancel, error isolation, and ZIP packaging across multiple PDFs (sanitize, watermark, page numbers, text extract, merge, or custom batch rename).
- **Research → Opt-In AI Assistant (Phase 7):** 100% disabled by default. Supports local Ollama/LM Studio and opt-in cloud APIs with AES-GCM-256 encrypted key storage, prompt-injection delimiters, and explicit per-action consent.
- **Research Menu (Phase 6):** Use the 13-column customizable **Literature Review Matrix** (direct PDF-to-cell transfer + XLSX/CSV/DOCX/PDF/JSON export), the infinite **Visual Research Board** (draggable quote/note/hypothesis cards with PDF backlinks + PNG/PDF export), **Multi-Document Comparison** (synchronized diff + Markdown report), and **Local Multi-Folder Full-Text Search** inside explicitly chosen folders.
- Use **Security → Document Security & Metadata Inspector** to audit loaded PDFs for embedded JavaScript, attachments, external links, and metadata leaks, and export a sanitized metadata-stripped copy.

## 6. Auto-Save, Crash Recovery & Portable Backups
- All documents auto-save continuously to local IndexedDB with version snapshots and a soft-delete Trash bin.
- Protect against browser storage clearing with **File → Export Workspace Backup (`.antstudio.zip`)**, choosing whether to bundle source PDFs inside the archive.

## 7. Keyboard Shortcuts
- `Ctrl+K`: Command Palette
- `Ctrl+O`: Open Document
- `Ctrl+F`: Search in PDF
- `Ctrl+S`: Create Version Snapshot
- `Ctrl++` / `Ctrl+-` / `Ctrl+0`: Zoom In / Out / Reset
- `PageUp / PageDown`: Previous / Next Page
- `Esc`: Close dialog or exit Presentation Mode
