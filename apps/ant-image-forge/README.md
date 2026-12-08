<div align="center">
  <h1>Ant Image Forge <em>(Coming Soon — Architecture &amp; Spec Ready)</em></h1>
  <p>
    <strong>Free, 100% Offline Alternative to TinyPNG Pro, Remove.bg &amp; CloudConvert Image • Batch WebP/AVIF Compression • Local ONNX AI Background Removal • EXIF/GPS Privacy Scrubber</strong>
  </p>

  <p>
    <a href="README.md"><strong>🇬🇧 English (Primary)</strong></a>
    &nbsp;|&nbsp;
    <a href="README.tr.md">🇹🇷 Türkçe</a>
    &nbsp;|&nbsp;
    <a href="../../README.md">🏠 Back to Ant_Studyo Suite</a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Status-Spec%20Published-F59E0B?style=for-the-badge" alt="Status: Spec Published" />
    <img src="https://img.shields.io/badge/Privacy-100%25%20Local%20ONNX-22C55E?style=for-the-badge" alt="100% Local ONNX" />
    <img src="https://img.shields.io/badge/License-MIT-7C3AED?style=for-the-badge" alt="License: MIT" />
  </p>
</div>

---

## 🖼️ Planned Visual Workflow

```mermaid
flowchart LR
    IN["Drop 100s of Photos<br/>PNG • JPG • WebP • AVIF • SVG"] --> ENG["Local Engine (127.0.0.1)<br/>Pillow + libvips + Local ONNX AI"]
    ENG --> ACT["Compress to Target KB • Remove Background<br/>Strip GPS / EXIF Privacy Metadata"]
    ACT --> DIFF["Split Before/After Slider<br/>Exact Byte Savings + Clean Output"]
```

## 📊 Why Ant Image Forge? (Paid Tools Replaced)

| Capability | **Ant Image Forge (Planned v1.0)** | TinyPNG Pro / CloudConvert | Remove.bg |
| :--- | :---: | :---: | :---: |
| **Price & Credits** | **\$0 Unlimited (Open Source)** | Monthly Subscription / Limits | Per-Image Credits |
| **Offline Local Privacy** | ✅ 100% Local (`127.0.0.1`) | ❌ Cloud Uploads | ❌ Cloud Uploads |
| **AI Background Removal** | ✅ Local ONNX (`U2-Net` / `BiRefNet`) | ❌ No | ✅ Paid HD |
| **Batch `WebP`/`AVIF` + Target KB** | ✅ Yes | ⚠️ Limited | ❌ No |
| **Batch GPS / EXIF Privacy Scrubber** | ✅ Yes | ❌ No | ❌ No |

## Planned Core Capabilities (`v1.0`)

- **Batch Multi-Format Transcoding:** Parallel conversion across `WebP`, `AVIF`, `PNG`, `JPEG`, `TIFF`, `BMP`, `ICO`, and rasterizing `SVG`.
- **Perceptual Lossy & Target-Size Compression:** Shrink images by 70–85% visually losslessly or hit exact max-KB targets (e.g., `<= 250 KB` for portals/forms).
- **Offline AI Background Removal:** Local **ONNX Runtime** segmentation with SHA-256 verified models — zero per-image credits or API keys.
- **Privacy EXIF / GPS Scrubber:** Strip camera serials, GPS coordinates, and device metadata in one batch click while optionally preserving ICC color profiles.
- **Visual Diff Slider:** Interactive before/after split preview showing exact byte savings and SSIM/PSNR quality metrics.

> 📐 **Technical Specification:** See **[`SPEC.md`](SPEC.md)** for full API design, ONNX verification policy, and benchmark plan.  
> ⭐ **Want this app built sooner?** Star [`Ant_Studyo`](https://github.com/Erhant-ant/Ant_Studyo) or upvote on [Issues](https://github.com/Erhant-ant/Ant_Studyo/issues)!
