<div align="center">
  <h1>Ant Audio Converter</h1>
  <p>
    <strong>Free, Local, Ad-Free YouTube &amp; Offline Media Converter (MP3 320 kbps, FLAC, WAV, 4K MP4) • Built-In Music Library &amp; ID3 Tag Editor • Car Audio Compatibility &amp; Safe USB Flash Drive Manager</strong>
  </p>

  <p>
    <a href="README.md"><strong>🇬🇧 English (Primary)</strong></a>
    &nbsp;|&nbsp;
    <a href="README.tr.md">🇹🇷 Türkçe</a>
    &nbsp;|&nbsp;
    <a href="../../README.md">🏠 Back to Ant_Studyo Suite</a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Version-v1.2.0-06B6D4?style=for-the-badge" alt="Version v1.2.0" />
    <img src="https://img.shields.io/badge/Local-127.0.0.1%20Only-22C55E?style=for-the-badge" alt="127.0.0.1 Local Only" />
    <img src="https://img.shields.io/badge/Formats-MP3%20%7C%20FLAC%20%7C%20WAV%20%7C%204K%20MP4-7C3AED?style=for-the-badge" alt="Audio and 4K Video Formats" />
    <img src="https://img.shields.io/badge/Car%20USB-FAT32%20%2B%20SHA--256-0EA5E9?style=for-the-badge" alt="Car Audio USB Sync" />
    <img src="https://img.shields.io/badge/Ads%20%26%20Popups-Zero-151D2B?style=for-the-badge" alt="Zero Ads" />
  </p>
</div>

---

## 🖼️ Visual How-To Guide (Anyone Can Use It!)

<div align="center">
  <img src="../../docs/assets/ant-audio-converter-workflow-en.svg" alt="Ant Audio Converter 4-Step Visual Workflow" width="100%" />
</div>

---

## 🌟 Why Switch to Ant Audio Converter?

Most "YouTube to MP3" or "free audio converter" websites bombard you with pop-up ads, fake download buttons, bitrate downgrades, file-size limits, or broken car-stereo MP3 files.

**Ant Audio Converter** runs **100% locally on your own Windows PC (`127.0.0.1:8765`)** using verified **FFmpeg**, **yt-dlp**, **Mutagen**, and **Flutter Web** — with zero ads, zero tracking, and offline local file conversion!

### Core Capabilities
- **Built-In YouTube Discovery & Smart Word Prediction:** Search public YouTube videos & playlists natively with duration, upload date, sort, HD, subtitles, and Creative Commons filters, plus always-on Turkish-folding **smart word prediction** (`Tab` completion & `↖` next-word chaining).
- **Audio & 4K Video Studio:** Convert public YouTube videos, `youtu.be` links, Shorts, and playlists — **or drag & drop local audio/video files offline** — into:
  - **Audio:** `MP3` (64–320 kbps CBR & V0/V2/V4 VBR), `WAV`, `FLAC`, `M4A`, `AAC`, `OGG`, `OPUS`
  - **Video:** `MP4`, `MKV`, `WEBM` up to **2160p 4K** (H.264/VP9/Auto remux, optional muted video, subtitle download & embed, chapter segment trimming)
  - **Pro FFmpeg Processing:** Sample rate control, mono/stereo, **EBU R128 loudness normalization** (`loudnorm`), start/end trimming, silence trimming, stream-copy optimization, and post-conversion **FFprobe** verification.
- **Car Audio Compatibility Profile (1-Click):** Encodes `libmp3lame` CBR (128/192/256/320 kbps), 44.1 kHz Stereo, `ID3v2.3` (+ optional `ID3v1`), resized/clean cover art, and optional ASCII filenames for older car head units (while preserving full UTF-8 / Turkish / Kurdish titles by default).
- **Batch Queue & Real-Time Progress:** Multi-URL & playlist analysis, duplicate video ID detection, skip-already-converted guard, 1–4 concurrency workers, live WebSocket progress/reorder/retry/cancel, and ZIP export.
- **Music Library, Tag Editor & Built-In Player:** Search/filter library, edit artist/album/cover tags via Mutagen, playlists + `.m3u` export, Trash/confirmed delete, and persistent HTTP `Range` (`206`) audio player.
- **Car USB Flash Drive Manager:** Automatically detects Windows removable USB drives (`DRIVE_REMOVABLE`, protecting your system `C:` drive), checks FAT32 4 GiB & free space, organizes by Artist/Album folders, creates `.m3u` playlists, and runs **SHA-256 copy verification**.
- **Privacy & Security First:** Loopback-only (`127.0.0.1`), `TrustedHost` + `Origin` checks, `X-AAC-Token` session auth, HMAC-signed media streaming, `shell=False` process isolation, zero browser cookie harvesting, zero DRM bypassing, zero telemetry.

---

## 📊 Comparison: Ant Audio Converter vs. Websites & Paid Tools

