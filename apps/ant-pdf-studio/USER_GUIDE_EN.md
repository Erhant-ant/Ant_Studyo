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
- Open PDF, DOCX, Markdown, TXT, HTML, Images, BibTeX, RIS, or CSL-JSON files via **File → Open**, toolbar controls, or **Drag & Drop** anywhere into the studio window.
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

## 5. Non-Destructive PDF Tools, Offline OCR & Security
- Merge PDFs, split/extract page ranges, delete/duplicate/insert blank/rotate/reorder pages, add page numbers, headers/footers, and watermarks—always outputting a verified new file without mutating your original.
- **Tools → Offline OCR (TR / EN) & Searchable PDF:** Recognize scanned PDFs or images locally in a WASM worker (Turkish, English, or mixed), apply preprocessing (contrast, shadow reduction, denoise, Otsu binarization, auto-deskew), review low-confidence words (`< 75%`), and export a **Searchable PDF** (invisible Unicode layer preserving the original scan), transfer to the Editor, or export **DOCX**.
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
