import type { JSONContent } from '@tiptap/core';
import type { PageSetupConfig } from '../core/storage/types';
import type { ArchiveAuditLimits } from './contracts/archiveEngine';
import {
  EngineError,
  type EngineId,
  type EngineInfo,
  type EngineOperationOptions,
} from './contracts/pdfContentEngine';
import type {
  DocxInspectResult,
  FormatCodecEngine,
  UdfBuildResult,
  UdfParseResult,
} from './contracts/formatCodecEngine';
import { TypeScriptFormatCodecEngine } from './typescript/tsFormatCodecEngine';
import { WasmFormatCodecEngine } from './wasm/wasmFormatCodecEngine';

export interface FormatCodecDiagnosticsSnapshot {
  preferredEngine: EngineId;
  lastEngineUsed: EngineId | null;
  lastFallbackReason: string | null;
  fallbackCount: number;
  rustEngineInfo: EngineInfo;
  tsEngineInfo: EngineInfo;
}

/**
 * Central Hybrid Registry & Section 9 Controlled Fallback Coordinator for Candidate #06
 * (UYAP `.udf` import/export & OOXML `.docx` structural pre-flight).
 *
 * Security Invariant: NEVER falls back to TS on security or format rejections
 * (`ZIP_BOMB`, `UNSAFE_ARCHIVE_PATH`, `INVALID_ARCHIVE`, `XML_ENTITY_BOMB`, `INPUT_TOO_LARGE`, `CANCELLED`).
 */
class FormatCodecEngineRegistry {
  private preferred: EngineId = 'rust-wasm';
  private rustEngine: FormatCodecEngine = new WasmFormatCodecEngine();
  private tsEngine: FormatCodecEngine = new TypeScriptFormatCodecEngine();
  private lastEngineUsed: EngineId | null = null;
  private lastFallbackReason: string | null = null;
  private fallbackCount = 0;

  setPreferredEngine(id: EngineId): void {
    this.preferred = id;
  }

  getPreferredEngine(): EngineId {
    return this.preferred;
  }

  setEnginesForTesting(rustEngine: FormatCodecEngine, tsEngine?: FormatCodecEngine): void {
    this.rustEngine = rustEngine;
    if (tsEngine) this.tsEngine = tsEngine;
    this.lastEngineUsed = null;
    this.lastFallbackReason = null;
    this.fallbackCount = 0;
  }

  resetDefaultEngines(): void {
    this.preferred = 'rust-wasm';
    this.rustEngine = new WasmFormatCodecEngine();
    this.tsEngine = new TypeScriptFormatCodecEngine();
    this.lastEngineUsed = null;
    this.lastFallbackReason = null;
    this.fallbackCount = 0;
  }

  getDiagnostics(): FormatCodecDiagnosticsSnapshot {
    return {
      preferredEngine: this.preferred,
      lastEngineUsed: this.lastEngineUsed,
      lastFallbackReason: this.lastFallbackReason,
      fallbackCount: this.fallbackCount,
      rustEngineInfo: this.rustEngine.getInfo(),
      tsEngineInfo: this.tsEngine.getInfo(),
    };
  }

  private isSafeToFallback(err: unknown): boolean {
    if (err instanceof EngineError) {
      if (
        err.code === 'CANCELLED' ||
        err.code === 'INPUT_TOO_LARGE' ||
        err.code === 'ZIP_BOMB' ||
        err.code === 'UNSAFE_ARCHIVE_PATH' ||
        err.code === 'INVALID_ARCHIVE' ||
        err.code === 'XML_ENTITY_BOMB'
      ) {
        return false;
      }
      return err.recoverable || err.code === 'INIT_FAILED' || err.code === 'WORKER_CRASHED';
    }
    return false;
  }

  async parseUdf(
    archiveBytes: Uint8Array,
    limits?: ArchiveAuditLimits,
    options?: EngineOperationOptions & { forceEngine?: EngineId },
  ): Promise<UdfParseResult> {
    const target = options?.forceEngine ?? this.preferred;
    if (target === 'typescript') {
      const res = await this.tsEngine.parseUdf(archiveBytes, limits, options);
      this.lastEngineUsed = 'typescript';
      this.lastFallbackReason = null;
      return res;
    }

    try {
      const res = await this.rustEngine.parseUdf(archiveBytes, limits, options);
      this.lastEngineUsed = 'rust-wasm';
      this.lastFallbackReason = null;
      return res;
    } catch (err) {
      if (options?.forceEngine || !this.isSafeToFallback(err)) {
        throw err;
      }
      const reason = err instanceof Error ? err.message : String(err);
      this.fallbackCount++;
      this.lastEngineUsed = 'typescript';
      this.lastFallbackReason = reason;
      const fallbackRes = await this.tsEngine.parseUdf(archiveBytes, limits, options);
      return { ...fallbackRes, engineUsed: 'typescript', fallbackReason: reason };
    }
  }

  async buildUdf(
    docJson: JSONContent,
    pageSetup?: PageSetupConfig,
    options?: EngineOperationOptions & { forceEngine?: EngineId },
  ): Promise<UdfBuildResult> {
    const target = options?.forceEngine ?? this.preferred;
    if (target === 'typescript') {
      const res = await this.tsEngine.buildUdf(docJson, pageSetup, options);
      this.lastEngineUsed = 'typescript';
      this.lastFallbackReason = null;
      return res;
    }

    try {
      const res = await this.rustEngine.buildUdf(docJson, pageSetup, options);
      this.lastEngineUsed = 'rust-wasm';
      this.lastFallbackReason = null;
      return res;
    } catch (err) {
      if (options?.forceEngine || !this.isSafeToFallback(err)) {
        throw err;
      }
      const reason = err instanceof Error ? err.message : String(err);
      this.fallbackCount++;
      this.lastEngineUsed = 'typescript';
      this.lastFallbackReason = reason;
      const fallbackRes = await this.tsEngine.buildUdf(docJson, pageSetup, options);
      return { ...fallbackRes, engineUsed: 'typescript', fallbackReason: reason };
    }
  }

  async inspectDocx(
    archiveBytes: Uint8Array,
    limits?: ArchiveAuditLimits,
    options?: EngineOperationOptions & { forceEngine?: EngineId },
  ): Promise<DocxInspectResult> {
    const target = options?.forceEngine ?? this.preferred;
    if (target === 'typescript') {
      const res = await this.tsEngine.inspectDocx(archiveBytes, limits, options);
      this.lastEngineUsed = 'typescript';
      this.lastFallbackReason = null;
      return res;
    }

    try {
      const res = await this.rustEngine.inspectDocx(archiveBytes, limits, options);
      this.lastEngineUsed = 'rust-wasm';
      this.lastFallbackReason = null;
      return res;
    } catch (err) {
      if (options?.forceEngine || !this.isSafeToFallback(err)) {
        throw err;
      }
      const reason = err instanceof Error ? err.message : String(err);
      this.fallbackCount++;
      this.lastEngineUsed = 'typescript';
      this.lastFallbackReason = reason;
      const fallbackRes = await this.tsEngine.inspectDocx(archiveBytes, limits, options);
      return { ...fallbackRes, engineUsed: 'typescript', fallbackReason: reason };
    }
  }

  async dispose(): Promise<void> {
    await Promise.allSettled([this.rustEngine.dispose(), this.tsEngine.dispose()]);
  }
}

export const formatCodecRegistry = new FormatCodecEngineRegistry();
