# Candidate #03 Evaluation — Full-Text & Turkish Search Indexing

> **Date:** 2026-12-08  
> **Scope:** Master Migration Plan Section 15 — Candidate #03 (`src/core/text/turkishLocale.ts`, `src/core/search/localFolderIndexer.ts`, `src/ui/sidebar/LeftSidebar.tsx`)  
> **Prerequisite Gates:** Candidate #01 (`ant-pdf-content`) and Candidate #02 (`ant-pdf-operations`) PASSED all 10 local verification gates & Section 20 3-layer benchmarks.

---

## 1. Current TypeScript Implementation Audit

| Component | File | Callers | Current Behavior | Identified Bottlenecks |
|---|---|---|---|---|
| `findTextMatches` | `src/core/text/turkishLocale.ts:42` | `pdfViewerEngine.ts:318`, `localFolderIndexer.ts:162,181`, `tests/text-and-locale.test.ts` | NFC + `toLocaleLowerCase('tr-TR')` pre-filter, followed by per-character `Array.from` + `foldCase(ch, true)` loop for every matching page | Re-normalizes and re-folds full page text on every call; on matching pages runs `N` separate `toLocaleLowerCase('tr-TR')` ICU calls per character (thousands per page) |
| `searchIndexedDocuments` | `src/core/search/localFolderIndexer.ts:133` | `LeftSidebar.tsx:587`, `tests/ocr-and-research-suite.test.ts`, `tests/pdf-edit-and-udf.test.ts`, `tests/phase8-fuzz-and-packaging.test.ts` | Linear scan over every page of every indexed document on every invocation | Zero inverted index; **called synchronously inside `LeftSidebar.tsx` JSX render** on every keystroke and unrelated sidebar re-render. On realistic academic corpora (`500–2,000` multi-page PDFs = `5–25 MB` of text), linear re-folding blocks the main thread for `50–400+ ms` per keystroke |
| `compareTurkishStrings` | `src/core/text/turkishLocale.ts:18` | `citationEngine.ts:3`, `tests/text-and-locale.test.ts` | `Intl.Collator('tr-TR', { sensitivity: 'base', numeric: true })` | Already backed by native browser ICU in C++ — **keep in TypeScript** |
| `indexSingleLocalFile` | `src/core/search/localFolderIndexer.ts:34` | `StudioApp.tsx:101` | Orchestrates PDF.js / DOCX / UYAP / ODT / EPUB / XLSX / PPTX text extraction | Format orchestration stays in TS; feeds extracted docs into persistent Rust index |

---

## 2. Architecture Strategy (Zero New External Crates!)

### Why a Naive Stateless WASM Call Would Fail Section 20
Passing a 10–25 MB corpus across JS ↔ Worker ↔ WASM on every search keystroke would spend `10–25 ms` on UTF-8 encoding/copying alone. Instead, we design a **Session-Resident Persistent Inverted Trigram Index** (`SearchIndexHandle`) living inside the existing `rust.worker.ts` WASM linear memory:

1. **Zero New Third-Party Dependencies:** Both `unicode-normalization = "0.1"` (`MIT/Apache-2.0`) and `memchr = "2.7"` (`Unlicense/MIT`) are **already locked in `rust/Cargo.lock`** via `lopdf` and `ant-pdf-content`! Adding `ant-search` adds `0` new external crates and minimal WASM footprint (`~20–40 KB`).
2. **Single Superset Trigram Pre-Filter + Exact Turkish Verification:**
   - Every indexed document page is stored once (NFC-normalized raw text + Turkish-folded UTF-8 + canonical superset trigram posting list where `'ı'` and `'i'` map to `'i'` **only** in trigram lookup keys).
   - One compact posting index serves **all 4 search modes** (`turkishAware=true`, `turkishAware=false`, `caseSensitive=true`, `caseSensitive=false`) with **100% recall (zero false negatives)** and **100% precision (zero false positives)** via exact verification (`memchr::memmem` + exact Unicode `\p{L}\p{N}_` whole-word check + exact char-offset snippet extraction).
   - Query-time IPC transfers only the tiny query JSON (~120 bytes) and returns only the matched document IDs + snippets!
3. **Incremental Document Upsert / Remove / Clear:**
   - Supports `upsertDocuments`, `removeDocument`, `clearIndex`, and `searchIndex` so indexing a new local folder file updates only that document without rebuilding or re-transferring the corpus.
4. **TypeScript Fast-Path Optimization (Fair Baseline Comparison):**
   - We ALSO optimize `turkishLocale.ts` (`findTextMatches`) with a 1:1 length fast-path eliminating the per-character `foldCase(ch)` loop when `folded.length === normalized.length` (true for 99.99% of Turkish/Latin NFC text) — ensuring our 3-layer benchmarks compare Rust/WASM against **Optimized TypeScript**, not an unoptimized strawman!
5. **Non-Blocking UI Integration (`LeftSidebar.tsx`):**
   - Moves local folder search out of the synchronous JSX render body into an async generation-guarded `useEffect` calling `searchEngineRegistry` (Rust/WASM persistent index inside `rust.worker.ts` with controlled TS fallback) — eliminating main-thread typing lag with zero UI/feature changes.
