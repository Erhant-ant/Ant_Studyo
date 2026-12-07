# Threat Model — Ant PDF Studio

> **Methodology:** STRIDE-based threat analysis focused on a browser-extension / desktop document studio handling untrusted PDF, Office, HTML, SVG, and archive files.

---

## 1. Assets & Trust Boundaries

### Protected Assets
1. **User Research Prose & Manuscripts** (Right editor documents, version snapshots, citations).
2. **Sensitive Local Documents** (PDFs, contracts, theses, medical/legal/academic files).
3. **Browser Extension Privilege Context** (`chrome-extension://` origin with extension API access).
4. **Local Filesystem** (Files explicitly opened by user; future Native Messaging boundary).

### Trust Boundaries
- **TB-1 (Untrusted Document → Parser):** Every PDF, DOCX, HTML, SVG, ZIP, BIB, RIS file crosses from untrusted input into JS/WASM parsers.
- **TB-2 (Parsed Content → DOM / Editor):** Extracted text, HTML, images, and hyperlinks rendered in React/Tiptap DOM.
- **TB-3 (Extension Page → External URLs / Network):** Clicks on document links or user-confirmed remote PDF URL fetches.
- **TB-4 (Extension → Local Storage / Exports):** IndexedDB persistence, File System Access API writes, `.antstudio.zip` import/export.
- **TB-5 (Future Extension ↔ Native Companion):** Native Messaging JSON-RPC channel.

---

## 2. Threat Scenarios, Mitigations & Automated Test Coverage

| ID | Threat Scenario | Category | Risk | Mitigation Implemented | Verification Test |
|---|---|---|---|---|---|
| **TM-01** | **XSS via malicious DOCX / HTML / SVG / PDF metadata** (`<script>`, `onerror`, `javascript:` links) | Tampering / Elevation | Critical | Native Sanitizer API + `DOMPurify` fallback; strict MV3 CSP (`object-src 'none'`, no inline scripts); protocol allowlist rejecting `javascript:`/`vbscript:`/`data:`; React text escaping for all metadata fields. | `tests/security.test.ts` (XSS & URL sanitizer tests) |
| **TM-02** | **Malicious PDF JavaScript execution** (`/OpenAction /JS`, `/AA`) | Elevation | High | `pdfjs-dist` initialized with `enableScripting: false` & `isEvalSupported: false`; Security Inspector detects and flags `/JS` & `/JavaScript` dictionaries in loaded PDFs. | `tests/security.test.ts` & `tests/pdf-tools.test.ts` |
| **TM-03** | **Zip Bomb / Decompression DoS** via crafted `.docx` or `.antstudio.zip` | Denial of Service | High | Pre-decompression audit in `zipGuard.ts` enforcing `maxFiles <= 2000`, `maxUncompressedBytes <= 100MB`, `maxSingleFileBytes <= 50MB`, `maxRatio <= 100`. | `tests/security.test.ts` (synthetic high-ratio zip & over-limit entry tests) |
| **TM-04** | **Path Traversal in ZIP / Exported Filenames** (`../../evil`, `C:\Windows\...`, `CON`, `\0`) | Tampering | High | `pathGuard.ts` rejects traversal segments, absolute paths, control characters, and reserved OS names on archive import and sanitizes every export filename. | `tests/security.test.ts` (path traversal corpus) |
| **TM-05** | **Memory Exhaustion / Tab Crash on Giant or Malformed PDFs** | Denial of Service | High | Virtualized rendering window (`visible ± 2`), canvas eviction (`width=0;height=0`), DPR cap, off-main-thread PDF.js Worker, try/catch error boundaries per document tab. | `tests/pdf-tools.test.ts` & `scripts/benchmark-pdfs.mjs` (1,000-page benchmark) |
| **TM-06** | **Phishing / Tracking via Hidden PDF Links** | Spoofing / Info Disclosure | Medium | All external link clicks intercepted; confirmation modal displays full parsed origin/URL before opening with `noopener,noreferrer`. | `tests/security.test.ts` |
| **TM-07** | **Office Macro Execution** (`.docx` containing `vbaProject.bin` or renamed `.docm`) | Elevation | Medium | Browser OOXML parser never executes macros; OOXML inspector explicitly detects `vbaProject.bin` and warns user in Conversion Report. | `tests/docx.test.ts` |
| **TM-08** | **Metadata / PII Leakage in Shared PDFs** | Info Disclosure | Medium | Metadata Inspector surfaces Author/Creator/Producer/Subject/Keywords; Metadata Sanitizer generates clean stripped PDF copies. | `tests/pdf-tools.test.ts` |
| **TM-09** | **Data Loss via Crash, Browser Storage Eviction, or Destructive Save** | Availability / Integrity | High | 800ms debounced IndexedDB auto-save, version snapshots, soft-delete trash bin, `beforeunload` warning, non-destructive PDF operations, portable `.antstudio.zip` export. | `tests/storage.test.ts` |
| **TM-10** | **Supply-Chain / License Contamination** | Tampering / Legal | High | Strict permissive license audit (`THIRD_PARTY_LICENSES.md`), zero AGPL/GPL-only runtime deps, lockfile integrity (`package-lock.json`), zero external CDN script loading. | Dependency audit & `npm audit` |
| **TM-11** | **Future Native Messaging Arbitrary Command Execution** | Elevation | Critical | Architectural prohibition in `ADR-005`: strictly typed allowlisted RPC commands, pinned extension IDs, path canonicalization within user-granted folders only. | Design invariant (enforced before Phase 4/5 helper) |
| **TM-12** | **Future Prompt Injection via Document Text to Optional AI** | Tampering | High | Architectural rule (Section 22): document text strictly delimited as untrusted data, never system instructions; AI outputs visually separated and require explicit user approval before insertion. | Design invariant (enforced before Phase 7 AI module) |
