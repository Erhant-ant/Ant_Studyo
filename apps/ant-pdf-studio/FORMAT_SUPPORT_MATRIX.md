# Format Support Matrix — Ant PDF Studio

> **Transparency Standard (Section 11):** Opening or viewing a format does NOT imply full editing or lossless round-tripping. Every cell below reflects the **actual implemented behavior** in the current build (`v0.3.0`, Phases 0–3A), alongside planned roadmap phases.

Legend:
- `Yes` = Fully implemented and tested
- `Partial` = Implemented with documented limitations (see notes)
- `No` = Not currently supported (planned phase indicated where applicable)

| Format | Open | View | Select Text | Extract Text | Edit | Convert | Export | Search | Read Metadata | Preserve Original Structure | Phase / Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **PDF** (`.pdf`) | Yes | Yes | Yes | Yes | Partial | Partial | Yes | Yes | Yes | Partial | Full virtualized view, search, smart clean transfer, annotations, merge/split/rotate/reorder/watermark/metadata strip. Deep existing content-stream text reflow planned (Ph 3B). |
| **PDF/A, PDF/X, PDF/UA** | Yes | Yes | Yes | Yes | Partial | Partial | Partial | Yes | Yes | Partial | Readable as standard PDF; strict PDF/A-2b archival compliance validator planned (Ph 4/7). |
| **DOCX** (`.docx`) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Partial | True editable import (`mammoth` + OOXML inspector) & export (`docx`) with Conversion Report flagging unsupported Word features (SmartArt, macros, Track Changes). |
| **Markdown** (`.md`) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Partial | Yes | Native import/edit/export to DOCX, PDF, HTML, TXT. |
| **Plain Text** (`.txt`) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | No | Yes | Native import/edit/export to DOCX, PDF, MD, HTML. |
| **HTML / HTM** (`.html`, `.htm`) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Partial | Partial | Strictly sanitized via native Sanitizer API / DOMPurify before rendering or editing. Scripts/event handlers stripped. |
| **Images** (`PNG`, `JPG`, `JPEG`, `WEBP`, `GIF`, `BMP`, `SVG`) | Yes | Yes | No | No | Partial | Yes | Yes | No | Partial | View, insert into editor, convert images → PDF. SVG rendered safely without script execution. OCR extraction planned (Ph 5). |
| **BibTeX** (`.bib`) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Native academic reference import/export & citation formatting. |
| **RIS** (`.ris`) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Native academic reference import/export & citation formatting. |
| **CSL-JSON** (`.json`) | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Native structured academic citation interchange (Zotero compatible). |
| **CSV / TSV** (`.csv`, `.tsv`) | Yes | Yes | Yes | Yes | Partial | Partial | Yes | Yes | No | Yes | Vocabulary/flashcard export (Anki TSV/CSV) & table import/export. |
| **Ant Studio Project** (`.antstudio.zip`) | Yes | Yes | Yes | Yes | Yes | No | Yes | Yes | Yes | Yes | Portable workspace bundle with optional embedded source PDFs & Zip Bomb verification. |
| **DOC** (legacy binary `.doc`) | No | No | No | No | No | No | No | No | No | No | Planned Phase 4 (optional LibreOffice companion) |
| **ODT / RTF / XML / MHTML / LaTeX** | No | No | No | No | No | No | No | No | No | No | Planned Phase 4 format adapters |
| **XLSX** (`.xlsx`) | No | No | No | No | No | Partial | Yes | No | No | Yes | Standards-compliant OOXML `.xlsx` workbook export (Literature Matrix); spreadsheet import planned Phase 4 |
| **PPTX / PPT / ODP** | No | No | No | No | No | No | No | No | No | No | Planned Phase 4 |
| **EPUB / MOBI / AZW3 / FB2 / DjVu** | No | No | No | No | No | No | No | No | No | No | Planned Phase 4 |
| **TIFF / HEIC / AVIF** | Partial | Partial | No | No | No | Partial | No | No | No | No | AVIF/TIFF browser decode where natively supported; full codecs planned Phase 4 |
| **EndNote XML** | No | No | No | No | No | No | No | No | No | No | Planned Phase 6 |
