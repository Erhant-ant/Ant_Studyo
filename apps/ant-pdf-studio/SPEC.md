# Technical Specification — Ant PDF Studio

## 1. Architectural Layout

```text
apps/ant-pdf-studio/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── pages.py          # Merge, split, rotate, delete, reorder
│   │   │   ├── optimize.py       # Compression & target-size estimation
│   │   │   ├── ocr.py            # Offline Tesseract OCR pipeline
│   │   │   ├── redact.py         # True glyph/region removal
│   │   │   └── convert.py        # PDF <-> PNG/WebP/Text exports
│   │   ├── core/                 # 127.0.0.1 bind, X-Token, Origin guard, path sanitization
│   │   └── services/
│   │       ├── pdf_engine.py     # PyMuPDF / pikepdf core transforms
│   │       ├── qpdf_runner.py    # shell=False subprocess wrapper for linearization & crypto
│   │       └── ocr_engine.py     # Tesseract isolated worker with language pack checks
│   └── tests/
└── frontend/
    └── lib/features/             # Studio Workspace, Merge/Split, Compression, OCR, Redact
```

## 2. API Surface Blueprint

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `POST` | `/api/v1/pdf/inspect` | Read page count, metadata, font embedding, encryption status, page dimensions |
| `GET` | `/api/v1/pdf/{doc_id}/page/{n}/preview` | Render WebP thumbnail at requested DPI (HMAC signed URL) |
| `POST` | `/api/v1/pdf/merge` | Combine ordered `(doc_id, page_ranges)` into sanitized output PDF |
| `POST` | `/api/v1/pdf/split` | Export individual pages or range ZIP archive |
| `POST` | `/api/v1/pdf/compress` | Downsample embedded bitmaps + deduplicate streams (`low`/`medium`/`aggressive`) |
| `POST` | `/api/v1/pdf/ocr` | Queue offline OCR job streaming progress via WebSocket |
| `POST` | `/api/v1/pdf/redact` | Apply normalized page coordinates `[x1, y1, x2, y2]` permanent redactions |

## 3. Security & Privacy Invariants

1. **Zero Cloud Telemetry / Zero External Upload:** No remote OCR APIs; Tesseract language traineddata verified locally via SHA-256.
2. **True Redaction Verification:** Automated test asserts redacted substring is **absent** from extracted PDF text layers AND pixel-rasterized page renders.
3. **Ephemeral Workspace Scrubbing:** Uploaded/staged documents reside in UUID-scoped temp folders wiped automatically upon job completion/shutdown (`auto_clean_temp=True`).
4. **JavaScript & Active Content Guard:** Sanitizer detects `/JS`, `/JavaScript`, and `/Launch` actions and strips them when sanitizing untrusted PDFs.
