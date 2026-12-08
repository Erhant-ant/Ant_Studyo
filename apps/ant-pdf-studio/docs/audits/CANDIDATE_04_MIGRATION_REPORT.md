# Migration Report — Candidate #04: Binary Archive Security Guard & Bounded Extractor

> **Date:** 2026-12-08  
> **Scope:** `src/core/security/zipGuard.ts`, `src/core/formats/extendedCodecs.ts` (ODT, EPUB, XLSX, PPTX)  
> **Decision Reference:** [`docs/adr/ADR-010-rust-archive-zip-guard.md`](../adr/ADR-010-rust-archive-zip-guard.md)  
> **Acceptance Status:** **ACCEPTED** under Master Plan Section 20 (3-Layer Real Benchmarks + Spoofed-Header/Overlap/XXE Security Proof + 0 New External Crates)

---

## 1. Delivered Components & Security Upgrades

### Rust Core (`rust/crates/ant-archive`, `#![forbid(unsafe_code)]`, 0 New External Crates!)
- Reuses `flate2` (`miniz_oxide`), `crc32fast`, and `memchr` already locked in `rust/Cargo.lock` (`132` total locked packages, `0` copyleft).
- **`zip_guard.rs`:** Checked-arithmetic PKWARE ZIP (Store `0`, Deflate `8`, ZIP64) binary auditor & single-pass extractor closing **4 real security gaps** in header-only `JSZip` checks:
  1. **Pre-Allocation `max_entries` Enforcement:** Rejects entry-flood archives before allocating per-entry metadata or touching JS heap.
  2. **Spoofed-Header Zip Bomb Defense:** Streams every Deflate entry through a constant `16 KiB` scratch buffer counting real inflated bytes and validating CRC-32, immediately aborting spoofed archives that claim small header sizes while inflating past `maxSingleEntryBytes`, `maxTotalUncompressedBytes`, or `maxCompressionRatio`.
  3. **Overlapping Local Payload Range Defense (`zbsm.zip`):** Sorts `[data_start..data_end]` ranges and rejects overlapping compressed payloads as `ZipBombDetected`.
  4. **Local vs Central Directory Consistency + Path & XXE Guard:** Exact `pathGuard.ts` parity (`..`, `.`, leading `/`/`\`, Windows drive letters, null bytes, control chars, `>512` bytes, Windows device names) plus streaming chunk-boundary-safe `<!ENTITY` (XXE / Billion Laughs) rejection in XML/XHTML/OPF/RELS/SVG entries (`xml_guard.rs`).

### TypeScript Integration & Controlled Fallback
- **`src/engines/archiveRegistry.ts` & `rust.worker.ts`:** Packed binary Transferable `ArrayBuffer` transport with Section 9 Controlled Fallback (**never** falling back on `ZIP_BOMB`, `UNSAFE_ARCHIVE_PATH`, `INVALID_ARCHIVE`, `XML_ENTITY_BOMB`, `INPUT_TOO_LARGE`, or `CANCELLED`).
- **`src/core/security/zipGuard.ts`:** `loadAndAuditZip` executes `archiveEngineRegistry.auditZip` **before** `JSZip.loadAsync` (securing DOCX, UYAP `.udf`, and `.antstudio.zip` backups with 100% API compatibility), and exports `auditAndExtractZipEntries` for single-pass extraction.
- **`src/core/formats/extendedCodecs.ts`:** Migrated `importOdtEditable`, `importEpubReadable`, `importXlsxEditable`, and `importPptxReadable` to single-pass `auditAndExtractZipEntries` (eliminating redundant `JSZip.loadAsync` parsing).

---

## 2. Verified 3-Layer Performance Results

### Layer A — Native Rust Criterion (`cargo bench -p ant-archive --bench archive_bench`)
| Archive Workload | Full Streaming Verified Audit (Median / Thrpt) | Single-Pass Audit + Extract (Median / Thrpt) |
|---|---:|---:|
| `20 entries / 80 KB` | **`228.6 µs`** (`341.8 MiB/s`) | **`214.0 µs`** (`365.1 MiB/s`) |
| `100 entries / 1.6 MB` | **`1.74 ms`** (`900.0 MiB/s`) | **`2.64 ms`** (`592.9 MiB/s`) |
| `300 entries / 9.6 MB` | **`7.27 ms`** (**`1.26 GiB/s`**) | **`14.42 ms`** (**`650.3 MiB/s`**) |

### Layer B — Real Microsoft Edge (`158.0.4370.45`) Browser WASM Worker vs `JSZip` (`auditAndExtract`)
| Archive Workload (ZIP → Inflated) | `JSZip` Med / p95 | Rust WASM Direct Med | Rust WASM Worker Med / p95 (Xfer) | Speedup (Worker vs `JSZip`) |
|---|---:|---:|---:|---:|
| `20_entries_80KB` (`5.9 KB` → `84.9 KB`) | `2.20 / 3.30 ms` | `0.30 ms` | **`0.40 / 0.70 ms`** (`0.10 ms`) | **`-81.8%` (5.5×)** |
| `100_entries_1.6MB` (`33.6 KB` → `1,671.5 KB`) | `14.55 / 21.90 ms` | `2.85 ms` | **`3.90 / 11.50 ms`** (`0.65 ms`) | **`-73.2%` (3.7×)** |
| `300_entries_9.6MB` (`118.3 KB` → `9,980.3 KB`) | `49.15 / 51.60 ms` | `16.40 ms` | **`15.30 / 27.00 ms`** (`0.60 ms`) | **`-68.9%` (3.2×)** |

---

## 3. Verification, Bundle Impact & Rollback

- **Tests Passing:** `25 / 25` Rust tests (640-case `proptest` fuzz across all 4 core crates), `89 / 89` Vitest tests (`14` suites incl. `tests/engine-parity/archive-engine-parity.test.ts` proving real ODT/UDF byte-for-byte parity + spoofed-header Zip Bomb & XXE rejection), `23 / 23` live Edge E2E checks, `0` console/CSP errors, `0` npm CVEs.
- **Bundle Impact:** `ant_wasm_bg.wasm` = `1,229.66 KB` raw / `530.68 KB` gzip (`+33.4 KB` gzip over Candidate #03); MV3 release ZIPs = `12.30 MB` (`+0.04 MB` / `+0.33%`); lazy-loaded on demand (`0 ms` startup impact; `21.7 ms` cold Worker init).
- **Instant Runtime Rollback:** Calling `archiveEngineRegistry.setPreferredEngine('typescript')` reverts archive operations to `JSZip` immediately.
