# Multi-Platform Packaging & Distribution Guide — Ant PDF Studio

Ant PDF Studio shares **one single offline-first TypeScript/React/WASM codebase** (`src/core/` + `src/ui/` + `src/platform/adapter.ts`) across Microsoft Edge, Google Chrome, Mozilla Firefox, standalone web, and Tauri v2 desktop builds (Windows, macOS, Linux).

---

## 1. Automated Multi-Browser MV3 Packaging (`npm run package:all`)

After building `dist/` cleanly:

```bash
npm run build
npm run package:all
```

`scripts/package-releases.mjs` audits `dist/` (rejecting `.env`, `.map`, `.git`, `node_modules`, and store drafts) and emits three verified ZIP archives with SHA-256 checksums into `releases/`:

| Target Store | Archive | Manifest Adaptations |
|---|---|---|
| **Microsoft Edge Add-ons** | `releases/ant-pdf-studio-edge-mv3-v1.0.0.zip` | Exact MV3 service worker (`background.js`), minimal `storage` + `contextMenus` permissions, strict CSP |
| **Chrome Web Store** | `releases/ant-pdf-studio-chrome-mv3-v1.0.0.zip` | Adds `minimum_chrome_version: "120"` |
| **Mozilla Firefox Add-ons (AMO)** | `releases/ant-pdf-studio-firefox-mv3-v1.0.0.zip` | Adapts `background.scripts: ["background.js"]` + `browser_specific_settings.gecko` (`strict_min_version: "128.0"`) |

Checksums are written to `releases/SHA256SUMS.txt`.

---

## 2. Loading Locally in Chrome & Firefox

### Google Chrome
1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** and choose `dist/`

### Mozilla Firefox (Temporary Add-on)
1. Unzip `releases/ant-pdf-studio-firefox-mv3-v1.0.0.zip` to a local folder
2. Open `about:debugging#/runtime/this-firefox`
3. Click **Load Temporary Add-on...** and select `manifest.json` inside the unzipped Firefox folder

---

## 3. Standalone Desktop Application (Tauri v2 — Windows / macOS / Linux)

The desktop configuration is pre-configured in [`desktop/tauri.conf.json`](desktop/tauri.conf.json) pointing directly to `../dist` with strict offline CSP and zero external asset origins.

- `src/platform/adapter.ts` already auto-detects Tauri via `'__TAURI_INTERNALS__' in window` (`runtime: 'tauri'`).
- To initialize Rust native bindings when ready for desktop installers (`MSI`, `NSIS`, `DMG`, `AppImage`, `DEB`), install Rust + `@tauri-apps/cli` and point Tauri at `desktop/tauri.conf.json`.

---

## 4. Optional Native Messaging Companion Security Contract

Core PDF viewing, editing, DOCX/ODT/EPUB/XLSX/PPTX codecs, offline TR+EN OCR, AcroForms, ECDSA sealing, and verified physical redaction run **100% inside the browser with zero companion binaries required**.

If an enterprise deployment adds an optional local companion (e.g., LibreOffice headless `.doc` conversion or QPDF AES-256 encryption), it MUST follow these binding security invariants:
1. **Strict Extension Origin Allowlist:** `allowed_origins` in the Native Messaging host manifest MUST list only the signed extension ID.
2. **Zero Arbitrary Shell Execution:** Never invoke `sh -c` or `cmd.exe /c` with document strings; pass fixed `argv` arrays only.
3. **Explicit Schema & Size Limits:** Reject any JSON message missing a versioned command enum or exceeding payload bounds.
4. **Canonical Temporary Paths:** Operate exclusively inside an isolated per-job temp directory validated against path traversal, wiping temporary files on completion.
