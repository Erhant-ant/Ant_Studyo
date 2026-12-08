/* tslint:disable */
/* eslint-disable */

/**
 * Binary-safe WASM return envelope for single-pass ZIP audit + bounded extraction.
 */
export class WasmArchiveExtractOutput {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    takeBytes(): Uint8Array;
    readonly metadataJson: string;
}

/**
 * Binary-safe WASM return envelope: keeps rewritten PDF bytes in raw linear memory (`Uint8Array`)
 * while carrying only compact structured diagnostics as JSON (ZERO Base64 / JSON byte encoding!).
 */
export class WasmExciseOutput {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Consumes and returns the rewritten raw bytes directly as a JS `Uint8Array`.
     */
    takeBytes(): Uint8Array;
    readonly metadataJson: string;
}

/**
 * Binary-safe WASM return envelope for PDF container operations (merge, split, reorder, optimize).
 */
export class WasmPdfOpOutput {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    takeBytes(): Uint8Array;
    readonly metadataJson: string;
}

/**
 * Analyzes a raw PDF content stream byte slice directly from WASM linear memory.
 */
export function analyzeStreamBytes(stream_bytes: Uint8Array | number[]): string;

/**
 * Audits a ZIP archive strictly in Rust/WASM (EOCD/CD bounds, path traversal, overlapping
 * ranges, streaming real Deflate zip-bomb verification, CRC-32, and XML `<!ENTITY` guard).
 */
export function auditZipWasm(archive_bytes: Uint8Array | number[], limits_json: string): string;

/**
 * Serializes Tiptap JSON + PageSetupConfig directly into a DEFLATE-compressed UYAP `.udf` archive.
 */
export function buildUdfWasm(doc_json: string, page_setup_json: string): Uint8Array;

/**
 * Clears cached page streams for a specific page on an open document handle (e.g. after save/reload).
 */
export function clearPageStreams(handle: number, page_number: number): void;

/**
 * Clears all documents and trigram postings inside a persistent search index handle.
 */
export function clearSearchIndex(handle: number): void;

/**
 * Explicitly frees an open document handle and releases all cached Rust allocations.
 */
export function closeDocument(handle: number): boolean;

/**
 * Explicitly frees a search index handle and all indexed text/trigram RAM.
 */
export function closeSearchIndex(handle: number): boolean;

/**
 * Allocates a new persistent inverted-trigram search index handle in WASM memory.
 */
export function createSearchIndex(): number;

/**
 * Frees ALL document & search index handles (used during worker reset / disposal).
 */
export function disposeAllDocuments(): void;

export function engineInfoJson(): string;

/**
 * Executes targeted operator excision directly against a cached page stream stored in WASM memory
 * (avoids re-transferring raw page stream bytes across JS <-> WASM on repeated edits!).
 */
export function exciseRegisteredStream(handle: number, page_number: number, stream_index: number, targets_json: string): WasmExciseOutput;

/**
 * Surgically excises targeted text operators from a raw PDF content stream byte slice.
 */
export function exciseStreamBytes(stream_bytes: Uint8Array | number[], targets_json: string): WasmExciseOutput;

/**
 * Extracts the specified 1-based page numbers into a new verified PDF binary.
 */
export function extractPagesWasm(source_bytes: Uint8Array | number[], one_based_pages: Uint32Array | number[]): WasmPdfOpOutput;

/**
 * Single-pass security audit + bounded extraction of matching ZIP entries into raw binary bytes.
 */
export function extractZipEntriesWasm(archive_bytes: Uint8Array | number[], filter_json: string, limits_json: string): WasmArchiveExtractOutput;

/**
 * Single-pass OOXML `.docx` ZIP security audit + structural pre-flight (VBA, SmartArt, Comments, Track Changes, VML).
 */
export function inspectDocxWasm(archive_bytes: Uint8Array | number[], limits_json: string): string;

/**
 * Performs deep structural PDF security & object-graph inspection (decompressing `/ObjStm`
 * streams, decoding `#XX` hex-escaped names, reading Turkish UTF-16BE metadata in a single pass,
 * plus zero-copy raw-byte polyglot scanning).
 */
export function inspectPdfSecurityWasm(source_bytes: Uint8Array | number[]): string;

export function memoryStatsJson(): string;

/**
 * Merges multiple PDF documents packed contiguously in `packed_bytes` with lengths in `byte_lengths`
 * (ZERO Base64 / JSON byte encoding).
 */
