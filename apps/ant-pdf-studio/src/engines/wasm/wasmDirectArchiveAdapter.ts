import {
  auditZipWasm,
  engineInfoJson,
  extractZipEntriesWasm,
} from './pkg/ant_wasm';
import { ensureDirectWasmReady } from './wasmDirectAdapter';
import type { ZipAuditSummary } from '../../core/security/zipGuard';
import {
  EngineError,
  type EngineInfo,
  type EngineOperationOptions,
} from '../contracts/pdfContentEngine';
import { parseRustEngineError } from '../contracts/pdfOperationsEngine';
import type {
  ArchiveAuditLimits,
  ArchiveAuditResult,
  ArchiveEngine,
  ArchiveExtractFilter,
  ArchiveExtractResult,
} from '../contracts/archiveEngine';

export interface RawArchiveExtractMeta {
  audit: ZipAuditSummary & { verifiedDecompression: boolean };
  extractedMeta: Array<{ name: string; byteLen: number; compressedBytes: number }>;
}

export function unpackArchiveEntries(
  packed: Uint8Array,
  meta: RawArchiveExtractMeta['extractedMeta'],
): Map<string, Uint8Array> {
  const entries = new Map<string, Uint8Array>();
  let offset = 0;
  for (const item of meta) {
    const end = offset + item.byteLen;
    entries.set(item.name, packed.subarray(offset, end));
    offset = end;
  }
  return entries;
}

/**
 * In-process direct Rust/WASM Archive Security Guard & Extractor (Node/Vitest + direct-vs-worker benchmark).
 */
export class DirectWasmArchiveEngine implements ArchiveEngine {
  readonly id = 'rust-wasm' as const;
  private cachedInfo: EngineInfo = {
    id: 'rust-wasm',
    name: 'ant-archive-rust-wasm',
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
      throw new EngineError('INIT_FAILED', 'rust-wasm', `Failed to initialize Rust archive WASM: ${String(err)}`, {
        recoverable: true,
        cause: err,
      });
    }
  }

  getInfo(): EngineInfo {
    return this.cachedInfo;
  }

  async auditZip(
    archiveBytes: Uint8Array,
    limits?: ArchiveAuditLimits,
    options?: EngineOperationOptions,
  ): Promise<ArchiveAuditResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'rust-wasm', 'Archive audit cancelled.');
    }
    await this.initialize();
    const t0 = performance.now();
    try {
      const auditJson = auditZipWasm(archiveBytes, JSON.stringify(limits ?? {}));
      const audit = JSON.parse(auditJson) as ZipAuditSummary & { verifiedDecompression: boolean };
      return {
        audit,
        engineUsed: 'rust-wasm',
        durationMs: Number((performance.now() - t0).toFixed(3)),
        transferOverheadMs: 0,
      };
    } catch (err) {
      throw parseRustEngineError(err, 'rust-wasm');
    }
  }

  async auditAndExtract(
    archiveBytes: Uint8Array,
    filter?: ArchiveExtractFilter,
    limits?: ArchiveAuditLimits,
    options?: EngineOperationOptions,
  ): Promise<ArchiveExtractResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'rust-wasm', 'Archive extract cancelled.');
    }
    await this.initialize();
    const t0 = performance.now();
    try {
      const wasmOut = extractZipEntriesWasm(
        archiveBytes,
        JSON.stringify(filter ?? {}),
        JSON.stringify(limits ?? {}),
      );
      let packed: Uint8Array;
      let meta: RawArchiveExtractMeta;
      try {
        meta = JSON.parse(wasmOut.metadataJson) as RawArchiveExtractMeta;
        packed = wasmOut.takeBytes();
      } finally {
        wasmOut.free();
      }
      return {
        audit: meta.audit,
        entries: unpackArchiveEntries(packed, meta.extractedMeta),
        engineUsed: 'rust-wasm',
        durationMs: Number((performance.now() - t0).toFixed(3)),
        transferOverheadMs: 0,
      };
    } catch (err) {
      throw parseRustEngineError(err, 'rust-wasm');
    }
  }

  async dispose(): Promise<void> {
    // Shared direct WASM instance stays resident for the lifetime of the test process.
  }
}
