import {
  engineInfoJson,
  extractPagesWasm,
  inspectPdfSecurityWasm,
  mergePdfsWasm,
  optimizePdfWasm,
  rebuildPagePlanWasm,
  sanitizePdfSecurityWasm,
} from './pkg/ant_wasm';
import { ensureDirectWasmReady } from './wasmDirectAdapter';
import type { PagePlanItem, PdfSecurityAuditReport } from '../../core/pdf/pdfTools';
import {
  EngineError,
  type EngineInfo,
  type EngineOperationOptions,
} from '../contracts/pdfContentEngine';
import {
  parseRustEngineError,
  type PdfMergeOptions,
  type PdfOperationResult,
  type PdfOperationsEngine,
  type PdfOptimizeOptions,
  type PdfSecurityInspectionResult,
} from '../contracts/pdfOperationsEngine';

interface RawPdfOpMeta {
  pageCount: number;
  originalBytes: number;
  outputBytes: number;
  deduplicatedObjects: number;
  compressedStreams: number;
  removedOrphans: number;
}

export function packPdfSources(sources: Uint8Array[]): {
  packed: Uint8Array;
  lengths: Uint32Array;
} {
  const totalBytes = sources.reduce((sum, s) => sum + s.byteLength, 0);
  const packed = new Uint8Array(totalBytes);
  const lengths = new Uint32Array(sources.length);
  let offset = 0;
  for (let i = 0; i < sources.length; i++) {
    const src = sources[i]!;
    packed.set(src, offset);
    lengths[i] = src.byteLength;
    offset += src.byteLength;
  }
  return { packed, lengths };
}

/**
 * In-process direct Rust/WASM PDF Operations Engine (used in Node/Vitest where Web Workers
 * are absent, and available for direct-vs-worker transfer overhead measurements).
 */
export class DirectWasmPdfOperationsEngine implements PdfOperationsEngine {
  readonly id = 'rust-wasm' as const;
  private cachedInfo: EngineInfo = {
    id: 'rust-wasm',
    name: 'ant-pdf-operations-rust-wasm',
    version: '0.1.0',
    capabilities: [],
    initialized: false,
    initDurationMs: 0,
    usesWorker: false,
  };

