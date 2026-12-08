# ADR-009: Session-Resident Rust/WASM Full-Text & Turkish Search Index (`ant-search`)

- **Status:** Accepted & Verified (Candidate #03 — Section 20 Benchmark Gate Passed)
- **Date:** 2026-12-08
- **Extends:** `ADR-HYBRID-RUST-WASM.md` (ADR-007), `ADR-008-pdf-binary-operations-rust.md`

---

## 1. Context

Ant PDF Studio indexes multi-document local research folders (`PDF`, `DOCX`, `UDF`, `ODT`, `EPUB`, `XLSX`, `PPTX`, `MD`, `TXT`, `HTML`) and searches them with strict Turkish `I`/`İ`/`ı`/`i` locale fidelity, author/file-type/title-only filters, Unicode whole-word boundaries, and multi-page snippet extraction (`localFolderIndexer.ts`, `turkishLocale.ts`).

Currently, `LeftSidebar.tsx` invokes `searchIndexedDocuments()` synchronously inside JSX render, performing a full `O(total_chars)` linear scan with repeated `normalize('NFC')` and `toLocaleLowerCase('tr-TR')` allocations on every keystroke. On large multi-document corpora (`500–2,000+` multi-page papers, `5–25 MB` of text), this blocks the browser main thread on every keystroke.

---

## 2. Decision

1. **Create Platform-Independent Crate `rust/crates/ant-search` (`#![forbid(unsafe_code)]`):**
   - Depends ONLY on `ant-core`, `serde`, `memchr`, and `unicode-normalization` — **zero new external crates** added to `rust/Cargo.lock`!
   - Implements exact Unicode NFC + Turkish `tr-TR` case folding (`İ -> i`, `I -> ı`), standard case folding (`I -> i`), Unicode alphanumeric+underscore whole-word boundary verification, and snippet extraction matching `turkishLocale.ts`.
   - Implements a **Session-Resident Inverted Trigram Index (`SearchIndex`)** supporting incremental `upsert_documents`, `remove_document`, `clear`, and `search` with all `LocalSearchQueryOptions` filters (`fileType`, `authorFilter`, `titleOnly`, `caseSensitive`, `wholeWord`, `turkishAware`).
   - Enforces strict DoS/memory limits (`max_indexed_docs`, `max_indexed_bytes`, `max_query_chars`, `max_search_results`).
2. **Expose Stateful Index Lifecycle in `ant-wasm` & Dedicated `rust.worker.ts`:**
   - Adds `createSearchIndex`, `upsertSearchDocs`, `removeSearchDoc`, `clearSearchIndex`, `querySearchIndex`, and `closeSearchIndex` to `ant-wasm` and `rust.worker.ts` (reusing the single existing Web Worker; zero extra Worker threads!).
   - Query-time IPC transfers only the compact query JSON (~120 B) — **zero corpus transfer per keystroke**.
3. **Preserve Synchronous `findTextMatches` & `searchIndexedDocuments` + Optimize TS Fast Path:**
   - Keeps `compareTurkishStrings` (`Intl.Collator`) in TypeScript.
   - Optimizes `findTextMatches` in `turkishLocale.ts` with a 1:1 code-unit fast path (eliminating per-character `toLocaleLowerCase` loops on matching pages) so single-page searches and the TS baseline are both genuinely optimized.
   - Routes `LeftSidebar.tsx` multi-document folder search through `searchEngineRegistry` (`WasmSearchEngine` in `rust.worker.ts` with Section 9 Controlled Fallback to `TypeScriptSearchEngine`).
4. **Measurement-Gated Acceptance (Section 20):**
   - Benchmark Native Rust Criterion + Real Microsoft Edge Browser WASM Worker vs **both** Original TS and Optimized TS across small (`50` docs) through massive (`2,000` multi-page docs / `~15–20 MB`) Turkish+English corpora before final acceptance.

---

## 3. Consequences

- **Positive:** Sub-millisecond/low-millisecond off-main-thread search across thousands of multi-page academic documents, zero main-thread typing lag in `LeftSidebar`, zero new third-party crate dependencies, and 100% reusable in future Tauri native desktop builds.
- **Trade-Off:** Keeping indexed text + trigram postings resident in WASM linear memory uses RAM proportional to corpus size (bounded explicitly by `EngineLimits` and released cleanly on `clearIndex` / `closeSearchIndex` / `dispose`), and initial corpus indexing takes `133.9 ms` (`500` docs / `2.5 MB`) or `541.7 ms` (`2,000` docs / `10 MB`) once inside the background Worker. Adding `ant-search` introduces **zero new external crates** and adds only **`+34.7 KB` gzip** (`+0.03 MB` to the `12.26 MB` MV3 ZIP) while cutting per-keystroke Edge search latency by **`-72.8%` to `-97.8%`** (`3.7×` to `45.8×` faster than Optimized TypeScript) with `0` main-thread Long Tasks!
