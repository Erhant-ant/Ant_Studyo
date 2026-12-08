# Migration Report — Candidate #03: Full-Text & Turkish Search Indexing

> **Date:** 2026-12-08  
> **Scope:** `src/core/text/turkishLocale.ts`, `src/core/search/localFolderIndexer.ts`, `src/ui/sidebar/LeftSidebar.tsx`  
> **Decision Reference:** [`docs/adr/ADR-009-rust-search-index.md`](../adr/ADR-009-rust-search-index.md)  
> **Acceptance Status:** **ACCEPTED** under Master Plan Section 20 (3-Layer Real Benchmarks vs Optimized TypeScript + 100% Parity + Zero New Third-Party Crates)

---

## 1. Delivered Components

### Rust Core (`rust/crates/ant-search`, `#![forbid(unsafe_code)]`, 0 New External Crates!)
- Reuses `unicode-normalization` and `memchr` already locked in `rust/Cargo.lock` (**zero** new external dependencies; `132` total locked packages, `0` copyleft).
- **`turkish.rs`:** Exact Unicode NFC (O(1) pure-ASCII fast path), exact Turkish `tr-TR` case folding (`İ -> i`, `I -> ı`), standard case folding (`I -> i`), Unicode `\p{L}\p{N}_` whole-word boundary verification, and lazy bounded snippet generation matching `turkishLocale.ts` character-for-character.
- **`index.rs`:** Session-resident **64-bit packed superset trigram inverted index** (`HashMap<u64, Vec<u32>>`, page-level postings) where a single compact index serves all 4 search modes (`turkishAware=true/false`, `caseSensitive=true/false`, `wholeWord=true/false`) with 100% recall via shortest-first galloping posting-list intersection and 100% precision via SIMD `memchr::memmem` verification. Supports incremental `upsert_documents`, `remove_document`, automatic tombstone compaction, `clear`, and explicit DoS limits (`max_indexed_docs`, `max_indexed_bytes`, `max_query_chars`).

### TypeScript Fast-Path Optimization, Worker Bridge & Non-Blocking UI
- **`src/core/text/turkishLocale.ts`:** Added 1:1 BMP fast-path inside `findTextMatches` eliminating per-character `toLocaleLowerCase('tr-TR')` ICU loops on 99.99% of Turkish+English pages (accelerating both single-PDF search and the TypeScript fallback baseline).
- **`rust/crates/ant-wasm` & `src/workers/rust.worker.ts`:** Added session search index lifecycle (`createSearchIndex`, `upsertSearchDocs`, `removeSearchDoc`, `clearSearchIndex`, `querySearchIndex`, `closeSearchIndex`) inside the existing single Web Worker; query-time IPC sends only ~120 B JSON (zero corpus re-transfer on keystrokes).
- **`src/engines/searchRegistry.ts` & `src/ui/sidebar/LeftSidebar.tsx`:** Moved multi-document local folder search out of synchronous JSX render into a cancellation-safe async `useEffect` calling `searchEngineRegistry` (`WasmSearchEngine` with Section 9 Controlled Fallback to `TypeScriptSearchEngine`). Zero UI/feature regressions; existing synchronous `searchIndexedDocuments(...)` public API preserved intact.

---

## 2. Verified 3-Layer Performance Results

### Layer A — Native Rust Criterion (`cargo bench -p ant-search --bench search_bench`)
| Corpus | Query | Median Latency | Effective Throughput |
|---|---|---:|---:|
| `500 docs × 1p` | `turkish_hit_istanbul` / `zero_hit_miss` / `common_word_whole` | `35.6 µs` / `836 ns` / `1.22 ms` | `13.9` / `590.6 GiB/s` / `413.9 MiB/s` |
| `500 docs × 5p (2.5 MB)` | `turkish_hit_istanbul` / `zero_hit_miss` / `common_word_whole` | **`37.6 µs`** / **`912 ns`** / `3.23 ms` | `65.5` / `2,697 GiB/s` / `780.8 MiB/s` |
| `2,000 docs × 5p (10 MB)` | `turkish_hit_istanbul` / `zero_hit_miss` / `common_word_whole` | **`153.3 µs`** / **`888 ns`** / `12.97 ms` | `64.2` / `11,086 GiB/s` / `776.9 MiB/s` |

### Layer B — Real Microsoft Edge (`158.0.4370.45`) Browser WASM Worker vs Optimized TypeScript
| Corpus (1-Time Worker Sync) | Query (Hits) | Optimized TS Med (LT) | Rust WASM Direct Med | Rust WASM Worker Med (Xfer, LT) | Speedup (Worker vs Opt TS) |
|---|---|---:|---:|---:|---:|
| `500 docs × 5p` (`2.5 MB`, sync `133.9 ms`) | `turkish_hit_istanbul` (`20`) | `12.20 ms` (`1` LT) | `0.35 ms` | **`0.60 ms`** (`0.15 ms`, **`0` LT**) | **`-95.1%` (20.3×)** |
| `500 docs × 5p` (`2.5 MB`) | `zero_hit_miss` (`0`) | `10.90 ms` (`1` LT) | `0.30 ms` | **`0.35 ms`** (`0.10 ms`, **`0` LT**) | **`-96.8%` (31.1×)** |
| `500 docs × 5p` (`2.5 MB`) | `common_word_whole` (`500`) | `19.50 ms` (`1` LT) | `4.85 ms` | **`5.30 ms`** (`0.35 ms`, **`0` LT**) | **`-72.8%` (3.7×)** |
| `2,000 docs × 5p` (`10 MB`, sync `541.7 ms`) | `turkish_hit_istanbul` (`80`) | `48.10 ms` (`1` LT) | `1.00 ms` | **`1.05 ms`** (`0.15 ms`, **`0` LT**) | **`-97.8%` (45.8×)** |
| `2,000 docs × 5p` (`10 MB`) | `zero_hit_miss` (`0`) | `45.95 ms` (`1` LT) | `1.20 ms` | **`1.15 ms`** (`0.20 ms`, **`0` LT**) | **`-97.5%` (40.0×)** |
| `2,000 docs × 5p` (`10 MB`) | `common_word_whole` (`2,000`) | `89.70 ms` (`1` LT) | `19.85 ms` | **`20.35 ms`** (`1.10 ms`, `1` LT) | **`-77.3%` (4.4×)** |

---

## 3. Verification, Bundle Impact & Rollback

- **Tests Passing:** `20 / 20` Rust tests (512-case `proptest` fuzz across all 3 core crates), `85 / 85` Vitest tests (`13` suites incl. 11-mode exact parity in `tests/engine-parity/search-engine-parity.test.ts`), `23 / 23` live Microsoft Edge E2E checks, `0` console/CSP errors, `0` npm CVEs.
- **Bundle Impact:** `ant_wasm_bg.wasm` = `1,173.07 KB` raw / `497.28 KB` gzip (`+34.7 KB` gzip over Candidate #02); MV3 release ZIPs = `12.26 MB` (`+0.03 MB` / `+0.25%`); lazy-loaded on demand (`0 ms` startup impact; `25.6 ms` cold Worker init).
- **Instant Runtime Rollback:** Calling `searchEngineRegistry.setPreferredEngine('typescript')` reverts multi-document folder search immediately to the optimized TypeScript engine.
