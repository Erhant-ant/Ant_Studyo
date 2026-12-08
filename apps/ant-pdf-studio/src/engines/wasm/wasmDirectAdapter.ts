import initWasm, {
  analyzeStreamBytes,
  clearPageStreams,
  closeDocument,
  disposeAllDocuments,
  engineInfoJson,
  exciseRegisteredStream,
  exciseStreamBytes,
  initSync,
  memoryStatsJson,
  openDocument,
  registerPageStream,
  type InitOutput,
} from './pkg/ant_wasm';
import wasmUrl from './pkg/ant_wasm_bg.wasm?url';
import {
  EngineError,
  type ContentExciseResult,
  type ContentExciseTarget,
  type EngineInfo,
  type EngineMemoryStats,
  type EngineOperationOptions,
  type PdfContentEngine,
  type StreamAnalysisResult,
  type TargetExciseOutcomeInfo,
  type XObjectInvocationInfo,
} from '../contracts/pdfContentEngine';

let directExports: InitOutput | null = null;
let directInitPromise: Promise<InitOutput> | null = null;
let directInitDurationMs = 0;

export async function ensureDirectWasmReady(): Promise<InitOutput> {
  if (directExports) return directExports;
  if (!directInitPromise) {
    const t0 = performance.now();
    directInitPromise = (async () => {
      // Node / Vitest path: read compiled local .wasm binary directly via node:fs/promises
      if (
        typeof process !== 'undefined' &&
        Boolean(process.versions?.node) &&
        !wasmUrl.startsWith('http') &&
        !wasmUrl.startsWith('chrome-extension:')
      ) {
        const fsSpec = 'node:' + 'fs/promises';
        const pathSpec = 'node:' + 'path';
        const { readFile } = (await import(/* @vite-ignore */ fsSpec)) as typeof import('node:fs/promises');
        const { resolve } = (await import(/* @vite-ignore */ pathSpec)) as typeof import('node:path');
        const diskPath = resolve(process.cwd(), 'src/engines/wasm/pkg/ant_wasm_bg.wasm');
        const buf = await readFile(diskPath);
        const out = initSync({ module: buf });
        directExports = out;
        directInitDurationMs = Number((performance.now() - t0).toFixed(2));
        return out;
      }

      const out = await initWasm({ module_or_path: wasmUrl });
      directExports = out;
      directInitDurationMs = Number((performance.now() - t0).toFixed(2));
      return out;
    })();
  }
  return directInitPromise;
}

interface RawExciseMeta {
  totalExcised: number;
  partialTjSplits: number;
  targetOutcomes: TargetExciseOutcomeInfo[];
  xobjectInvocations: XObjectInvocationInfo[];
  rewrittenByteLen: number;
}

/**
 * In-process direct Rust/WASM engine adapter (used in Node/Vitest where Web Workers are absent,
 * and available for direct-vs-worker transfer overhead benchmarks).
 */
export class DirectWasmPdfContentEngine implements PdfContentEngine {
  readonly id = 'rust-wasm' as const;
  private cachedInfo: EngineInfo = {
    id: 'rust-wasm',
    name: 'ant-pdf-content-rust-wasm',
    version: '0.1.0',
    capabilities: [],
    initialized: false,
    initDurationMs: 0,
    usesWorker: false,
  };

  async initialize(): Promise<EngineInfo> {
    try {
      await ensureDirectWasmReady();
      const raw = JSON.parse(engineInfoJson()) as {
        engine: string;
        version: string;
        capabilities: string[];
      };
      this.cachedInfo = {
        id: 'rust-wasm',
        name: raw.engine,
        version: raw.version,
        capabilities: raw.capabilities,
        initialized: true,
        initDurationMs: directInitDurationMs,
        usesWorker: false,
      };
      return this.cachedInfo;
    } catch (err) {
      throw new EngineError('INIT_FAILED', 'rust-wasm', `Failed to initialize Rust/WASM module: ${String(err)}`, {
        recoverable: true,
        cause: err,
      });
    }
  }

  getInfo(): EngineInfo {
    return this.cachedInfo;
  }

