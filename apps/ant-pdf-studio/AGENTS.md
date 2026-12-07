# AGENTS.md — Engineering Guidelines for Ant PDF Studio

This file defines binding architectural, security, quality, and documentation conventions for human engineers and AI coding agents working in this repository.

## 1. Non-Negotiable Product Rules

1. **Zero Fake Features:** Never render a menu item, button, or format option that does nothing or shows a placeholder stub. Every visible interactive control must execute real, verified functionality.
2. **Offline-First & Zero Unauthorized Uploads:** Never add telemetry, analytics, external font CDNs, or background network requests. Any future optional online integration (e.g., Crossref DOI lookup or user-configured AI provider) must be strictly opt-in with explicit per-action user consent.
3. **Zero Fabricated Metadata/Citations:** Never invent authors, DOIs, ISBNs, years, or page numbers. Missing metadata fields must stay empty until verified by the user.
4. **Non-Destructive Document Operations:** Never overwrite a user's source PDF/DOCX file in place during batch or transformation operations. Produce a verified new output or atomic swap with preview.
5. **Centralized Brand Name:** Always import product name/strings from `src/config/brand.ts` — never hardcode `"Ant PDF Studio"` across components.
6. **Centralized i18n (`tr-TR` & `en-US`):** Never hardcode user-visible strings inside UI components. Add typed keys to `src/i18n/types.ts`, `src/i18n/tr-TR.ts`, and `src/i18n/en-US.ts`. Preserve Turkish `I/İ/ı/i` semantics via `src/core/text/turkishLocale.ts`.

## 2. Browser Support & Modern Web Policy

- **Primary Runtime Target:** Microsoft Edge (Chromium MV3, Evergreen) and modern Chrome/Firefox; portable to Tauri desktop webview.
- **Browser Support Policy:** Prefer Baseline Widely Available web standards (`<dialog>`, CSS `color-scheme`, logical CSS properties, `IntersectionObserver`, `File System Access API` with standard `<input type="file">` fallback). Use native Sanitizer API (`Element.prototype.setHTML`) when available with `DOMPurify` fallback for HTML sanitization.
- **Manifest V3 Rules:**
  - Zero inline `<script>` tags or inline `on*` event handlers in HTML.
  - Zero persistent state in service worker globals (use `chrome.storage`).
  - Keep extension permissions minimal (`storage`, `contextMenus`; optional host permissions requested on user gesture only).
  - Bundle all assets, workers, and fonts locally into `dist/`.

## 3. Architecture Boundaries

- `src/config/` — Brand config, constants, feature flags.
- `src/platform/` — `PlatformAdapter` abstractions (`edge-mv3`, `web`, future `tauri`). No direct unguarded `chrome.*` calls inside `src/core/` or `src/ui/`.
- `src/core/` — Pure domain logic (PDF viewer helpers, smart text cleaner, citation engine, DOCX codec, PDF manipulation, security sanitizers, IndexedDB workspace repository). Must run cleanly in Node/Vitest without browser extension globals.
- `src/i18n/` — Typed translation catalogs and locale utilities.
- `src/ui/` — Accessible React components using semantic landmarks, native `<dialog>`, `:focus-visible`, and 24x24px minimum target sizes (WCAG 2.2 AA).
- `src/extension/` — MV3 service worker and manifest build helpers.

## 4. Security Checklist for Every Change

- Treat all opened documents (PDF, DOCX, HTML, SVG, ZIP, BIB, RIS) as untrusted input.
- Disable PDF embedded JavaScript execution (`enableScripting: false`).
- Validate every external hyperlink protocol (allow `https:`, `http:`, `mailto:` only after confirmation; reject `javascript:`, `vbscript:`, `data:`, `file:`).
- Enforce Zip Bomb limits (`MAX_FILES`, `MAX_UNCOMPRESSED_BYTES`, `MAX_COMPRESSION_RATIO`) and path traversal rejection (`..`, absolute paths, null bytes) on every archive/DOCX import.
- Never commit `.env`, API keys, certificates, or personal test documents.

## 5. Verification Before Committing

Run all checks and confirm zero regressions:
```bash
npm run typecheck
npm test
npm run build
```
Update `DEVELOPMENT_STATUS.md`, `CHANGELOG.md`, `FEATURES.md`, `FORMAT_SUPPORT_MATRIX.md`, and `CHROMEWEBSTORE.md` whenever user-facing capabilities, permissions, or architecture change.
