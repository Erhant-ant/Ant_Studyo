# Contributing to Ant_Studyo

Thank you for helping build free, local-first open-source software!

## Ground Rules

1. **Privacy & No Telemetry:** Never introduce analytics, ad SDKs, CDN tracking fonts/scripts, or hidden network calls.
2. **Local-First & Offline Friendly:** Every app must work without cloud accounts; file/media transformations must run cleanly offline where applicable.
3. **Legal Compliance:** Do not submit features that bypass DRM, paywalls, login gates, or anti-bot protections.
4. **Testing Required:** Every feature or bug fix must include tests (`pytest` + `ruff` for Python backends, `flutter analyze` + `flutter test` for Flutter UIs).

## Development Workflow

1. Fork the repository and create a branch from `main` using descriptive prefixes (`feat/`, `fix/`, `docs/`, `chore/`).
2. Make changes cleanly inside the relevant `apps/<app-name>/` directory (or `packages/`).
3. Run verification checks locally:
   ```powershell
   .\scripts\ant.ps1 test -App ant-audio-converter
   .\scripts\verify-repo.ps1
   ```
4. Commit using **[Conventional Commits](https://www.conventionalcommits.org/)** (e.g., `feat(audio): add batch zip filename sanitization`).
5. Open a Pull Request filling out `.github/PULL_REQUEST_TEMPLATE.md`.

## Adding a New App to Ant Studyo

Before implementing a planned app (or proposing a new one), review [docs/APP_TEMPLATE.md](docs/APP_TEMPLATE.md) and submit an [App Suggestion](.github/ISSUE_TEMPLATE/app_suggestion.yml) if it is not already on [docs/ROADMAP.md](docs/ROADMAP.md).
