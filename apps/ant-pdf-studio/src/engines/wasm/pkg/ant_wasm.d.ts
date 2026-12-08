/* tslint:disable */
/* eslint-disable */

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
 * Analyzes a raw PDF content stream byte slice directly from WASM linear memory.
 */
export function analyzeStreamBytes(stream_bytes: Uint8Array | number[]): string;

/**
 * Clears cached page streams for a specific page on an open document handle (e.g. after save/reload).
 */
export function clearPageStreams(handle: number, page_number: number): void;

/**
 * Explicitly frees an open document handle and releases all cached Rust allocations.
 */
export function closeDocument(handle: number): boolean;

/**
 * Frees ALL document handles (used during worker reset / disposal).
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

export function memoryStatsJson(): string;

/**
 * Allocates a new session document handle so page streams can be cached in WASM memory
 * across repeated edits without re-transferring untouched streams.
 */
export function openDocument(): number;

/**
 * Registers a raw decompressed page content stream under an open document handle.
 */
export function registerPageStream(handle: number, page_number: number, stream_bytes: Uint8Array | number[]): number;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_wasmexciseoutput_free: (a: number, b: number) => void;
    readonly analyzeStreamBytes: (a: number, b: number) => [number, number, number, number];
    readonly clearPageStreams: (a: number, b: number) => [number, number];
    readonly closeDocument: (a: number) => number;
    readonly disposeAllDocuments: () => void;
    readonly engineInfoJson: () => [number, number];
    readonly exciseRegisteredStream: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly exciseStreamBytes: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly memoryStatsJson: () => [number, number];
    readonly openDocument: () => [number, number, number];
    readonly registerPageStream: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly wasmexciseoutput_metadataJson: (a: number) => [number, number];
    readonly wasmexciseoutput_takeBytes: (a: number) => [number, number];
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
