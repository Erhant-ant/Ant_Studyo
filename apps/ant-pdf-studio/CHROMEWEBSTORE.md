# Chrome Web Store & Edge Add-ons Listing — Ant PDF Studio

> Last Updated: 2026-12-08

## Store Listing

**Extension Name** [REQUIRED]
Ant PDF Studio

**Short Description** [REQUIRED]
Offline PDF viewer, non-destructive PDF tools, Word-compatible DOCX editor, and bidirectional academic quote transfer workspace.

**Detailed Description** [REQUIRED]
Ant PDF Studio combines a fast, private PDF workspace with a full Word-compatible document editor and research citation tools—all running completely offline inside your browser with zero mandatory accounts or subscriptions.

Read and manage documents side by side:
Open multiple PDF, DOCX, Markdown, plain text, and image files in tabs. Navigate large multi-hundred-page PDFs smoothly with zoom, fit-to-width, single or two-page views, rotation, presentation mode, night reading mode, bookmarks, page thumbnails, and full-text search with full Turkish and English support.

Research and transfer text without manual cleanup:
Select any passage in a PDF to open a quick-action toolbar. Automatically clean broken PDF line wraps and hyphenated words, inspect a side-by-side diff, and transfer quotes directly into the right-hand document editor with verified source metadata and page numbers. Click any citation inside your draft to jump directly back to the exact page and highlighted passage in the source PDF. Capture visual regions as crisp images or structured editable tables.

Write, format, and export real editable DOCX and PDF files:
Draft reports, theses, and notes with headings, styles, tables, images, footnotes, automatic tables of contents, and formatted bibliographies (APA 7, MLA, Chicago, Harvard, IEEE, Vancouver). Import and export genuine editable DOCX files alongside a clear conversion report, or export Unicode-safe PDFs, Markdown, HTML, BibTeX, RIS, and CSL-JSON.

Non-destructive PDF tools and privacy controls:
Merge PDFs, split or extract page ranges, rotate, reorder, insert blank pages, add page numbers, headers, footers, or watermarks—always creating a clean copy without modifying your original file. Inspect documents for hidden metadata, embedded JavaScript, attachments, and external links, and export a metadata-sanitized copy.

Privacy-first by design:
Your documents are never uploaded to external servers, never tracked, and require no account. Workspaces auto-save locally with version history, trash recovery, and portable ZIP backups you control.

**Category** [REQUIRED]
Productivity

**Single Purpose** [REQUIRED]
View, annotate, and transform PDFs offline while writing Word-compatible research documents linked directly to source PDF passages.

**Primary Language** [REQUIRED]
English (with full built-in Turkish `tr-TR` and English `en-US` UI support)

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|---|---|---|---|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | `public/icons/icon-128.png` |
| Toolbar Icon 48 | 48×48 PNG | ✅ Ready | `public/icons/icon-48.png` |
| Toolbar Icon 32 | 32×32 PNG | ✅ Ready | `public/icons/icon-32.png` |
| Toolbar Icon 16 | 16×16 PNG | ✅ Ready | `public/icons/icon-16.png` |
| Screenshot 1 [REQUIRED] | 1280×800 PNG | ✅ Ready | `docs/screenshots/store-studio-split-tr.png` |
| Screenshot 2 [RECOMMENDED] | 1280×800 PNG | ✅ Ready | `docs/screenshots/store-studio-dark-en.png` |

## Permissions Justification

| Permission | Type | Justification |
|---|---|---|
| `storage` | permissions | Stores user UI preferences locally (selected interface language, visual theme, layout settings, and recent session pointers) across browser restarts. |
| `contextMenus` | permissions | Adds a right-click context menu entry ("Open in Ant PDF Studio") on web links so users can explicitly open a linked PDF in the Ant PDF Studio viewer tab. |
| `https://*/*`, `http://*/*` | optional_host_permissions | Never requested at install time. Requested on demand for a single origin only when the user explicitly clicks confirm to fetch a specific web PDF link or sends an opt-in passage to a user-configured AI provider endpoint. |

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** No

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL** [REQUIRED]
*Publish [`PRIVACY.md`](PRIVACY.md) at a public HTTPS URL prior to store submission.*

## Distribution

**Visibility**: Public  
**Regions**: All regions

## Developer Info

**Publisher Name** [REQUIRED]: *TBD by project owner prior to store submission*  
**Contact Email** [REQUIRED]: *TBD by project owner prior to store submission*  
**Support URL / Email** [RECOMMENDED]: *Repository Issues URL*  
**Homepage URL** [RECOMMENDED]: *Project Homepage URL*

## Version History

| Version | Date | Changes | Status |
|---|---|---|---|
| `1.1.0` | 2026-12-08 | Added Direct In-Place PDF Content Editing (real `/Contents` stream `BT..ET`/`Tj`/`TJ` text rewrite, drag/move, delete, add text/tables/PNG-JPG images, full-PDF Find & Replace) and full Turkish UYAP `.udf` (`format_id="1.8"`) read/edit/multi-format export with `sign.sgn` e-İmza detection (68/68 Vitest + 23/23 Edge E2E) | Release Ready |
| `1.0.2` | 2026-12-08 | Defense-in-depth security hardening: SVG sanitization, AI endpoint HTTPS/loopback SSRF guard, MV3 IPC sender & single-origin guard, Standalone HTML CSP header, CSV CWE-1236 formula injection defense, workspace restore prototype-pollution guard, 0 npm CVEs (61/61 Vitest + 21/21 Edge E2E) | Release Ready |
| `1.0.1` | 2026-12-07 | Fixed critical High-DPI (125%–200%) double-DPR PDF canvas clipping, added PDF.js v6 TextLayer pixel-alignment CSS, sequential cancelable canvas render queue, accurate visible-viewport page tracking, auto Fit-Width on open, CropBox coordinate projection, and verified High-DPI 150% Edge pixel audit | Release Ready |
| `1.0.0` | 2026-12-07 | Production release: XLSX/PPTX readers, 91% smaller code-split startup bundle, 2.25ms 500-doc Turkish search, security fuzz corpus, live WCAG 2.2 AA audit, verified 1280×800 store screenshots, and automated Edge/Chrome/Firefox MV3 + Tauri v2 multi-platform packaging | Release Ready |
| `0.7.0` | 2026-12-07 | Added Phase 4 extended codecs (ODT/EPUB/RTF/CSV), Phase 3B advanced page tools (Odd/Even, 2-Up, Book Spreads, Blank/Duplicate), and Phase 7 Pro Tools (AcroForms, Visual + ECDSA P-256 Integrity Seal, Verified Physical Redaction + PII Scanner, Concurrent Batch Manager, Strictly Opt-In AES-GCM-256 AI Connector) | Draft |
| `0.5.0` | 2026-12-07 | Added Phase 5 offline TR+EN OCR & Searchable PDF and Phase 6 Academic Research Suite (Literature Matrix + XLSX, Visual Research Board, Multi-Doc Diff, Local Folder Index Search) | Draft |
| `0.3.0` | 2026-12-07 | Phases 0–3A verified build: Edge MV3 extension, virtualized PDF viewer, bidirectional research transfer, Word-like DOCX editor, non-destructive PDF tools & security inspector | Draft |

## Review Notes

### Known Issues / Limitations
- Edge/Chrome built-in PDF viewers cannot be modified by MV3 extensions; Ant PDF Studio opens documents in its own extension page tab.
- Local files are opened via Drag & Drop or File Picker without requiring `file://` permissions.
- Build archive for store upload must zip only `dist/` contents (excluding `.git/`, `node_modules/`, `.env`, `CHROMEWEBSTORE.md`).
