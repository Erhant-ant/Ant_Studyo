import type { PagePlanItem } from '../core/pdf/pdfTools';
import {
  EngineError,
  type EngineId,
  type EngineInfo,
  type EngineOperationOptions,
} from './contracts/pdfContentEngine';
import type {
  PdfMergeOptions,
  PdfOperationResult,
  PdfOperationsEngine,
  PdfOptimizeOptions,
  PdfSecurityInspectionResult,
} from './contracts/pdfOperationsEngine';
import { TypeScriptPdfOperationsEngine } from './typescript/tsPdfOperationsEngine';
import { WasmPdfOperationsEngine } from './wasm/wasmPdfOperationsEngine';

export interface PdfOperationsDiagnosticsSnapshot {
  preferredEngine: EngineId;
  lastEngineUsed: EngineId | null;
  lastFallbackReason: string | null;
  fallbackCount: number;
  rustEngineInfo: EngineInfo;
  tsEngineInfo: EngineInfo;
}

/**
 * Central Hybrid Registry & Controlled Fallback Coordinator for Candidate #02 PDF Binary Operations.
 *
 * Enforces Section 9 Controlled Fallback Rules:
 * 1. Always records and exposes `engineUsed` and `fallbackReason`.
 * 2. NEVER falls back on security/domain rejections (`ENCRYPTED_PDF`, `INPUT_TOO_LARGE`,
 *    `INVALID_PAGE_SELECTION`, `CANCELLED`).
 * 3. Only invokes controlled fallback to TypeScript (`pdf-lib`) on recoverable WASM init
 *    or Worker transport failures BEFORE any output is produced — never double-applying mutations.
 * 4. Preserves source `Uint8Array` buffers untouched (non-destructive).
 */
class PdfOperationsRegistry {
  private preferred: EngineId = 'rust-wasm';
  private rustEngine: PdfOperationsEngine = new WasmPdfOperationsEngine();
  private tsEngine: PdfOperationsEngine = new TypeScriptPdfOperationsEngine();
  private lastEngineUsed: EngineId | null = null;
  private lastFallbackReason: string | null = null;
  private fallbackCount = 0;

  setPreferredEngine(id: EngineId): void {
    this.preferred = id;
  }

  getPreferredEngine(): EngineId {
    return this.preferred;
  }

  setEnginesForTesting(rustEngine: PdfOperationsEngine, tsEngine?: PdfOperationsEngine): void {
    this.rustEngine = rustEngine;
    if (tsEngine) this.tsEngine = tsEngine;
    this.lastEngineUsed = null;
    this.lastFallbackReason = null;
    this.fallbackCount = 0;
  }

  resetDefaultEngines(): void {
    this.preferred = 'rust-wasm';
    this.rustEngine = new WasmPdfOperationsEngine();
    this.tsEngine = new TypeScriptPdfOperationsEngine();
    this.lastEngineUsed = null;
    this.lastFallbackReason = null;
    this.fallbackCount = 0;
  }

  getDiagnostics(): PdfOperationsDiagnosticsSnapshot {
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
        err.code === 'ENCRYPTED_PDF' ||
        err.code === 'INVALID_PAGE_SELECTION' ||
        err.code === 'INVALID_PDF'
      ) {
        return false;
      }
      return err.recoverable || err.code === 'INIT_FAILED' || err.code === 'WORKER_CRASHED';
    }
    return false;
  }

  private async runWithControlledFallback(
    forceEngine: EngineId | undefined,
    runRust: () => Promise<PdfOperationResult>,
    runTs: () => Promise<PdfOperationResult>,
  ): Promise<PdfOperationResult> {
    const targetId = forceEngine ?? this.preferred;
    if (targetId === 'typescript') {
      const res = await runTs();
      this.lastEngineUsed = 'typescript';
      this.lastFallbackReason = null;
      return res;
    }

    try {
      const res = await runRust();
      this.lastEngineUsed = 'rust-wasm';
      this.lastFallbackReason = null;
      return res;
    } catch (err) {
      if (forceEngine || !this.isSafeToFallback(err)) {
        throw err;
      }
      const reason = err instanceof Error ? err.message : String(err);
      this.fallbackCount++;
      this.lastEngineUsed = 'typescript';
      this.lastFallbackReason = reason;
      const fallbackRes = await runTs();
      return { ...fallbackRes, engineUsed: 'typescript', fallbackReason: reason };
    }
  }

  async mergePdfs(
    sources: Uint8Array[],
    options?: PdfMergeOptions & EngineOperationOptions & { forceEngine?: EngineId },
  ): Promise<PdfOperationResult> {
    return this.runWithControlledFallback(
      options?.forceEngine,
      () => this.rustEngine.mergePdfs(sources, options),
      () => this.tsEngine.mergePdfs(sources, options),
    );
  }

  async extractPages(
    sourceBytes: Uint8Array,
    oneBasedPages: number[],
    options?: EngineOperationOptions & { forceEngine?: EngineId },
  ): Promise<PdfOperationResult> {
    return this.runWithControlledFallback(
      options?.forceEngine,
      () => this.rustEngine.extractPages(sourceBytes, oneBasedPages, options),
      () => this.tsEngine.extractPages(sourceBytes, oneBasedPages, options),
    );
  }

  async rebuildPagePlan(
    sourceBytes: Uint8Array,
    plan: PagePlanItem[],
    options?: EngineOperationOptions & { forceEngine?: EngineId },
  ): Promise<PdfOperationResult> {
    return this.runWithControlledFallback(
      options?.forceEngine,
      () => this.rustEngine.rebuildPagePlan(sourceBytes, plan, options),
      () => this.tsEngine.rebuildPagePlan(sourceBytes, plan, options),
    );
  }

  async optimizePdf(
    sourceBytes: Uint8Array,
    options?: PdfOptimizeOptions & EngineOperationOptions & { forceEngine?: EngineId },
  ): Promise<PdfOperationResult> {
    return this.runWithControlledFallback(
      options?.forceEngine,
      () => this.rustEngine.optimizePdf(sourceBytes, options),
      () => this.tsEngine.optimizePdf(sourceBytes, options),
    );
  }

  async inspectSecurity(
    sourceBytes: Uint8Array,
    options?: EngineOperationOptions & { forceEngine?: EngineId },
  ): Promise<PdfSecurityInspectionResult> {
    const targetId = options?.forceEngine ?? this.preferred;
    if (targetId === 'typescript') {
      const res = await this.tsEngine.inspectSecurity(sourceBytes, options);
      this.lastEngineUsed = 'typescript';
      this.lastFallbackReason = null;
      return res;
    }

    try {
      const res = await this.rustEngine.inspectSecurity(sourceBytes, options);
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
      const fallbackRes = await this.tsEngine.inspectSecurity(sourceBytes, options);
      return { ...fallbackRes, engineUsed: 'typescript', fallbackReason: reason };
    }
  }

  async sanitizeSecurity(
    sourceBytes: Uint8Array,
    options?: EngineOperationOptions & { forceEngine?: EngineId },
  ): Promise<PdfOperationResult> {
    return this.runWithControlledFallback(
      options?.forceEngine,
      () => this.rustEngine.sanitizeSecurity(sourceBytes, options),
      () => this.tsEngine.sanitizeSecurity(sourceBytes, options),
    );
  }

  async dispose(): Promise<void> {
    await Promise.allSettled([this.rustEngine.dispose(), this.tsEngine.dispose()]);
  }
}

export const pdfOperationsRegistry = new PdfOperationsRegistry();
