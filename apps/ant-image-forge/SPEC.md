# Technical Specification — Ant Image Forge

## 1. Architectural Layout

```text
apps/ant-image-forge/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── batch.py          # Batch transcode, resize, watermark, ZIP export
│   │   │   ├── bg_remove.py      # Offline ONNX background segmentation
│   │   │   └── metadata.py       # EXIF/IPTC/XMP inspector & privacy scrubber
│   │   ├── core/                 # 127.0.0.1 bind, X-Token, decompression bomb limits
│   │   └── services/
│   │       ├── encoder.py        # libvips/Pillow format & target-KB binary search
│   │       └── segmenter.py      # ONNX Runtime session cache + SHA-256 model check
│   └── tests/
└── frontend/
    └── lib/features/             # Batch Forge, BG Studio, EXIF Scrubber, Split Compare
```

## 2. API Surface Blueprint

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `POST` | `/api/v1/images/inspect` | Inspect dimensions, bit depth, alpha channel, ICC profile, and EXIF/GPS tags |
| `POST` | `/api/v1/images/optimize` | Convert/resize/compress (`webp`, `avif`, `png`, `jpg`, `ico`) with quality or max-KB target |
| `POST` | `/api/v1/images/remove-bg` | Execute local ONNX foreground matte + transparent PNG/custom background export |
| `POST` | `/api/v1/images/strip-exif` | Strip identifying metadata cleanly without recompressing pixel data when lossless |
| `POST` | `/api/v1/images/export-zip` | Stream processed image archive to client or write into user-selected local folder |

## 3. Security & Performance Guardrails

- **Decompression Bomb Protection:** Enforce `Image.MAX_IMAGE_PIXELS` and pre-check header dimensions before full pixel allocation.
- **Model Supply-Chain Integrity:** Auto-downloaded ONNX segmentation weights verify exact **SHA-256 digests** prior to session loading.
- **EXIF Verification Tests:** Automated assertions verify GPS IFD (`34853`) and device tags are completely absent post-scrubbing while ICC sRGB intent stays intact.
