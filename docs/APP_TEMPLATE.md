# New Application Blueprint (`docs/APP_TEMPLATE.md`)

Every application inside `apps/<app-name>/` follows strict **Ant Studyo** engineering standards to keep quality, security, and UX consistent across the entire repository.

## 1. Required Directory Structure

```text
apps/<app-name>/
├── backend/              # FastAPI + Pydantic v2 + SQLite (or stateless local API)
│   ├── app/
│   │   ├── api/
│   │   ├── core/         # config, errors, logging (redacted), security (127.0.0.1, Origin, token)
│   │   ├── schemas/
│   │   ├── services/     # pure domain engines (shell=False subprocess isolation)
│   │   └── main.py
│   ├── tests/            # pytest unit + integration + security tests
│   └── requirements.txt  # version/hash-pinned dependencies
├── frontend/             # Flutter Material 3 (Web + optional Desktop)
│   ├── lib/
│   │   ├── core/         # design tokens from packages/design-tokens/
│   │   ├── features/
│   │   └── l10n/         # Default Turkish (tr) + English (en) ARB files
│   ├── assets/fonts/     # Bundled Inter OFL fonts (zero external Google Fonts CDN)
│   └── test/             # flutter widget/unit tests
├── scripts/              # setup.ps1, build.ps1, start.ps1, stop.ps1
├── start.bat             # One-click Windows launcher
└── README.md             # App usage, shortcuts, security boundaries
```

## 2. Mandatory Quality & Security Checklist

- [ ] **Localhost Only:** Server listens strictly on `127.0.0.1:<dedicated-port>` with `TrustedHostMiddleware`, `OriginGuardMiddleware`, and per-session `X-AAC-Token` (or equivalent header).
- [ ] **Zero CDN Runtime Calls:** Web builds compile cleanly with `flutter build web --release --no-web-resources-cdn` and enforce strict CSP headers.
- [ ] **Zero Telemetry & Zero Ads:** No analytics, crash reporting SaaS, or external beacons.
- [ ] **No DRM / Auth Bypass:** Strictly operate on local files or legitimately accessible content.
- [ ] **Subprocess Safety:** Never invoke `shell=True`; verify external binaries (`ffmpeg`, `tesseract`, `qpdf`) via SHA-256 checksums when auto-installed.
- [ ] **Automated CI Integration:** Add the new app path filter and test job to `.github/workflows/ci.yml`.
- [ ] **Bilingual Localization:** Full `tr` and `en` `.arb` localization parity with zero untranslated widgets.
