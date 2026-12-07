# ADR-005: Edge Manifest V3 Technical Constraints, Security Boundaries & Companion Path

- **Status:** Accepted
- **Date:** 2026-12-07

## Context

Section 4 requires explicit research and architectural solutions for Chromium/Edge Manifest V3 constraints, local file handling, built-in PDF viewer limits, WASM/CSP compatibility, and future native helper security.

## Constraint Analysis & Engineering Solutions

| Constraint | Reality in Microsoft Edge (MV3) | Architectural Solution in Ant PDF Studio |
|---|---|---|
| **Edge Built-in PDF Viewer Interception** | Edge's built-in Chromium/Adobe-powered PDF viewer runs inside a privileged internal MIME handler that extensions cannot directly inject DOM/scripts into. | Provide our own full-featured Studio viewer (`index.html`). Launch via extension toolbar click, right-click context menu ("Open PDF Link in Ant PDF Studio"), drag-and-drop, or file picker. Never use brittle DOM hacks on Edge's internal PDF viewer. |
| **Local `file://` Access Permissions** | Chromium blocks extension access to `file://` URLs unless the user explicitly toggles *"Allow access to file URLs"* in `edge://extensions`. | Primary local file opening uses standard `<input type="file">`, drag-and-drop (`DataTransfer`), and the File System Access API (`showOpenFilePicker`), which work immediately with zero special extension permissions. Clear instructions in `EDGE_INSTALLATION.md` explain optional `file://` access. |
| **MV3 Strict CSP & WebAssembly** | MV3 forbids `eval()`, `new Function()`, inline `<script>`, and remote code loading. WASM instantiation requires `'wasm-unsafe-eval'` in `extension_pages`. | Set `content_security_policy.extension_pages` to `"script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"`. Bundle all scripts, workers, fonts, and WASM locally. Zero inline scripts or handlers anywhere. |
| **Minimal Extension Permissions** | Broad `<all_urls>` or `tabs` permissions trigger privacy concerns and store review scrutiny. | Request ONLY `["storage", "contextMenus"]` as required permissions. Use `optional_host_permissions: ["https://*/*", "http://*/*"]` ONLY if a user explicitly chooses to fetch a remote PDF link from the context menu with per-origin consent. |
| **Large PDF Memory Limits** | Browser tabs typically hit renderer memory pressure around 1–2 GB when rendering hundreds of full-resolution canvases simultaneously. | Strict `IntersectionObserver`-based virtualization rendering only visible pages + buffer, capped canvas DPR scaling, LRU canvas eviction/destruction (`width = 0; height = 0`), and PDF.js off-main-thread Web Worker parsing. |
| **Untrusted Documents (XSS, PDF JS, Macros, Zip Bombs)** | Malicious PDFs can contain JavaScript actions, external tracking links, malformed object graphs; DOCX/ZIP packages can contain Zip Bombs or path traversal entries (`../../`). | Treat every opened file as untrusted: PDF.js runs with `enableScripting: false` (blocks PDF JS execution), external links require explicit user confirmation and reject `javascript:`/`data:`/`vbscript:`, HTML/DOCX previews pass through native Sanitizer API / DOMPurify, ZIP/DOCX decompression enforces max file count, max uncompressed size (100 MB), max compression ratio (100:1), and path traversal rejection. |
| **Future Local Companion App (Native Messaging / Tauri)** | Native OCR (Tesseract/PaddleOCR), LibreOffice headless, QPDF, and local folder indexing beyond browser File System Access need native OS execution. | **Security Mandate:** Any future Native Messaging helper MUST expose a strict, typed, allowlisted JSON-RPC schema (e.g., `ocrPage`, `convertDocx`, `verifySignature`) with pinned extension IDs (`allowed_origins`), path canonicalization against user-granted directories only, and **NEVER** expose a general-purpose shell/command execution endpoint. |

## Decision

Implement all browser-side defenses immediately in Phase 1–3; keep extension permissions strictly minimal; enforce zero telemetry and zero unauthorized outbound requests.