  async initialize(): Promise<EngineInfo> {
    try {
      const t0 = performance.now();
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
        initDurationMs: Number((performance.now() - t0).toFixed(2)),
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

  async mergePdfs(
    sources: Uint8Array[],
    options?: PdfMergeOptions & EngineOperationOptions,
  ): Promise<PdfOperationResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'rust-wasm', 'Operation cancelled.');
    }
    await this.initialize();
    const t0 = performance.now();
    try {
      const { packed, lengths } = packPdfSources(sources);
      const wasmOut = mergePdfsWasm(
        packed,
        lengths,
        JSON.stringify({
          deduplicateResources: options?.deduplicateResources ?? true,
          compressStreams: options?.compressStreams ?? false,
          useObjectStreams: options?.useObjectStreams ?? false,
        }),
      );
      let bytes: Uint8Array;
      let meta: RawPdfOpMeta;
      try {
        meta = JSON.parse(wasmOut.metadataJson) as RawPdfOpMeta;
        bytes = wasmOut.takeBytes();
      } finally {
        wasmOut.free();
      }
      return {
        bytes,
        engineUsed: 'rust-wasm',
        durationMs: Number((performance.now() - t0).toFixed(3)),
        transferOverheadMs: 0,
        ...meta,
      };
    } catch (err) {
      throw parseRustEngineError(err, 'rust-wasm');
    }
  }

  async extractPages(
    sourceBytes: Uint8Array,
    oneBasedPages: number[],
    options?: EngineOperationOptions,
  ): Promise<PdfOperationResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'rust-wasm', 'Operation cancelled.');
    }
    await this.initialize();
    const t0 = performance.now();
    try {
      const sanitizedPages = oneBasedPages.filter((p) => Number.isInteger(p) && p > 0);
      const wasmOut = extractPagesWasm(sourceBytes, new Uint32Array(sanitizedPages));
      let bytes: Uint8Array;
      let meta: RawPdfOpMeta;
      try {
        meta = JSON.parse(wasmOut.metadataJson) as RawPdfOpMeta;
        bytes = wasmOut.takeBytes();
      } finally {
        wasmOut.free();
      }
      return {
        bytes,
        engineUsed: 'rust-wasm',
        durationMs: Number((performance.now() - t0).toFixed(3)),
        transferOverheadMs: 0,
        ...meta,
      };
    } catch (err) {
      throw parseRustEngineError(err, 'rust-wasm');
    }
  }

  async rebuildPagePlan(
    sourceBytes: Uint8Array,
    plan: PagePlanItem[],
    options?: EngineOperationOptions,
  ): Promise<PdfOperationResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'rust-wasm', 'Operation cancelled.');
    }
    await this.initialize();
    const t0 = performance.now();
    try {
      const wasmOut = rebuildPagePlanWasm(sourceBytes, JSON.stringify(plan));
      let bytes: Uint8Array;
      let meta: RawPdfOpMeta;
      try {
        meta = JSON.parse(wasmOut.metadataJson) as RawPdfOpMeta;
        bytes = wasmOut.takeBytes();
      } finally {
        wasmOut.free();
      }
      return {
        bytes,
        engineUsed: 'rust-wasm',
        durationMs: Number((performance.now() - t0).toFixed(3)),
        transferOverheadMs: 0,
        ...meta,
      };
    } catch (err) {
      throw parseRustEngineError(err, 'rust-wasm');
    }
  }

  async optimizePdf(
    sourceBytes: Uint8Array,
    options?: PdfOptimizeOptions & EngineOperationOptions,
  ): Promise<PdfOperationResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'rust-wasm', 'Operation cancelled.');
    }
    await this.initialize();
    const t0 = performance.now();
    try {
      const wasmOut = optimizePdfWasm(
        sourceBytes,
        JSON.stringify({
          deduplicateResources: options?.deduplicateResources ?? true,
          compressStreams: options?.compressStreams ?? true,
          useObjectStreams: options?.useObjectStreams ?? true,
        }),
      );
      let bytes: Uint8Array;
      let meta: RawPdfOpMeta;
      try {
        meta = JSON.parse(wasmOut.metadataJson) as RawPdfOpMeta;
        bytes = wasmOut.takeBytes();
      } finally {
        wasmOut.free();
      }
      return {
        bytes,
        engineUsed: 'rust-wasm',
        durationMs: Number((performance.now() - t0).toFixed(3)),
        transferOverheadMs: 0,
        ...meta,
      };
    } catch (err) {
      throw parseRustEngineError(err, 'rust-wasm');
    }
  }

  async inspectSecurity(
    sourceBytes: Uint8Array,
    options?: EngineOperationOptions,
  ): Promise<PdfSecurityInspectionResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'rust-wasm', 'Operation cancelled.');
    }
    await this.initialize();
    const t0 = performance.now();
    try {
      const report = JSON.parse(inspectPdfSecurityWasm(sourceBytes)) as PdfSecurityAuditReport;
      return {
        report,
        engineUsed: 'rust-wasm',
        durationMs: Number((performance.now() - t0).toFixed(3)),
        transferOverheadMs: 0,
      };
    } catch (err) {
      throw parseRustEngineError(err, 'rust-wasm');
    }
  }

  async sanitizeSecurity(
    sourceBytes: Uint8Array,
    options?: EngineOperationOptions,
  ): Promise<PdfOperationResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'rust-wasm', 'Operation cancelled.');
    }
    await this.initialize();
    const t0 = performance.now();
    try {
      const wasmOut = sanitizePdfSecurityWasm(sourceBytes);
      let bytes: Uint8Array;
      let meta: RawPdfOpMeta;
      try {
        meta = JSON.parse(wasmOut.metadataJson) as RawPdfOpMeta;
        bytes = wasmOut.takeBytes();
      } finally {
        wasmOut.free();
      }
      return {
        bytes,
        engineUsed: 'rust-wasm',
        durationMs: Number((performance.now() - t0).toFixed(3)),
        transferOverheadMs: 0,
        ...meta,
      };
    } catch (err) {
      throw parseRustEngineError(err, 'rust-wasm');
    }
  }

  async dispose(): Promise<void> {
    // Shared direct WASM instance stays resident for the lifetime of the test process.
  }
}
