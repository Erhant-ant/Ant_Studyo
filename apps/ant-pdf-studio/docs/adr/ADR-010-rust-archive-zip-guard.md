# ADR-010: Rust/WASM Binary Archive Security Guard & Bounded Extractor (`ant-archive`)

- **Status:** Accepted & Verified (Candidate #04 — Section 20 Benchmark Gate Passed)
- **Date:** 2026-12-08
- **Extends:** `ADR-HYBRID-RUST-WASM.md` (ADR-007), `ADR-008`, `ADR-009`

---

## 1. Context

Ant PDF Studio opens untrusted ZIP-container document formats (`DOCX`, `UDF`, `ODT`, `EPUB`, `XLSX`, `PPTX`, and `.antstudio.zip` workspace backups) directly in the browser. Current `src/core/security/zipGuard.ts` delegates archive loading to `JSZip` on the main thread and checks only the attacker-declared Central Directory `uncompressedSize` metadata — leaving gaps against pre-parse entry-flood DoS, spoofed-header Zip Bombs, overlapping local data ranges, and XML `<!ENTITY` bombs, while executing Deflate decompression synchronously in JavaScript on the main thread.

---

## 2. Decision

1. **Create Platform-Independent Crate `rust/crates/ant-archive` (`#![forbid(unsafe_code)]`, Zero New External Crates):**
   - Reuses `ant-core`, `flate2` (`miniz_oxide`), `crc32fast`, `memchr`, and `serde` already locked in `rust/Cargo.lock`.
   - Implements a zero-panic, checked-arithmetic PKWARE ZIP (Store `0`, Deflate `8`, ZIP64) parser with:
     - Pre-allocation `max_entries` enforcement,
     - Exact `pathGuard.ts` traversal & Windows reserved-name validation,
     - Local File Header consistency & non-overlapping compressed range enforcement (`zbsm.zip` defense),
     - Constant-memory (`16 KiB` scratch buffer) **real streaming Deflate decompression & CRC-32 audit** (defeats spoofed-header Zip Bombs!),
     - XML `<!ENTITY` (XXE/Billion Laughs) rejection guard,
     - Single-pass bounded entry extraction (`audit_and_extract_entries`).
2. **Expose Packed-Binary Entrypoints in `ant-wasm` & `rust.worker.ts`:**
   - `auditZipWasm(archive_bytes, limits_json)` -> structured `ZipAuditReport` JSON.
   - `extractZipEntriesWasm(archive_bytes, filter_json, limits_json)` -> binary `WasmArchiveExtractOutput` (`takeBytes()` packed raw entries + compact JSON manifest with entry names & byte lengths; Transferable `ArrayBuffer` across Worker!).
3. **Strict Engine Abstraction & Section 9 Controlled Fallback (`src/engines/archiveRegistry.ts`):**
   - Defines `ArchiveEngine` contract with `WasmArchiveEngine` (Worker + Direct Node/Vitest) and `TypeScriptArchiveEngine` (`JSZip` fallback).
   - Security rejections (`ZIP_BOMB`, `UNSAFE_ARCHIVE_PATH`, `OVERLAPPING_ZIP_ENTRIES`, `INVALID_ARCHIVE`, `XML_ENTITY_BOMB`, `INPUT_TOO_LARGE`) **NEVER** trigger fallback!
   - Integrates `auditZip` as the mandatory pre-parse security gate in `loadAndAuditZip` (preserving its exact `{ zip: JSZip; audit }` API), AND uses single-pass `extractEntries` in `extendedCodecs.ts` (`ODT`, `EPUB`, `XLSX`, `PPTX`) wherever Section 20 browser WASM benchmarks confirm speed & correctness wins.

---

## 3. Consequences

- **Positive:** Closes real spoofed-header and overlapping Zip Bomb vectors, eliminates main-thread Deflate jank on large OOXML/ODF/EPUB packages, adds zero external crates, and stays 100% reusable for future native Tauri desktop builds.
- **Trade-Off:** When callers require a full `JSZip` object (`loadAndAuditZip` for `DOCX`, `UDF`, `.antstudio.zip`), running the Rust security pre-audit before `JSZip.loadAsync` adds a fast binary verification pass (`0.2–1.7 ms`) in exchange for closing pre-parse entry-flood DoS, spoofed-header Zip Bombs, overlapping `zbsm.zip` entries, and XML `<!ENTITY` XXE vectors. Callers migrated to single-pass `auditAndExtractZipEntries` (`ODT`, `EPUB`, `XLSX`, `PPTX` in `extendedCodecs.ts`) bypass `JSZip` completely and run **`-68.9%` to `-81.8%` faster (`3.2×`–`5.5×`)** in real Microsoft Edge with only **`+33.4 KB` gzip** WASM delta (`+0.04 MB` MV3 ZIP) and **0 new external crates**.
