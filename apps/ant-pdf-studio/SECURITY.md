# Security Policy — Ant PDF Studio

## 1. Security Posture

Ant PDF Studio processes complex, untrusted document formats (PDF, DOCX, HTML, SVG, ZIP, BibTeX, RIS) entirely locally on the user's device. Every opened file is treated as **untrusted input** until validated and isolated.

## 2. Enforced Security Controls

### 2.1 Extension & Web Platform Hardening
- **Strict Manifest V3 CSP:** `script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`.
- **Zero Inline Code:** No inline `<script>`, no inline event handlers (`onclick`, `onerror`), no `eval()`, no `new Function()`.
- **Minimal Permissions:** Required permissions are strictly `["storage", "contextMenus"]`. Remote URL fetching requires explicit user consent and per-origin optional host permission.

### 2.2 Document & Content Isolation
- **PDF JavaScript Disabled:** `pdfjs-dist` is configured with `enableScripting: false` and `isEvalSupported: false` so embedded PDF JavaScript cannot execute.
- **External Link Protection:** Every hyperlink inside PDFs or imported documents is validated against a strict protocol allowlist (`https:`, `http:`, `mailto:`). Protocols such as `javascript:`, `vbscript:`, `data:`, and `file:` are unconditionally rejected. Safe external links trigger an explicit confirmation dialog showing the full target URL before opening with `noopener,noreferrer`.
- **HTML & SVG Sanitization:** All untrusted HTML (from DOCX import, HTML files, or pasted rich content) is sanitized using the browser's native Sanitizer API (`Element.setHTML` / `Document.parseHTML`) where available and `DOMPurify` as fallback, stripping `<script>`, `<iframe>`, `<object>`, `<embed>`, event handler attributes, and dangerous URL schemes.
- **Macro Non-Execution:** Office files containing VBA macros (`vbaProject.bin`) are never executed; the OOXML inspector detects macros and warns the user clearly in the Conversion Report.

### 2.3 Archive & File System Defenses
- **Zip Bomb Protection (`src/core/security/zipGuard.ts`):** Before decompressing any `.docx` or `.antstudio.zip` archive, entries are audited against strict thresholds:
  - Maximum entry count: `2,000` files
  - Maximum total uncompressed size: `100 MB`
  - Maximum single entry size: `50 MB`
  - Maximum compression ratio: `100:1` (for entries > 1 MB)
- **Path Traversal Protection (`src/core/security/pathGuard.ts`):** Rejects archive entries or filenames containing `..`, null bytes (`\0`), drive letters (`C:`), Windows reserved device names (`CON`, `NUL`, `PRN`, `AUX`), or leading path separators.
- **Malformed File Resilience:** Corrupted/truncated PDFs and malformed OOXML packages are caught cleanly without crashing open workspaces or losing editor state.

### 2.4 Metadata & Privacy Hygiene
- Built-in **PDF Security & Metadata Inspector** scans loaded PDFs for metadata leaks (Author, Creator, Producer, Keywords), embedded JavaScript actions, embedded file attachments, and external URI annotations.
- **Metadata Sanitizer** exports a clean PDF copy with identifying document metadata stripped.
- Application logs never record user file contents, personal filenames, or local filesystem paths.

### 2.5 Future Native Companion Security Mandate
Any future Native Messaging helper (Phase 4/5/7) MUST:
- Pin exact `allowed_origins` to signed extension IDs.
- Accept only strictly validated, typed allowlisted RPC commands (never arbitrary shell execution).
- Canonicalize and restrict filesystem reads/writes exclusively to user-selected files/directories.

## 3. Reporting Vulnerabilities

If you discover a security issue, please report it privately via the repository security advisory process with reproduction steps and synthetic (non-sensitive) proof-of-concept files.
