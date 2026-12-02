<div align="center">
  <img src="docs/assets/ant-studyo-banner.svg" alt="Ant Studyo Banner" width="100%" />

  <br/><br/>

  <h1>Ant_Studyo</h1>
  <p>
    <strong>A privacy-first, open-source suite of local desktop &amp; localhost web applications replacing paid SaaS tools and ad-riddled converter websites.</strong>
  </p>

  <p>
    <a href="README.md"><strong>🇺🇸 English</strong></a>
    &nbsp;|&nbsp;
    <a href="README.tr.md">🇹🇷 Türkçe</a>
  </p>

  <p>
    <a href="https://github.com/Erhant-ant/Ant_Studyo/actions/workflows/ci.yml">
      <img src="https://img.shields.io/github/actions/workflow/status/Erhant-ant/Ant_Studyo/ci.yml?branch=main&style=for-the-badge&logo=githubactions&logoColor=white&label=CI" alt="CI Status" />
    </a>
    <a href="LICENSE">
      <img src="https://img.shields.io/badge/License-MIT-7C3AED?style=for-the-badge" alt="License: MIT" />
    </a>
    <a href="https://github.com/Erhant-ant/Ant_Studyo/stargazers">
      <img src="https://img.shields.io/github/stars/Erhant-ant/Ant_Studyo?style=for-the-badge&color=06B6D4&logo=github" alt="GitHub Stars" />
    </a>
    <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20Localhost%20Web-151D2B?style=for-the-badge" alt="Platform" />
    <img src="https://img.shields.io/badge/Telemetry-Zero-22C55E?style=for-the-badge" alt="Zero Telemetry" />
  </p>
</div>

---

## Why Ant Studyo?

Most everyday utilities — audio/video converters, PDF editors, image optimizers, file droppers, and developer toolboxes — push users onto subscription paywalls, upload-limit traps, watermarks, tracking cookies, and pop-up ads.

**Ant Studyo** builds production-ready, zero-telemetry alternatives that run **100% locally on your own hardware (`127.0.0.1`)**:

- **No Cloud Lock-in:** Your media, documents, images, and history never leave your machine.
- **No Paywalls or Watermarks:** Every tool is completely free and MIT-licensed.
- **Zero Telemetry & Zero Ads:** No analytics SDKs, no CDN tracking, no dark patterns.
- **Hardened Local Architecture:** Loopback-only binding, session tokens, HMAC-signed streams, `shell=False` process isolation, and SHA-256 verified binary tooling.
- **Bilingual First-Class UI:** Default **Turkish** & **English** support out of the box.

---

## App Catalog (Paid Tools Replaced)

| App | Status | Paid Tools Replaced | Tech Stack | Directory |
| :--- | :---: | :--- | :--- | :--- |
| **Ant Audio Converter** | ✅ **v1.2.0 Ready** | Paid YT-to-MP3/MP4 sites, Freemake, 4K Video Downloader, bloated tag editors | Flutter Web, FastAPI, FFmpeg, yt-dlp, Mutagen, SQLite | [`apps/ant-audio-converter`](apps/ant-audio-converter/) |
| **Ant PDF Studio** | 🚧 **Planned (Spec)** | Adobe Acrobat Pro, SmallPDF, iLovePDF | FastAPI, PyMuPDF, qpdf, Tesseract OCR, Flutter Web | [`apps/ant-pdf-studio`](apps/ant-pdf-studio/) |
| **Ant Image Forge** | 🚧 **Planned (Spec)** | TinyPNG Pro, Remove.bg, CloudConvert Image | FastAPI, Pillow, libvips, ONNX local AI, Flutter Web | [`apps/ant-image-forge`](apps/ant-image-forge/) |
| **Ant DevBox** | 🚧 **Planned (Spec)** | Paid JSON/JWT/Cron/Regex/Crypto web utilities | Flutter Web / Client WASM, zero server retention | [`apps/ant-devbox`](apps/ant-devbox/) |
| **Ant FileDrop** | 🚧 **Planned (Spec)** | WeTransfer Pro, AirDrop (cross-OS), Loom screen/audio capture | FastAPI WebSockets, mDNS/LAN HTTPS, FFmpeg | [`apps/ant-filedrop`](apps/ant-filedrop/) |

