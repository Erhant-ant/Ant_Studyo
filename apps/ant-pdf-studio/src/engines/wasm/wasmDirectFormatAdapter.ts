import type { JSONContent } from '@tiptap/core';
import { DEFAULT_PAGE_SETUP, type PageSetupConfig } from '../../core/storage/types';
import type { ArchiveAuditLimits } from '../contracts/archiveEngine';
import {
  EngineError,
  type EngineInfo,
  type EngineOperationOptions,
} from '../contracts/pdfContentEngine';
import { parseRustEngineError } from '../contracts/pdfOperationsEngine';
import type {
  DocxInspectReport,
  DocxInspectResult,
  FormatCodecEngine,
  ParsedUdfPayload,
  UdfBuildResult,
  UdfParseResult,
} from '../contracts/formatCodecEngine';
import { buildUdfWasm, inspectDocxWasm, parseUdfWasm } from './pkg/ant_wasm';
import { DirectWasmPdfContentEngine } from './wasmDirectAdapter';

/**
 * Direct in-thread Rust/WASM adapter for Candidate #06 (`ant-formats`).
 * Used automatically in Node/Vitest (where Web Workers are absent) and for direct WASM benchmarks.
 */
export class DirectWasmFormatCodecEngine implements FormatCodecEngine {
  readonly id = 'rust-wasm' as const;
  private coreAdapter = new DirectWasmPdfContentEngine();
  private info: EngineInfo = {
    id: 'rust-wasm',
    name: 'ant-formats-rust-wasm-direct',
    version: '0.1.0',
    capabilities: [],
    initialized: false,
    initDurationMs: 0,
    usesWorker: false,
  };

  async initialize(): Promise<EngineInfo> {
    if (this.info.initialized) return this.info;
    const base = await this.coreAdapter.initialize();
    this.info = { ...base, name: 'ant-formats-rust-wasm-direct', usesWorker: false };
    return this.info;
  }

  getInfo(): EngineInfo {
    return this.info;
  }

  async parseUdf(
    archiveBytes: Uint8Array,
    limits?: ArchiveAuditLimits,
    options?: EngineOperationOptions,
  ): Promise<UdfParseResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'rust-wasm', 'Operation cancelled.');
    }
    await this.initialize();
    const t0 = performance.now();
    try {
      const json = parseUdfWasm(archiveBytes, JSON.stringify(limits ?? {}));
      const document = JSON.parse(json) as ParsedUdfPayload;
      return {
        document,
        engineUsed: 'rust-wasm',
        durationMs: Number((performance.now() - t0).toFixed(3)),
        transferOverheadMs: 0,
      };
    } catch (err) {
      throw parseRustEngineError(err, 'rust-wasm');
    }
  }

  async buildUdf(
    docJson: JSONContent,
    pageSetup: PageSetupConfig = DEFAULT_PAGE_SETUP,
    options?: EngineOperationOptions,
  ): Promise<UdfBuildResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'rust-wasm', 'Operation cancelled.');
    }
    await this.initialize();
    const t0 = performance.now();
    try {
      const bytes = buildUdfWasm(JSON.stringify(docJson), JSON.stringify(pageSetup));
      return {
        bytes,
        engineUsed: 'rust-wasm',
        durationMs: Number((performance.now() - t0).toFixed(3)),
        transferOverheadMs: 0,
      };
    } catch (err) {
      throw parseRustEngineError(err, 'rust-wasm');
    }
  }

  async inspectDocx(
    archiveBytes: Uint8Array,
    limits?: ArchiveAuditLimits,
    options?: EngineOperationOptions,
  ): Promise<DocxInspectResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'rust-wasm', 'Operation cancelled.');
    }
    await this.initialize();
    const t0 = performance.now();
    try {
      const json = inspectDocxWasm(archiveBytes, JSON.stringify(limits ?? {}));
      const report = JSON.parse(json) as DocxInspectReport;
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

  async dispose(): Promise<void> {
    await this.coreAdapter.dispose();
  }
}
