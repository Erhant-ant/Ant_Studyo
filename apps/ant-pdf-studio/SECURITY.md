# Security Policy — Ant PDF Studio

## 1. Security Posture

Ant PDF Studio processes complex, untrusted document formats (PDF, DOCX, HTML, SVG, ZIP, BibTeX, RIS) entirely locally on the user's device. Every opened file is treated as **untrusted input** until validated and isolated.

## 2. Enforced Security Controls

### 2.1 Extension & Web Platform Hardening
- **Strict Manifest V3 CSP:** `script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`.
- **Zero Inline Code:** No inline `<script>`, no inline event handlers (`onclick`, `onerror`), no `eval()`, no `new Function()`.
- **Minimal Permissions & Strict IPC Sender Isolation:** Required permissions are strictly `["storage", "contextMenus"]`. Service worker `onMessage` handlers strictly verify `sender.id === chrome.runtime.id` and restrict on-demand `REQUEST_ORIGIN_PERMISSION` to validated single-origin `https://host/*` / `http://host/*` patterns (unconditionally blocking `<all_urls>` or `*://*/*`).

### 2.2 Document & Content Isolation
- **PDF JavaScript Disabled:** `pdfjs-dist` v6 runs without any PDF scripting sandbox (`enableXfa: false`, zero JS interpreter instantiated) so embedded PDF JavaScript cannot execute.
- **External Link & AI Endpoint Protection:** Every hyperlink inside PDFs, Tiptap editor (`isAllowedUri`), Markdown/HTML exports, or imported documents is validated against a strict protocol allowlist (`https:`, `http:`, `mailto:`). Protocols such as `javascript:`, `vbscript:`, `data:`, and `file:` are unconditionally rejected. Safe external links trigger an explicit confirmation dialog showing the full target URL before opening with `noopener,noreferrer`. Opt-in AI endpoints strictly enforce **HTTPS-only** for cloud providers (preventing cleartext API key transmission) and **loopback-only (`127.0.0.1`/`localhost`) or HTTPS** for local endpoints (preventing SSRF).
- **HTML, SVG & Export Sanitization:** All untrusted HTML (DOCX, EPUB, HTML, XLSX, PPTX) is sanitized via native Sanitizer API / DOMPurify; untrusted `.svg` uploads are sanitized via `sanitizeSvgToString` (stripping `<script>`, `<foreignObject>`, `onload`/`onerror`, and `javascript:` hrefs) before preview or editor insertion; exported Standalone HTML documents include an embedded `<meta http-equiv="Content-Security-Policy">` header; CSV exports neutralize Excel/Calc formula injection (CWE-1236) via `csvGuard.ts`.
- **Prototype Pollution & Archive Validation:** `.antstudio.zip` workspace restores strip `__proto__`/`constructor`/`prototype` JSON keys and validate every `archivePath` against path traversal alongside Zip Bomb limits.
- **Macro Non-Execution:** Office files containing VBA macros (`vbaProject.bin`) are never executed; the OOXML inspector detects macros and warns the user clearly in the Conversion Report.

### 2.3 Archive & File System Defenses
- **Zip Bomb Protection (`src/core/security/zipGuard.ts`):** Before decompressing any `.docx` or `.antstudio.zip` archive, entries are audited against strict thresholds:
  - Maximum entry count: `2,000` files
  - Maximum total uncompressed size: `100 MB`
  - Maximum single entry size: `50 MB`
  - Maximum compression ratio: `100:1` (for entries > 1 MB)
- **Path Traversal Protection (`src/core/security/pathGuard.ts`):** Rejects archive entries or filenames containing `..`, null bytes (`\0`), drive letters (`C:`), Windows reserved device names (`CON`, `NUL`, `PRN`, `AUX`), or leading path separators.
- **Malformed File Resilience & Rust/WASM DoS Bounds:** Corrupted/truncated PDFs and malformed OOXML packages are caught cleanly without crashing open workspaces or losing editor state. The Rust PDF content-stream engine (`ant-core`, `ant-pdf-content`, `ant-wasm`) enforces `#![forbid(unsafe_code)]`, returns structured `Result<T, AntError>` (zero panics on untrusted bytes), and caps untrusted streams at `32 MiB`, `1,500,000` tokens, `500,000` operators, `64` container nesting depth, `128` graphics stack depth, and `64` concurrent WASM handles — verified by 256-case `proptest` fuzzing and zero MV3 CSP relaxation.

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
