# Microsoft Edge Installation Guide — Ant PDF Studio

Ant PDF Studio ships as a standards-compliant **Manifest V3** browser extension designed first for **Microsoft Edge** (and compatible with Google Chrome and other Chromium browsers).

---

## 1. Build the Unpacked Extension

Prerequisites: Node.js 20+ and npm.

```bash
npm install
npm run build
```

The complete unpacked Manifest V3 extension is generated in the `dist/` directory containing:
- `dist/manifest.json`
- `dist/background.js` (MV3 service worker)
- `dist/index.html` & locally bundled JS/CSS/font/PDF.js worker assets
- `dist/icons/icon-16.png`, `icon-32.png`, `icon-48.png`, `icon-128.png`

---

## 2. Load in Microsoft Edge (Developer Mode)

1. Open Microsoft Edge and navigate to: `edge://extensions`
2. Enable **Developer mode** (toggle in the left sidebar or bottom-left).
3. Click **Load unpacked**.
4. Select the **`dist`** folder inside your `ant_pdf_studio` directory.
5. Pin **Ant PDF Studio** to the Edge toolbar from the Extensions puzzle icon.

---

## 3. Opening Local Files & Web PDFs

- **Recommended (Zero Extra Permissions):** Click the **Ant PDF Studio** toolbar icon to open the full Studio tab, then drag-and-drop local PDF/DOCX/Markdown/Image files onto the window or use **File → Open** (`Ctrl+O`).
- **Right-Click Web PDF Links:** Right-click any `.pdf` link on a webpage and choose **"Open in Ant PDF Studio"**. Ant PDF Studio opens a confirmation prompt displaying the exact URL before fetching it.
- **Optional Direct `file://` URL Access:** If you want Edge to permit extension access to local `file://` URLs directly, open `edge://extensions`, click **Details** under **Ant PDF Studio**, and enable **"Allow access to file URLs"**. Note: Ant PDF Studio works completely without enabling this toggle via drag-and-drop and the File Picker.

---

## 4. Note on Edge's Built-in PDF Viewer

Microsoft Edge's built-in PDF viewer runs in a privileged browser-internal handler that Manifest V3 extensions cannot directly override or inject scripts into. Ant PDF Studio therefore runs inside its own dedicated, sandboxed, virtualized Studio viewer tab (`index.html`), ensuring full keyboard shortcuts, zero browser-UI conflicts, strict CSP isolation, and unified side-by-side PDF + Word editing.

---

## 5. Updating or Uninstalling Safely

Before uninstalling the extension or clearing Edge's site storage, export your workspaces via **File → Backup Workspace (`.antstudio.zip`)** so all notes, citations, and drafts remain safely backed up on disk.
