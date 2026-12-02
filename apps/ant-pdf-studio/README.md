# Ant PDF Studio *(Coming Soon — Architecture & Spec Ready)*

> **Status:** 🚧 Planned — Architecture & Engineering Specification Published  
> **Replaces Paid Software:** Adobe Acrobat Pro, SmallPDF, iLovePDF, DocHub  
> **Privacy Model:** 100% Local (`127.0.0.1`), zero cloud uploads, temporary RAM/disk wipe after export.

🇹🇷 **Türkçe Özet:** **Ant PDF Studio**, normalde abonelik veya dosya sınırı koyan online PDF sitelerinin (SmallPDF, iLovePDF, Adobe Acrobat Pro) yerine geçmek üzere tasarlanan, belgelerinizi internete yüklemeden bilgisayarınızda birleştiren, bölen, sıkıştıran, OCR (Türkçe/İngilizce metin tanıma) yapan ve kalıcı sansürleme (redaction) uygulayan ücretsiz açık kaynak stüdyodur.

---

## Core Capabilities (Planned v1.0)

- **Lossless Organize & Merge:** Drag-and-drop page reordering, multi-PDF merge, split by page range / bookmarks / fixed chunk count.
- **Smart Size Compression:** Vector stream optimization + configurable DPI image re-sampling with estimated output preview before saving.
- **Offline Multilingual OCR:** Local **Tesseract OCR** (`tur` + `eng`) embedding searchable invisible text layers onto scanned documents.
- **Permanent Visual Redaction:** True underlying glyph/bitmap removal (never superficial black boxes) for ID numbers, IBANs, and PII.
- **Security & Signatures:** Local AES-256 PDF encryption, permission locks, known-password removal, and local image signature placement.
- **Format Bridges:** PDF → PNG/WebP/TIFF high-DPI export, Image bundle → PDF, and clean Markdown/plain-text extraction.

## Planned Tech Stack

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Frontend** | Flutter Web (Material 3, Riverpod, GoRouter, bundled `Inter`) | Consistent Ant Studyo UI, offline canvas thumbnails, drag-and-drop page sorting |
| **API & Workers** | Python 3.13, FastAPI, Uvicorn, Pydantic v2, AsyncIO | Loopback-isolated REST + WebSocket job progress |
| **PDF Engines** | PyMuPDF (`fitz`), `qpdf` (`shell=False`), `pikepdf`, `pytesseract` | Fast native rendering, lossless structural manipulation, local OCR |
| **Persistence** | SQLite (optional job history) + ephemeral `storage/temp/` auto-purge | Zero residual document leaks when sessions close |

See **[SPEC.md](SPEC.md)** for full API endpoints, module layout, security invariants, and test strategy.
