import {
  EngineError,
  type EngineId,
  type EngineInfo,
  type EngineOperationOptions,
} from './contracts/pdfContentEngine';
import type {
  ArchiveAuditLimits,
  ArchiveAuditResult,
  ArchiveEngine,
  ArchiveExtractFilter,
  ArchiveExtractResult,
} from './contracts/archiveEngine';
import { TypeScriptArchiveEngine } from './typescript/tsArchiveEngine';
import { WasmArchiveEngine } from './wasm/wasmArchiveEngine';

export interface ArchiveEngineDiagnosticsSnapshot {
  preferredEngine: EngineId;
  lastEngineUsed: EngineId | null;
  lastFallbackReason: string | null;
  fallbackCount: number;
  rustEngineInfo: EngineInfo;
  tsEngineInfo: EngineInfo;
}

/**
 * Central Hybrid Registry & Section 9 Controlled Fallback Coordinator for Candidate #04
 * Binary Archive Security Guard & Bounded Extraction.
 *
 * Security Invariant: NEVER falls back to JSZip on security rejections
 * (`ZIP_BOMB`, `UNSAFE_ARCHIVE_PATH`, `INVALID_ARCHIVE`, `XML_ENTITY_BOMB`, `INPUT_TOO_LARGE`, `CANCELLED`).
 */
class ArchiveEngineRegistry {
  private preferred: EngineId = 'rust-wasm';
  private rustEngine: ArchiveEngine = new WasmArchiveEngine();
  private tsEngine: ArchiveEngine = new TypeScriptArchiveEngine();
  private lastEngineUsed: EngineId | null = null;
  private lastFallbackReason: string | null = null;
  private fallbackCount = 0;

  setPreferredEngine(id: EngineId): void {
    this.preferred = id;
  }

  getPreferredEngine(): EngineId {
    return this.preferred;
  }

  setEnginesForTesting(rustEngine: ArchiveEngine, tsEngine?: ArchiveEngine): void {
    this.rustEngine = rustEngine;
    if (tsEngine) this.tsEngine = tsEngine;
    this.lastEngineUsed = null;
    this.lastFallbackReason = null;
    this.fallbackCount = 0;
  }

  resetDefaultEngines(): void {
    this.preferred = 'rust-wasm';
    this.rustEngine = new WasmArchiveEngine();
    this.tsEngine = new TypeScriptArchiveEngine();
    this.lastEngineUsed = null;
    this.lastFallbackReason = null;
    this.fallbackCount = 0;
  }

  getDiagnostics(): ArchiveEngineDiagnosticsSnapshot {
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

  async auditZip(
    archiveBytes: Uint8Array,
    limits?: ArchiveAuditLimits,
    options?: EngineOperationOptions & { forceEngine?: EngineId },
  ): Promise<ArchiveAuditResult> {
    const target = options?.forceEngine ?? this.preferred;
    if (target === 'typescript') {
      const res = await this.tsEngine.auditZip(archiveBytes, limits, options);
      this.lastEngineUsed = 'typescript';
      this.lastFallbackReason = null;
      return res;
    }

    try {
      const res = await this.rustEngine.auditZip(archiveBytes, limits, options);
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
      const fallbackRes = await this.tsEngine.auditZip(archiveBytes, limits, options);
      return { ...fallbackRes, engineUsed: 'typescript', fallbackReason: reason };
    }
  }

  async auditAndExtract(
    archiveBytes: Uint8Array,
    filter?: ArchiveExtractFilter,
    limits?: ArchiveAuditLimits,
    options?: EngineOperationOptions & { forceEngine?: EngineId },
  ): Promise<ArchiveExtractResult> {
    const target = options?.forceEngine ?? this.preferred;
    if (target === 'typescript') {
      const res = await this.tsEngine.auditAndExtract(archiveBytes, filter, limits, options);
      this.lastEngineUsed = 'typescript';
      this.lastFallbackReason = null;
      return res;
    }

    try {
      const res = await this.rustEngine.auditAndExtract(archiveBytes, filter, limits, options);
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
      const fallbackRes = await this.tsEngine.auditAndExtract(archiveBytes, filter, limits, options);
      return { ...fallbackRes, engineUsed: 'typescript', fallbackReason: reason };
    }
  }

  async dispose(): Promise<void> {
    await Promise.allSettled([this.rustEngine.dispose(), this.tsEngine.dispose()]);
  }
}

export const archiveEngineRegistry = new ArchiveEngineRegistry();