  async getMemoryStats(): Promise<EngineMemoryStats> {
    await this.initialize();
    const parsed = JSON.parse(memoryStatsJson()) as {
      openHandles: number;
      storedStreamBytes: number;
      totalOperations: number;
    };
    return {
      engineId: 'rust-wasm',
      openHandles: parsed.openHandles,
      storedStreamBytes: parsed.storedStreamBytes,
      totalOperations: parsed.totalOperations,
      wasmLinearMemoryBytes: directExports?.memory?.buffer?.byteLength ?? 0,
    };
  }

  async openDocument(): Promise<number> {
    await this.initialize();
    return openDocument();
  }

  async registerPageStream(
    handle: number,
    pageNumber: number,
    streamBytes: Uint8Array,
    options?: EngineOperationOptions,
  ): Promise<number> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'rust-wasm', 'Operation cancelled.');
    }
    await this.initialize();
    return registerPageStream(handle, pageNumber, streamBytes);
  }

  async clearPageStreams(handle: number, pageNumber: number): Promise<void> {
    await this.initialize();
    clearPageStreams(handle, pageNumber);
  }

  async closeDocument(handle: number): Promise<boolean> {
    await this.initialize();
    return closeDocument(handle);
  }

  async analyzeStream(
    streamBytes: Uint8Array,
    options?: EngineOperationOptions,
  ): Promise<StreamAnalysisResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'rust-wasm', 'Operation cancelled.');
    }
    await this.initialize();
    const t0 = performance.now();
    try {
      const parsed = JSON.parse(analyzeStreamBytes(streamBytes)) as Omit<
        StreamAnalysisResult,
        'engineUsed' | 'durationMs'
      >;
      return {
        ...parsed,
        engineUsed: 'rust-wasm',
        durationMs: Number((performance.now() - t0).toFixed(3)),
      };
    } catch (err) {
      throw new EngineError('EXECUTION_FAILED', 'rust-wasm', String(err), { cause: err });
    }
  }

  async exciseStream(
    streamBytes: Uint8Array,
    targets: ContentExciseTarget[],
    options?: EngineOperationOptions,
  ): Promise<ContentExciseResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'rust-wasm', 'Operation cancelled.');
    }
    await this.initialize();
    const t0 = performance.now();
    try {
      const wasmOut = exciseStreamBytes(streamBytes, JSON.stringify(targets));
      let rewrittenBytes: Uint8Array;
      let meta: RawExciseMeta;
      try {
        meta = JSON.parse(wasmOut.metadataJson) as RawExciseMeta;
        rewrittenBytes = wasmOut.takeBytes();
      } finally {
        wasmOut.free();
      }
      return {
        engineUsed: 'rust-wasm',
        durationMs: Number((performance.now() - t0).toFixed(3)),
        transferOverheadMs: 0,
        rewrittenBytes,
        totalExcised: meta.totalExcised,
        partialTjSplits: meta.partialTjSplits,
        targetOutcomes: meta.targetOutcomes,
        xobjectInvocations: meta.xobjectInvocations,
      };
    } catch (err) {
      throw new EngineError('EXECUTION_FAILED', 'rust-wasm', String(err), { cause: err });
    }
  }

  async exciseRegisteredStream(
    handle: number,
    pageNumber: number,
    streamIndex: number,
    targets: ContentExciseTarget[],
    options?: EngineOperationOptions,
  ): Promise<ContentExciseResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'rust-wasm', 'Operation cancelled.');
    }
    await this.initialize();
    const t0 = performance.now();
    try {
      const wasmOut = exciseRegisteredStream(handle, pageNumber, streamIndex, JSON.stringify(targets));
      let rewrittenBytes: Uint8Array;
      let meta: RawExciseMeta;
      try {
        meta = JSON.parse(wasmOut.metadataJson) as RawExciseMeta;
        rewrittenBytes = wasmOut.takeBytes();
      } finally {
        wasmOut.free();
      }
      return {
        engineUsed: 'rust-wasm',
        durationMs: Number((performance.now() - t0).toFixed(3)),
        transferOverheadMs: 0,
        rewrittenBytes,
        totalExcised: meta.totalExcised,
        partialTjSplits: meta.partialTjSplits,
        targetOutcomes: meta.targetOutcomes,
        xobjectInvocations: meta.xobjectInvocations,
      };
    } catch (err) {
      throw new EngineError('EXECUTION_FAILED', 'rust-wasm', String(err), { cause: err });
    }
  }

  async dispose(): Promise<void> {
    if (directExports) {
      disposeAllDocuments();
    }
  }
}
