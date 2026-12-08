# Candidate #04 Evaluation — Binary Archive, ZIP Security Guard & XML Processing

> **Date:** 2026-12-08  
> **Scope:** Master Migration Plan Section 15 — Candidate #04 (`src/core/security/zipGuard.ts`, `src/core/security/pathGuard.ts`, `src/core/formats/extendedCodecs.ts`)  
> **Prerequisite Gates:** Candidates #01 (`ant-pdf-content`), #02 (`ant-pdf-operations`), and #03 (`ant-search`) PASSED all 10 local verification gates & Section 20 3-layer benchmarks.

---

## 1. Current TypeScript (`JSZip`) Audit & Security Findings

| File | Current Implementation | Callers | Identified Security & Performance Gaps |
|---|---|---|---|
| `src/core/security/zipGuard.ts` | Calls `JSZip.loadAsync(data)` on main thread, then reads undocumented private `entry._data.uncompressedSize` | `docxCodec.ts`, `udfCodec.ts`, `extendedCodecs.ts`, `workspaceStore.ts`, `tests/security.test.ts` | **4 real security gaps:** (1) `JSZip.loadAsync` parses all entries into JS heap *before* `maxEntries` is enforced; (2) trusts attacker-controlled header `uncompressedSize` — a **spoofed-header Zip Bomb** (`declared=10`, actual Deflate=50 MB) bypasses `loadAndAuditZip`; (3) does not detect overlapping compressed entry ranges (`zbsm.zip` non-recursive bomb); (4) does not inspect XML entries for `<!ENTITY` (XXE/Billion Laughs) declarations |
| `src/core/formats/extendedCodecs.ts` | Calls `loadAndAuditZip` + `JSZip` `async('string')` sequentially on main thread for ODT, EPUB, XLSX, PPTX | `StudioApp.tsx`, `localFolderIndexer.ts`, tests | Main-thread synchronous/JS `pako` Deflate inflation + double archive parsing if audited separately |
| `src/core/security/pathGuard.ts` | Pure string path validator (`isSafeArchiveEntryPath`, `sanitizeFilename`) | `zipGuard.ts`, `workspaceStore.ts`, `batchQueue.ts` | Fast O(1) string check in TS; exact same rules must be enforced natively in Rust before any extraction |

---

## 2. Zero-New-Dependency Rust Crate Strategy (`rust/crates/ant-archive`)

Both **`flate2 1.1.11`** (`miniz_oxide` pure-Rust raw `DeflateDecoder`), **`crc32fast 1.5.6`**, and **`memchr 2.7`** are **already locked in `rust/Cargo.lock`** (`MIT` / `Apache-2.0` / `Unlicense`).

Therefore, implementing a clean, `#![forbid(unsafe_code)]`, checked-arithmetic PKWARE ZIP (Store `0`, Deflate `8`, ZIP64) + XML security guard in **`rust/crates/ant-archive`** requires **ZERO new external crates** (`132` locked crates unchanged, `0` copyleft risk, minimal WASM size impact)!

### Core Capabilities of `ant-archive`
1. **Pre-Parse Binary ZIP Security Auditor (`audit_zip_archive`):**
   - Reverse EOCD / ZIP64 EOCD scan directly on `&[u8]` (zero JS heap allocation).
   - Enforces `max_entries` before allocating per-entry metadata.
   - Enforces exact `pathGuard.ts` rules (`..`, `.`, leading `/`/`\`, Windows drive letters, null bytes, control chars, `>512` chars, Windows reserved device names `CON`/`PRN`/`AUX`/`NUL`/`COM1..9`/`LPT1..9`).
   - Validates every Local File Header signature & bounds, checks Central Directory vs Local Header consistency, and **rejects overlapping local data ranges** (defeats `zbsm.zip`-style bombs).
   - Performs **real streaming bounded Deflate verification** into a fixed `16 KiB` scratch buffer — catching spoofed-header Zip Bombs (`declared=10`, real inflated `>limit` or `ratio > maxCompressionRatio`) using constant `O(1)` memory, AND verifies CRC-32 checksums!
   - Optionally scans XML entries (`.xml`, `.rels`, `.xhtml`, `.opf`, `.ncx`) for `<!ENTITY` (Billion Laughs / XXE) patterns!
2. **Single-Pass Bounded Archive Extraction (`audit_and_extract_entries`):**
   - Audits the full archive AND extracts requested entries (or all entries matching a safe allowlist/prefix/suffix, e.g., ODT `content.xml`, XLSX `xl/*.xml`, PPTX `ppt/slides/*.xml`, EPUB `META-INF/container.xml` + `.xhtml` chapters) in **one single Rust/WASM Worker pass**, returning raw packed binary buffers (`Uint8Array` + `Uint32Array` lengths — zero Base64/JSON byte encoding!).
3. **Controlled Integration & Section 20 Measurement Gate:**
   - Benchmark Native Rust Criterion + Real Microsoft Edge Browser WASM Worker vs `JSZip` on small (`25 KB`), medium (`500 KB` / `100` entries), large (`5 MB` / `300` entries), and Zip-Bomb (`3 MB` zeros + spoofed-header bomb) archives before finalizing default routing!
