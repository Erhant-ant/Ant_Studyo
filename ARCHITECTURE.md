# Ant_Studyo Monorepo Architecture

## Overview

`Ant_Studyo` is structured as an isolated multi-app monorepo inspired by leading open-source local-first toolkits (`LocalSend`, `Stirling-PDF`, `Cobalt`, `DevToys`, `IT-Tools`).

Each product under `apps/<app-name>/` is **self-contained** so end users can clone once and run only the application they need without heavyweight orchestrators, Docker requirements, or cloud accounts.

```text
Ant_Studyo/
├── .github/                  # Path-filtered CI workflows, Issue forms, Dependabot, CODEOWNERS
├── apps/                     # Independent user-facing local/web applications
│   ├── ant-audio-converter/  # Production v1.1.0 (FastAPI + Flutter Web + FFmpeg + yt-dlp)
│   ├── ant-pdf-studio/       # Planned specification (PyMuPDF + qpdf + Tesseract + Flutter Web)
│   ├── ant-image-forge/      # Planned specification (Pillow + libvips + local ONNX + Flutter Web)
│   ├── ant-devbox/           # Planned specification (Client-side / zero-leak dev toolbox)
│   └── ant-filedrop/         # Planned specification (Encrypted LAN sharing + FFmpeg capture)
├── packages/
│   └── design-tokens/        # Shared Material 3 / CSS dark & light color/typography tokens
├── docs/
│   ├── assets/               # SVG brand artwork & banners
│   ├── APP_TEMPLATE.md       # Mandatory architecture & security baseline for every new app
│   └── ROADMAP.md            # Feature roadmap and paid-tool replacement matrix
└── scripts/
    ├── ant.ps1               # Unified CLI dispatcher (`setup`, `build`, `start`, `stop`, `test`, `list`)
    └── verify-repo.ps1       # Pre-commit hygiene, binary, and secret verification script
```

## Shared Architectural Invariants Across All Apps

1. **Loopback Isolation (`127.0.0.1`):** Backends bind strictly to loopback, paired with `TrustedHostMiddleware` and strict `Origin` verification.
2. **Zero External Runtime Assets:** Compiled web apps bundle Inter fonts and UI icons offline (`--no-web-resources-cdn`), safeguarded by strict CSP headers (`default-src 'self'`).
3. **Explicit Session Security:** Per-run memory tokens (`X-AAC-Token` or app-scoped equivalents) and short-lived HMAC-signed URLs for browser `<audio>` / `<img>` streams.
4. **Safe Subprocess Execution:** Every external binary (`ffmpeg`, `ffprobe`, `yt-dlp`, `qpdf`, `tesseract`) runs via `shell=False` argument lists with validated canonical inputs and `--` separators.
5. **Path Confinement:** All user-selected directories and downloads enforce realpath containment (`is_within`), forbidden system directory filtering, and Windows NTFS/FAT32 sanitization.
6. **Path-Filtered CI:** `.github/workflows/ci.yml` uses `dorny/paths-filter` so changes to one app only execute lint, static analysis, and unit/widget test suites for affected directories.
