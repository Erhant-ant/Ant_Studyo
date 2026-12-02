# Ant Image Forge *(Coming Soon — Architecture & Spec Ready)*

> **Status:** 🚧 Planned — Architecture & Engineering Specification Published  
> **Replaces Paid Software:** TinyPNG Pro, Remove.bg, CloudConvert Image, ImageOptim Web  
> **Privacy Model:** 100% Local (`127.0.0.1`), local ONNX AI inference, zero external upload.

🇹🇷 **Türkçe Özet:** **Ant Image Forge**, TinyPNG Pro ve Remove.bg gibi ücretli/sınırlı görsel araçlarının yerine geçen; yüzlerce fotoğrafı saniyeler içinde `WebP`, `AVIF`, `PNG` ve `JPEG` formatlarına kayıpsız/hedef boyutlu dönüştüren, yerel yapay zeka (ONNX) ile internet olmadan arka plan silen ve GPS/EXIF gizlilik verilerini temizleyen açık kaynak masaüstü/web stüdyosudur.

---

## Core Capabilities (Planned v1.0)

- **Batch Multi-Format Transcoding:** Parallel conversion across `WebP`, `AVIF`, `PNG`, `JPEG`, `TIFF`, `BMP`, `ICO` and rasterizing `SVG`.
- **Perceptual Lossy & Target-Size Compression:** Shrink images by up to 70–85% visually losslessly, or specify max KB target (e.g., `<= 250 KB` for web/forms).
- **Offline AI Background Removal:** Local **ONNX Runtime** segmentation (`U2-Net` / `BiRefNet` quant models with SHA-256 validation) — no per-image credits or API keys.
- **Privacy EXIF / GPS Scrubber:** Strip camera serials, GPS coordinates, and device metadata in one batch click while optionally preserving ICC color profiles.
- **Visual Diff Slider:** Interactive before/after split comparator displaying exact byte savings and SSIM/PSNR quality metrics.

## Planned Tech Stack

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Frontend** | Flutter Web (Material 3, split-slider preview, drag-and-drop batch queue) | Shared Ant Studyo theme & responsive multi-file UX |
| **Backend** | Python 3.13, FastAPI, WebSockets (`ws/jobs`) | Real-time per-image compression telemetry |
| **Imaging Engines** | Pillow, `pillow-avif-plugin`, `pyvips` / `libvips`, `onnxruntime` | Multi-core SIMD encoding + zero-cloud segmentation |

See **[SPEC.md](SPEC.md)** for full API design, ONNX model verification policy, and benchmark plan.