export function mergePdfsWasm(packed_bytes: Uint8Array | number[], byte_lengths: Uint32Array | number[], options_json: string): WasmPdfOpOutput;

/**
 * Allocates a new session document handle so page streams can be cached in WASM memory
 * across repeated edits without re-transferring untouched streams.
 */
export function openDocument(): number;

/**
 * Optimizes a PDF binary via SHA-256 resource deduplication, FlateDecode compression,
 * orphan object pruning, and optional PDF 1.5+ Object Streams.
 */
export function optimizePdfWasm(source_bytes: Uint8Array | number[], options_json: string): WasmPdfOpOutput;

/**
 * Single-pass Turkish UYAP `.udf` archive security audit + streaming XML parse + UTF-16 offset render.
 */
export function parseUdfWasm(archive_bytes: Uint8Array | number[], limits_json: string): string;

/**
 * Queries a persistent search index handle with a compact `SearchQueryOptions` JSON string.
 * Zero corpus bytes cross JS <-> WASM during search!
 */
export function querySearchIndex(handle: number, query_json: string): string;

/**
 * Rebuilds a PDF according to an ordered page plan (reorder, delete, duplicate, rotate, blank pages).
 */
export function rebuildPagePlanWasm(source_bytes: Uint8Array | number[], plan_json: string): WasmPdfOpOutput;

/**
 * Registers a raw decompressed page content stream under an open document handle.
 */
export function registerPageStream(handle: number, page_number: number, stream_bytes: Uint8Array | number[]): number;

/**
 * Removes a single document by ID from a persistent search index handle.
 */
export function removeSearchDoc(handle: number, doc_id: string): boolean;

/**
 * Deeply sanitizes identifying metadata, XMP streams, Catalog/Page/Annotation `/AA`,
 * `/OpenAction`, `/JavaScript`, `/Launch`, `/SubmitForm`, `/EmbeddedFiles`, and `/XFA`,
 * pruning newly unreachable objects.
 */
export function sanitizePdfSecurityWasm(source_bytes: Uint8Array | number[]): WasmPdfOpOutput;

/**
 * Incrementally upserts documents (JSON array of `IndexDocInput`) into a search index handle.
 */
export function upsertSearchDocs(handle: number, docs_json: string): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_wasmarchiveextractoutput_free: (a: number, b: number) => void;
    readonly __wbg_wasmexciseoutput_free: (a: number, b: number) => void;
    readonly __wbg_wasmpdfopoutput_free: (a: number, b: number) => void;
    readonly analyzeStreamBytes: (a: number, b: number) => [number, number, number, number];
    readonly auditZipWasm: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly buildUdfWasm: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly clearPageStreams: (a: number, b: number) => [number, number];
    readonly clearSearchIndex: (a: number) => [number, number];
    readonly closeDocument: (a: number) => number;
    readonly closeSearchIndex: (a: number) => number;
    readonly createSearchIndex: () => [number, number, number];
    readonly disposeAllDocuments: () => void;
    readonly engineInfoJson: () => [number, number];
    readonly exciseRegisteredStream: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly exciseStreamBytes: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly extractPagesWasm: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly extractZipEntriesWasm: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number];
    readonly inspectDocxWasm: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly inspectPdfSecurityWasm: (a: number, b: number) => [number, number, number, number];
    readonly memoryStatsJson: () => [number, number];
    readonly mergePdfsWasm: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number];
    readonly openDocument: () => [number, number, number];
    readonly optimizePdfWasm: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly parseUdfWasm: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly querySearchIndex: (a: number, b: number, c: number) => [number, number, number, number];
    readonly rebuildPagePlanWasm: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly registerPageStream: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly removeSearchDoc: (a: number, b: number, c: number) => [number, number, number];
    readonly sanitizePdfSecurityWasm: (a: number, b: number) => [number, number, number];
    readonly upsertSearchDocs: (a: number, b: number, c: number) => [number, number, number, number];
    readonly wasmarchiveextractoutput_metadataJson: (a: number) => [number, number];
    readonly wasmarchiveextractoutput_takeBytes: (a: number) => [number, number];
    readonly wasmexciseoutput_metadataJson: (a: number) => [number, number];
    readonly wasmexciseoutput_takeBytes: (a: number) => [number, number];
    readonly wasmpdfopoutput_metadataJson: (a: number) => [number, number];
    readonly wasmpdfopoutput_takeBytes: (a: number) => [number, number];
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