| Feature | **Ant Audio Converter (Free)** | Ad-Supported Converter Sites | Paid Desktop Downloaders |
| :--- | :---: | :---: | :---: |
| **Price** | **\$0 Forever (MIT Open Source)** | Free w/ Pop-Up Ads & Malware Risk | \$15–\$40 License / Subscription |
| **True 320 kbps MP3, FLAC & 4K MP4** | ✅ Yes (FFmpeg + FFprobe Verified) | ❌ Often Capped / Re-encoded | ⚠️ Paid Tier Only |
| **1-Click Car Stereo Profile & USB Sync** | ✅ Yes (FAT32 + SHA-256 Check) | ❌ No | ❌ No |
| **Offline Local File Conversion** | ✅ Yes (Zero Internet Needed) | ❌ Must Upload Files | ✅ Yes |
| **Built-In Library, Player & Cover Tag Editor** | ✅ Yes (Mutagen + HTTP Range) | ❌ No | ❌ No |
| **Zero Ads, Trackers & Cookie Harvesting** | ✅ Yes | ❌ Heavy Tracking | ⚠️ Telemetry Common |

---

## 🚀 Easy Installation & Launch Guide (Windows 11)

```mermaid
flowchart LR
    A["1. Prerequisites<br/>Windows 11 • Python 3.12+ • Flutter 3.44+ • Deno"] --> B["2. One-Time Setup<br/>scripts/setup.ps1 -AutoInstallFFmpeg"]
    B --> C["3. Build Web UI Once<br/>scripts/build.ps1"]
    C --> D["4. Double-Click start.bat!<br/>Opens http://127.0.0.1:8765"]
```

### Prerequisites
- **OS:** Windows 11 (x64)
- **Python:** 3.12+ *(uses isolated `uv` Python 3.13 environment automatically)*
- **Flutter SDK:** 3.44+ (Dart 3.12+)
- **Media Tools:** FFmpeg & FFprobe *(installed automatically with SHA-256 verification by setup script)*
- **JS Runtime:** [Deno](https://deno.com/) (or Node.js) recommended for `yt-dlp`

### 1. One-Time Setup (From `apps/ant-audio-converter`)
```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup.ps1 -AutoInstallFFmpeg
```
*(Or from the monorepo root: `.\scripts\ant.ps1 setup -App ant-audio-converter`)*

### 2. Build Once & Launch With Double-Click
```powershell
# Build offline (--no-web-resources-cdn) Flutter Web interface
powershell -ExecutionPolicy Bypass -File scripts\build.ps1

# Launch (or simply double-click start.bat in Windows Explorer!)
.\start.bat
```
Your default browser opens automatically at **`http://127.0.0.1:8765`**.

### 3. Stop Cleanly
```powershell
powershell -ExecutionPolicy Bypass -File scripts\stop.ps1
```

### 4. Maintenance & Updates
```powershell
# Update yt-dlp and FFmpeg (previous FFmpeg backed up safely under tools/ffmpeg.bak)
powershell -ExecutionPolicy Bypass -File scripts\update.ps1 -Target all

# Roll back FFmpeg if needed
powershell -ExecutionPolicy Bypass -File scripts\update.ps1 -RollbackFFmpeg
```

*(Optional Windows standalone executable build: `scripts\build.ps1 -BuildExe` via PyInstaller.)*

---

## ❓ Frequently Asked Questions (FAQ)

<details>
<summary><b>Why won't my car stereo play normal downloaded MP3 files — how does Car Audio mode fix it?</b></summary>
<br/>
Many car head units fail on variable-bitrate (VBR) MP3s, 48 kHz sample rates, <code>ID3v2.4</code> tags, or oversized album cover images. Ant Audio Converter's <b>Car Audio Compatibility</b> profile enforces <code>libmp3lame</code> constant bitrate (CBR), 44.1 kHz Stereo, <code>ID3v2.3</code> tags, resized cover art, and optional ASCII filenames so tracks play smoothly on both modern and older car stereos.
</details>

<details>
<summary><b>Can I convert local video/audio files already on my PC without internet?</b></summary>
<br/>
<b>Yes!</b> Local drag-and-drop audio/video conversion, loudness normalization, trimming, tag editing, library playback, and USB syncing work 100% offline.
</details>

<details>
<summary><b>Does Ant Audio Converter steal browser cookies or bypass DRM/memberships?</b></summary>
<br/>
<b>Never.</b> It strictly works only with public content and your local files — zero cookie extraction, zero login/paywall bypassing, and zero DRM circumvention.
</details>

---

## 🛠️ Developer & QA Commands

```powershell
# Development mode (Terminal 1: Backend :8765 | Terminal 2: Flutter Web :8766)
powershell -ExecutionPolicy Bypass -File scripts\start.ps1 -Dev -NoBrowser
Set-Location frontend; flutter run -d chrome --web-port 8766

# Offline Backend Lint & Pytest
Set-Location backend
.venv\Scripts\python.exe -m ruff check app tests
.venv\Scripts\python.exe -m pytest -q

# Frontend Analyze & Widget Tests
Set-Location ..\frontend
flutter analyze
flutter test
```
