# Changelog

All notable changes across the **Ant_Studyo** monorepo are documented here following [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [1.1.0] - 2026-12-02

### Added
- **Brand Identity & Icons:** Added vector `favicon.svg`, multi-resolution anti-aliased `favicon.png`, PWA icons (`Icon-192.png`, `Icon-512.png`, maskable variants), and Windows `app_icon.ico` matching the **Ant Studyo** acoustic waveform emblem (`#7C3AED` → `#06B6D4` gradient rim + `#0B1019` studio card).
- **Automated Release Packaging:** Added `.github/workflows/release.yml` to build and attach precompiled offline Web UI packages + `SHA256SUMS.txt` on GitHub Releases.
- **Automated Security Static Analysis:** Enabled `flake8-bandit` (`S`) security lint rules across `apps/ant-audio-converter/backend/pyproject.toml` and expanded `scripts/verify-repo.ps1` hygiene scans to cover `.svg` and `.html` assets.
- Added 6 new regression security & backup integrity tests in `test_security.py` and `test_backup.py`.

### Security
- **M3U Directive Injection Fix:** Sanitized playlist names, artist/title tags, and track lines via shared `sanitize_m3u_field` / `sanitize_m3u_path_line` helpers in both `playlists.py` (`/m3u`) and `usb_manager.py` (`AntAudio.m3u8`).
- **ZIP Export Enforcement:** Added `is_forbidden_path` checks and a 2 GiB export cap to `POST /api/v1/jobs/export-zip`.
- **SQLite Restore Integrity:** Prevented backup restores (`POST /api/v1/system/restore`) while queue jobs are active (`409 QUEUE_BUSY`) and verified all 8 required application schema tables exist before overwriting `ant_audio.db`.
- **Rollback Version Validation:** Strictly validated `ytdlp_prev_version.txt` version markers in `updater.py` before invoking `uv pip install`.
- **Browser & Explorer Hardening:** Added `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `Permissions-Policy`, `X-Permitted-Cross-Domain-Policies: none`, `Cache-Control: no-store` on `/api/v1/session`, and resolved Windows `explorer.exe` via `%SystemRoot%`.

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
