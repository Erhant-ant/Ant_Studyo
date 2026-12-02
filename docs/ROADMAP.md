# Ant_Studyo Product Roadmap

Ant Studyo's mission is to provide **zero-cost, zero-telemetry, 100% local open-source software** replacing paid SaaS utilities and ad-supported online converter websites.

---

## Released Apps

### ✅ 1. `ant-audio-converter` (`v1.2.0`)
- **Replaces:** Paid YouTube-to-MP3/MP4 converters, desktop shareware converters, 4K video downloaders, subscription ID3 taggers.
- **Location:** [`apps/ant-audio-converter`](../apps/ant-audio-converter/)
- **Key Highlights:** Built-in YouTube discovery & always-on smart word prediction (`Tab` + next-word chaining, protobuf `sp` filters), Video+Audio studio (`MP4`/`MKV`/`WEBM` up to 4K, subtitles, chapters trim), FFmpeg multi-codec audio engine (`MP3` 64–320 CBR/VBR, `WAV`, `FLAC`, `M4A`, `AAC`, `OGG`, `OPUS`), **Car Audio Compatibility**, batch URL/playlist analyzer, WebSocket live queue, HTTP `Range` player, Mutagen metadata editor, Windows FAT32 USB manager with SHA-256 verification.

---

## Upcoming Apps (Specs Published)

### 🚧 2. `ant-pdf-studio` (`v0.1 Spec`)
- **Replaces:** Adobe Acrobat Pro, SmallPDF, iLovePDF, DocHub.
- **Location:** [`apps/ant-pdf-studio`](../apps/ant-pdf-studio/)
- **Core Capabilities:** Lossless merge/split/page reorder, PDF compression, local Tesseract OCR (Turkish & English), PII permanent redaction, watermark/password protect/unlock (user-known passwords), PDF ↔ PNG/WebP rendering.

### 🚧 3. `ant-image-forge` (`v0.1 Spec`)
- **Replaces:** TinyPNG Pro, Remove.bg, CloudConvert Image, Squoosh pro workflows.
- **Location:** [`apps/ant-image-forge`](../apps/ant-image-forge/)
- **Core Capabilities:** High-speed batch conversion (`WebP`, `AVIF`, `PNG`, `JPEG`, `ICO`, `SVG` raster), offline ONNX background removal, lossless/lossy target-size optimization, complete EXIF/GPS metadata scrubbing, contact sheets & sprite grids.

### 🚧 4. `ant-devbox` (`v0.1 Spec`)
- **Replaces:** Online JSON/YAML/JWT/Base64/Crypto tools that risk leaking tokens to third-party web servers.
- **Location:** [`apps/ant-devbox`](../apps/ant-devbox/)
- **Core Capabilities:** 100% client-side offline Flutter Web / WASM execution (JSON/YAML/TOML formatter & diff, offline JWT inspector, Cron explainer, RegEx live tester, SHA/HMAC/Argon2 hashers, UUID/ULID/QR generators).

### 🚧 5. `ant-filedrop` (`v0.1 Spec`)
- **Replaces:** WeTransfer Pro, AirDrop (between Windows/Linux/Android/iOS), Loom screen recorder.
- **Location:** [`apps/ant-filedrop`](../apps/ant-filedrop/)
- **Core Capabilities:** Encrypted LAN P2P file & clipboard drop via QR/browser with zero internet requirement + built-in local FFmpeg screen/region/microphone recorder outputting crisp MP4/WebM/GIF locally.

---

## Future Candidates (Community Suggestions Welcome)
- **Ant Subtitle & Whisper Studio:** Local offline speech-to-text transcription (`faster-whisper`) + SRT/VTT editor & burn-in.
- **Ant Video Trim & Compress:** Fast FFmpeg hardware-accelerated clip trimmer & Discord/WhatsApp size-target compressor.

Suggest new tools via **[App Suggestion](https://github.com/Erhant-ant/Ant_Studyo/issues/new?template=app_suggestion.yml)**!