> Want another paid app or website replaced with a free local open-source tool?
> Open an **[App Suggestion Issue](https://github.com/Erhant-ant/Ant_Studyo/issues/new?template=app_suggestion.yml)**!

---

## Quick Start (Windows 11)

### Prerequisites
- **Windows 11 (x64)**
- **Python 3.12+** (or [`uv`](https://docs.astral.sh/uv/) — automatically handles Python 3.13)
- **Flutter SDK 3.44+** (for rebuilding the frontend or contributing to UI)
- **Deno** (recommended JS runtime for `yt-dlp` inside `ant-audio-converter`)

### 1. Clone the Repository
```powershell
git clone https://github.com/Erhant-ant/Ant_Studyo.git
cd Ant_Studyo
```

### 2. Setup & Launch `ant-audio-converter` in One Flow
Using the unified Ant Studyo CLI ([`scripts/ant.ps1`](scripts/ant.ps1)):

```powershell
# Install isolated Python venv, SHA-256 verified FFmpeg, and Flutter dependencies
.\scripts\ant.ps1 setup -App ant-audio-converter

# Build the offline (--no-web-resources-cdn) Flutter Web bundle
.\scripts\ant.ps1 build -App ant-audio-converter

# Launch locally at http://127.0.0.1:8765 and open in browser
.\scripts\ant.ps1 start -App ant-audio-converter

# Stop cleanly when done
.\scripts\ant.ps1 stop -App ant-audio-converter
```

Or launch [`apps/ant-audio-converter/start.bat`](apps/ant-audio-converter/start.bat) directly after setup.

---

## Flagship App Highlight: Ant Audio Converter (`v1.2.0`)

- **Built-In YouTube Research & Word Prediction (`/youtube`):** Search public YouTube videos & playlists natively with protobuf `sp` filters (duration, upload date, sort, HD, subtitles, Creative Commons), always-on Turkish-folding + TTL-cached **smart word prediction** (`Tab` completion, `↖` next-word chaining, quick modifier chips), and client display sorting.
- **Audio + Video Formats & Quality:** `MP3` (64–320 kbps CBR & V0/V2/V4 VBR), `WAV`, `FLAC`, `M4A`, `AAC`, `OGG`, `OPUS`, plus **Video Studio** (`MP4`, `MKV`, `WEBM` up to `2160p 4K`, H.264/VP9/Auto remux, optional muted video, subtitle download & embed, chapter segment trimming), EBU R128 loudness normalization, silence trimming, and post-conversion **FFprobe** verification.
- **Car Audio Compatibility Profile:** `libmp3lame` CBR (128/192/256/320), 44.1 kHz Stereo, `ID3v2.3` + optional `ID3v1`, cover art resize/strip, and optional ASCII filenames while preserving Turkish & Kurdish UTF-8 characters by default.
- **Batch & Playlists:** Multi-URL & allowed playlist analysis, duplicate video ID detection, live WebSocket queue progress/reorder/retry/cancel, and ZIP batch export.
- **Music Library & Range Player:** Search/facet filters, missing-file badge, Mutagen metadata & cover art editor, playlists + `.m3u` export, Trash/confirmed Delete, and persistent HTTP `Range` (`206`) audio player.
- **USB Flash Drive Manager:** Native Windows `DRIVE_REMOVABLE` detection (system drive protected), FAT32 4 GiB & free-space checks, Artist/Album folders, track numbering, `.m3u` export, and SHA-256 checksum verification.
- **Offline Ready:** Drag-and-drop / local media conversion works completely without internet access.

---

## Security & Legal Principles

1. **Loopback Only:** Applications bind exclusively to `127.0.0.1`, enforced by `TrustedHostMiddleware` and strict `Origin` allowlists.
2. **No Bypass Features:** Ant Studyo strictly respects platform Terms of Service and copyright. No DRM removal, membership/login bypassing, anti-bot circumvention, or browser cookie harvesting exists anywhere in the suite.
3. **Pre-Push Hygiene:** Run `.\scripts\verify-repo.ps1` before committing to verify no secrets, databases, binaries, or personal paths enter Git history.

See [SECURITY.md](SECURITY.md) for the full threat model and vulnerability reporting process.

---

## Documentation & Roadmap

- 🇹🇷 [Türkçe Dokümantasyon (`README.tr.md`)](README.tr.md)
- 🏗️ [Monorepo Architecture (`ARCHITECTURE.md`)](ARCHITECTURE.md)
- 🗺️ [Public Roadmap (`docs/ROADMAP.md`)](docs/ROADMAP.md)
- 📐 [New App Engineering Blueprint (`docs/APP_TEMPLATE.md`)](docs/APP_TEMPLATE.md)
- 🤝 [Contributing Guide (`CONTRIBUTING.md`)](CONTRIBUTING.md)
- 🛡️ [Security Policy (`SECURITY.md`)](SECURITY.md)
- 📜 [Changelog (`CHANGELOG.md`)](CHANGELOG.md)

---

<div align="center">
  Made with care by <strong>Ant Studyo</strong> (<a href="https://github.com/Erhant-ant">@Erhant-ant</a>) • Released under the <a href="LICENSE">MIT License</a>
</div>
