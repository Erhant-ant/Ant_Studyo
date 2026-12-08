# Ant_Studyo Product Roadmap

Ant Studyo's mission is to provide **zero-cost, zero-telemetry, 100% local open-source software** replacing paid SaaS utilities and ad-supported online converter websites.

---

## Released Production Apps

### ✅ 1. `ant-pdf-studio` (`v1.1.0`)
- **Replaces:** Adobe Acrobat Pro, Foxit PDF Editor, Smallpdf, iLovePDF, ABBYY FineReader, UYAP Document Editor (`.udf` viewer/converter), paid academic PDF workspaces.
- **Location:** [`apps/ant-pdf-studio`](../apps/ant-pdf-studio/)
- **Key Highlights:**
  - **Direct In-Place PDF Content Editing:** Edit, move, or delete existing PDF text directly in real `/Contents` streams (no DOCX conversion, no white-box fakery), add new text blocks, editable PDF tables, PNG/JPG images, and run PDF-wide Find & Replace.
  - **Full Turkish UYAP (`.udf`) Support:** Open, edit, and export Ministry of Justice UYAP `.udf` (`format_id="1.8"`) files with `sign.sgn` e-İmza detection and 1-click export back to `.udf` or to `.pdf`, `.docx`, `.odt`, `.rtf`, `.epub`, `.html`, `.md`, `.txt`.
  - **Word-Compatible Authoring & Academic Suite:** True editable `.docx`/`.odt` round-trip, Smart Text Cleaner, clickable bidirectional PDF citations (APA 7, MLA, Chicago, Harvard, IEEE, Vancouver), Literature Review Matrix (XLSX/CSV/DOCX/PDF), Visual Research Board, Document Diff, and 500-doc local folder search.
  - **Offline TR+EN OCR & Pro Security Tools:** Local WASM Tesseract OCR (Searchable PDF), Interactive AcroForms, Visual + ECDSA P-256 tamper-detection seal, Verified Physical Redaction + PII Scanner (T.C. Kimlik, IBAN, cards), Concurrent Batch Queue, Strictly Opt-In AES-GCM-256 AI Assistant, and Edge/Chrome/Firefox MV3 extension packages.

### ✅ 2. `ant-audio-converter` (`v1.2.0`)
- **Replaces:** Paid YouTube-to-MP3/MP4 converters, desktop shareware converters, 4K video downloaders, subscription ID3 taggers.
- **Location:** [`apps/ant-audio-converter`](../apps/ant-audio-converter/)
- **Key Highlights:** Built-in YouTube discovery & always-on smart word prediction (`Tab` + next-word chaining, protobuf `sp` filters), Video+Audio studio (`MP4`/`MKV`/`WEBM` up to 4K, subtitles, chapters trim), FFmpeg multi-codec audio engine (`MP3` 64–320 CBR/VBR, `WAV`, `FLAC`, `M4A`, `AAC`, `OGG`, `OPUS`), **Car Audio Compatibility**, batch URL/playlist analyzer, WebSocket live queue, HTTP `Range` player, Mutagen metadata editor, Windows FAT32 USB manager with SHA-256 verification.

---

## Upcoming Apps (Specs Published)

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
