# ADR-003: Word-Like Authoring Editor & Real DOCX Interoperability

- **Status:** Accepted
- **Date:** 2026-12-07

## Context

Phase 2 requires a desktop-caliber Word-like document editor in the right workspace supporting rich formatting, tables, images, footnotes, table of contents, bibliography insertion, paginated/focus modes, custom bidirectional PDF source-citation nodes, and **true editable DOCX import/export** (explicitly forbidding rasterizing pages into images inside a `.docx`).

## Technology Evaluation

| Library | Role | License | Verdict |
|---|---|---|---|
| **Tiptap v3 (ProseMirror)** | Schema-driven rich text editor, custom interactive React nodes, tables, colors, fonts, alignment, undo/redo, find/replace | MIT | **Selected** — Battle-tested ProseMirror core with deterministic JSON AST ideal for DOCX/PDF/MD serialization and custom `sourceQuote` bidirectional link nodes. |
| **Lexical** | Rich text framework (Meta) | MIT | Rejected — Smaller table/academic extension maturity compared to ProseMirror/Tiptap ecosystem. |
| **`docx` (v9.16)** | Programmatic OOXML `.docx` generation | MIT | **Selected** — Generates native Word paragraphs, headings, runs (font/size/color/bold/italic/underline/strike/sub/sup), tables, embedded images, page margins/orientation, footnotes, and bookmarks. |
| **`mammoth` (v1.13) + `jszip` (v3.10)** | `.docx` semantic import & OOXML package inspection | BSD-2-Clause + MIT | **Selected** — Extracts real editable headings, paragraphs, lists, tables, and images; paired with our custom OOXML inspector (`jszip`) to detect unsupported Word features (SmartArt, VBA macros, Track Changes, complex shapes) and emit a transparent Conversion Report rather than silently dropping content. |

## Decision

1. Build the Right Working Editor on **Tiptap v3 / ProseMirror** with custom schema nodes:
   - `sourceQuote` (block node): renders the transferred quote alongside a clickable verified citation badge (`Kaynak: Author, Year, p. N`) holding `{ sourceDocId, sourceDocName, fileHash, pageNumber, printedPageLabel, rects, metadata, transferredAt }`.
   - `footnoteMarker` / footnotes list support & auto-generated TOC / Bibliography sections.
2. Implement deterministic bidirectional codecs in `src/core/docx/`:
   - `exportToDocx(tiptapJson, pageSetup, citations)` -> produces valid editable `.docx` binary + `ConversionReport` (listing preserved features & any fallback mappings, e.g., bidirectional PDF coordinate links exported as formatted footnote/bookmark provenance references).
   - `importFromDocx(arrayBuffer)` -> enforces Zip Bomb safety limits BEFORE decompression, inspects OOXML parts for unsupported constructs (macros, SmartArt, comments, revisions), sanitizes HTML via native Sanitizer API / DOMPurify, and returns editable content + `ConversionReport`.

## Consequences

- Every exported `.docx` opens as genuine, selectable, editable text/tables/headings in Microsoft Word and LibreOffice Writer.
- Unsupported Word features in imported `.docx` files are surfaced clearly to users, preventing silent data loss.
