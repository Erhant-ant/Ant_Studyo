# Format Support Matrix — Ant PDF Studio

> **Transparency Standard (Section 11):** Opening or viewing a format does NOT imply full editing or lossless round-tripping. Every cell below reflects the **actual implemented behavior** in the current build (`v1.1.0`), alongside planned optional companion extensions.

Legend:
- `Yes` = Fully implemented and tested
- `Partial` = Implemented with documented limitations (see notes)
- `No` = Not currently supported (planned phase indicated where applicable)

| Format | Open | View | Select Text | Extract Text | Edit | Convert | Export | Search | Read Metadata | Preserve Original Structure | Phase / Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **PDF** (`.pdf`) | Yes | Yes | Yes | Yes | Yes | Partial | Yes | Yes | Yes | Partial | Full virtualized view, direct in-place PDF content editing (real `/Contents` stream `BT..ET`/`Tj`/`TJ` excision + Unicode Turkish Noto Sans text rewrite, drag/move, delete, add text/tables/PNG-JPG images, full-PDF Find & Replace; opaque Form XObjects/raster scans transparently disclosed), smart clean transfer, annotations, merge/split/rotate/reorder/watermark/metadata strip, Odd/Even, 2-Up, Book Spread split, Blank/Duplicate audit, AcroForms, visual + ECDSA P-256 seal, Verified Physical Redaction, offline TR+EN OCR Searchable PDF. |
| **PDF/A, PDF/X, PDF/UA** | Yes | Yes | Yes | Yes | Partial | Partial | Partial | Yes | Yes | Partial | Readable as standard PDF; strict archival compliance validator planned (Ph 8). |
| **UYAP UDF** (`.udf`) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Partial | Partial | Native Turkish Ministry of Justice UYAP Document Format (`format_id="1.8"`) ZIP/XML import & export with exact UTF-16 `startOffset`/`length`, alignments, styles, tables (`colspan`/`rowspan`), safe raster images, local folder search, and cross-export to `.udf`/`.pdf`/`.docx`/`.odt`/`.rtf`/`.epub`/`.html`/`.md`/`.txt`. Detects `sign.sgn` e-İmza and warns that saving edits creates an unsigned copy. |
| **DOCX** (`.docx`) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Partial | True editable import (`mammoth` + OOXML inspector) & export (`docx`) with Conversion Report flagging unsupported Word features (SmartArt, macros, Track Changes). |
| **ODT** (`.odt`) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Partial | Partial | Native client-side OpenDocument Text import (Zip Bomb audited) & export compatible with LibreOffice Writer and Word. |
| **EPUB** (`.epub`) | Yes | Yes | Yes | Yes | No | Yes | Yes | Yes | Yes | Partial | DRM-free sanitized multi-chapter EPUB reader with text transfer + EPUB 3 export. Untrusted XHTML scripts stripped. |
| **RTF** (`.rtf`) | No | No | No | No | No | Yes | Yes | No | No | Partial | Unicode-safe RTF export supporting full Turkish (`ğüşiöçĞÜŞİÖÇ`) escapes. |
| **Markdown** (`.md`) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Partial | Yes | Native import/edit/export to DOCX, ODT, RTF, EPUB, PDF, HTML, TXT. |
| **Plain Text** (`.txt`) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | No | Yes | Native import/edit/export across all text formats. |
| **HTML / HTM** (`.html`, `.htm`) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Partial | Partial | Strictly sanitized via native Sanitizer API / DOMPurify before rendering or editing. Scripts/event handlers stripped. |
| **Images** (`PNG`, `JPG`, `JPEG`, `WEBP`, `GIF`, `BMP`, `SVG`) | Yes | Yes | Partial | Yes | Partial | Yes | Yes | Partial | No | Partial | View, insert into editor, convert images → PDF, and run 100% offline TR+EN OCR extraction (`tesseract.js` WASM). SVG rendered safely without script execution. |
| **BibTeX** (`.bib`) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Native academic reference import/export & citation formatting. |
| **RIS** (`.ris`) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Native academic reference import/export & citation formatting. |
| **CSL-JSON** (`.json`) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Native structured academic citation interchange (Zotero compatible). |
| **CSV / TSV** (`.csv`, `.tsv`) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | No | Yes | Opens structured table preview, imports directly as editable Word table, exports Literature Matrix, AcroForm data, and Anki TSV/CSV flashcards. |
| **XLSX** (`.xlsx`) | Yes | Yes | Yes | Yes | Partial | Yes | Yes | Yes | No | Partial | Zip-audited native multi-sheet OOXML reader (sharedStrings, inlineStr, numbers, booleans, 1-click editable Word table import) + zero-CVE OOXML `.xlsx` Literature Matrix export. |
| **PPTX** (`.pptx`) | Yes | Yes | Yes | Yes | No | Yes | No | Yes | No | Partial | Zip-audited sanitized slide-by-slide & speaker notes reader with text transfer into working editor + local multi-folder indexing. |
| **Ant Studio Project** (`.antstudio.zip`) | Yes | Yes | Yes | Yes | Yes | No | Yes | Yes | Yes | Yes | Portable workspace bundle with optional embedded source PDFs & Zip Bomb verification. |
| **DOC** (legacy binary `.doc`) | No | No | No | No | No | No | No | No | No | No | Reserved for optional local LibreOffice companion (`MULTI_PLATFORM_PACKAGING.md`). |
| **PPT / ODP** | No | No | No | No | No | No | No | No | No | No | Reserved for optional local LibreOffice companion. |
| **MOBI / AZW3 / FB2 / DjVu** | No | No | No | No | No | No | No | No | No | No | Planned (Phase 4B / 8). |
| **TIFF / HEIC / AVIF** | Partial | Partial | No | No | No | Partial | No | No | No | No | Browser-native decode where supported by Chromium/Edge. |
| **EndNote XML** | No | No | No | No | No | No | No | No | No | No | Planned. |
