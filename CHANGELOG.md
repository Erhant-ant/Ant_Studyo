# Changelog

All notable changes across the **Ant_Studyo** monorepo are documented here following [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-01

### Added
- Initialized **Ant_Studyo** public open-source monorepo architecture (`apps/`, `packages/`, `docs/`, `scripts/`, `.github/`).
- Released flagship application **`apps/ant-audio-converter` (`v1.0.0`)**:
  - Local FastAPI + SQLite backend (`127.0.0.1:8765`, `X-AAC-Token`, HMAC signed media streaming, CSP headers, `shell=False` isolation).
  - FFmpeg multi-format audio engine (`MP3`, `WAV`, `FLAC`, `M4A`, `AAC`, `OGG`, `OPUS`), **Car Audio Compatibility**, `loudnorm`, silence trimming, and **FFprobe** output verification.
  - Persistent Flutter Web Material 3 UI (`Dark`/`Light`/`System` themes, bundled `Inter` fonts, zero CDN, Turkish/English localization).
  - Real-time WebSocket queue, persistent batch URL & playlist converter (`Queue & Convert`, `Analyze All`, `Clear All`), HTTP `Range` (`206`) audio player, Mutagen metadata editor, and Windows `DRIVE_REMOVABLE` USB transfer manager with SHA-256 verification.
- Published detailed technical architecture specifications (`README.md` + `SPEC.md`) for upcoming suite applications:
  - `apps/ant-pdf-studio`
  - `apps/ant-image-forge`
  - `apps/ant-devbox`
  - `apps/ant-filedrop`
- Added root suite management CLI (`scripts/ant.ps1`), repo hygiene verifier (`scripts/verify-repo.ps1`), MIT License, Security Policy, Contributing Guide, and GitHub Actions path-filtered CI workflow.
