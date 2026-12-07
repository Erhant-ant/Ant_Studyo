# ADR-002: PDF Viewing, Manipulation & Content-Editing Engine Strategy

- **Status:** Accepted
- **Date:** 2026-12-07

## Context

We need high-fidelity, low-memory PDF viewing (up to 1,000+ pages), accurate text/coordinate extraction (including multi-column layouts and Turkish Unicode), non-destructive page manipulation (merge, split, reorder, rotate, watermark, metadata editing/stripping), and honest handling of PDF editing capabilities—all commercially safe (no AGPL copyleft lock-in) and 100% offline inside Edge MV3.

## Technology Evaluation

| Library | Role | License | Commercial Safety | Browser MV3 Support | Maintenance | Verdict |
|---|---|---|---|---|---|---|
| **Mozilla `pdfjs-dist` (v6.5)** | PDF rendering, text layer, outline, metadata, links, search | Apache-2.0 | Safe | Excellent (Web Worker, local bundle) | Active (Mozilla) | **Selected (Viewer & Text Extraction)** |
| **`pdf-lib` (v1.17) + `@pdf-lib/fontkit`** | Client-side PDF creation, merge, split, rotate, page numbers, watermarks, metadata, Unicode font embedding, standard annotations | MIT | Safe | Excellent (pure JS/TS, offline) | Stable/widely deployed | **Selected (Client-Side PDF Manipulation)** |
| **PDFium (WASM)** | Native C++ rendering & deep object editing | BSD-3-Clause | Safe | Heavy WASM binary (~10–15MB), complex build | Active (Google) | **Deferred to Phase 3+/7 Desktop/WASM module** (for deep content-stream editing & true redaction verification) |
| **QPDF (WASM / Native)** | Structural PDF repair, linearization, encryption/decryption | Apache-2.0 | Safe | Large WASM / Native binary | Active | **Deferred to Phase 3+/7** (repair, encryption, optimization) |
| **MuPDF / Ghostscript** | Deep PDF editing & rendering | AGPL-3.0 | **High Risk** (requires commercial license or AGPL disclosure) | Complex | Active | **Rejected** due to AGPL commercial distribution barriers |

## Decision

1. Use **`pdfjs-dist` (Apache-2.0)** with a locally bundled Web Worker and **viewport-driven page virtualization** (render visible pages + ±2 buffer pages; release distant page canvases and limit LRU bitmap cache) so 500–1,000 page documents remain responsive with bounded RAM.
2. Use **`pdf-lib` + `@pdf-lib/fontkit` (MIT)** for all Phase 1–3 client-side non-destructive PDF operations: merge, split, page extract/delete/duplicate/insert blank/rotate/reorder, headers/footers/page numbers, watermarks, metadata editing & privacy sanitization, standard PDF annotation export, and Unicode-safe PDF export from the working editor.
3. **Honest PDF Text Editing Policy (Section 7):** Never disguise a crude "white rectangle overlay" as true PDF text stream editing. Where `pdf-lib` supports direct object-level changes (metadata, page boxes, annotations, newly added text/images, form fields), perform real PDF structural writes. Deep existing content-stream glyph reflow/editing on arbitrary compressed PDFs requires PDFium/QPDF object-stream rewriting (planned in Phase 3B / native/WASM companion), and the UI explicitly informs users of document-specific technical constraints.

## Consequences

- Zero AGPL legal contamination.
- Zero redundant overlapping libraries (PDF.js strictly reads/renders; `pdf-lib` strictly writes/transforms).
- Strict non-destructive guarantee: every transformation produces a new verified `Uint8Array` / output file without mutating the source file in place.
