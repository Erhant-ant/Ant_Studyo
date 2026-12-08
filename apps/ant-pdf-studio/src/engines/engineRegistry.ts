import {
  EngineError,
  type ContentExciseResult,
  type ContentExciseTarget,
  type EngineId,
  type EngineInfo,
  type EngineMemoryStats,
  type EngineOperationOptions,
  type PdfContentEngine,
  type StreamAnalysisResult,
} from './contracts/pdfContentEngine';
import { TypeScriptPdfContentEngine } from './typescript/tsPdfContentEngine';
import { WasmPdfContentEngine } from './wasm/wasmPdfContentEngine';

export interface EngineDiagnosticsSnapshot {
  preferredEngine: EngineId;
  lastEngineUsed: EngineId | null;
  lastFallbackReason: string | null;
  fallbackCount: number;
  rustEngineInfo: EngineInfo;
  tsEngineInfo: EngineInfo;
}

/**
 * Central Hybrid Engine Registry & Controlled Fallback Coordinator.
 *
 * Enforces Section 9 Fallback Rules:
 * 1. Always records and exposes which engine actually executed (`engineUsed`).
 * 2. Never masks a Rust failure as a Rust success (`fallbackReason` is always surfaced).
 * 3. Only invokes controlled TypeScript fallback on recoverable initialization/worker transport faults
 *    BEFORE any document bytes have been mutated — NEVER after partial/corrupted state.
 * 4. Preserves original source bytes untouched and never double-applies an operation.
 * 5. Allows deterministic engine pinning (`setPreferredEngine`) for parity testing & benchmarks.
 */
class PdfEngineRegistry {
  private preferred: EngineId = 'rust-wasm';
  private rustEngine: PdfContentEngine = new WasmPdfContentEngine();
  private tsEngine: PdfContentEngine = new TypeScriptPdfContentEngine();
  private lastEngineUsed: EngineId | null = null;
  private lastFallbackReason: string | null = null;
  private fallbackCount = 0;

  setPreferredEngine(id: EngineId): void {
    this.preferred = id;
  }

  getPreferredEngine(): EngineId {
    return this.preferred;
  }

  /** Allows unit tests to inject a simulated failing Rust engine to verify Controlled Fallback behavior. */
  setEnginesForTesting(rustEngine: PdfContentEngine, tsEngine?: PdfContentEngine): void {
    this.rustEngine = rustEngine;
    if (tsEngine) this.tsEngine = tsEngine;
    this.lastEngineUsed = null;
    this.lastFallbackReason = null;
    this.fallbackCount = 0;
  }

  resetDefaultEngines(): void {
    this.preferred = 'rust-wasm';
    this.rustEngine = new WasmPdfContentEngine();
    this.tsEngine = new TypeScriptPdfContentEngine();
    this.lastEngineUsed = null;
    this.lastFallbackReason = null;
    this.fallbackCount = 0;
  }

  getEngineById(id: EngineId): PdfContentEngine {
    return id === 'rust-wasm' ? this.rustEngine : this.tsEngine;
  }

  getDiagnostics(): EngineDiagnosticsSnapshot {
    return {
      preferredEngine: this.preferred,
      lastEngineUsed: this.lastEngineUsed,
      lastFallbackReason: this.lastFallbackReason,
      fallbackCount: this.fallbackCount,
      rustEngineInfo: this.rustEngine.getInfo(),
      tsEngineInfo: this.tsEngine.getInfo(),
    };
  }

  async getMemoryStats(): Promise<EngineMemoryStats> {
    const target = this.preferred === 'rust-wasm' ? this.rustEngine : this.tsEngine;
    try {
      return await target.getMemoryStats();
    } catch {
      return this.tsEngine.getMemoryStats();
    }
  }

  private isSafeToFallback(err: unknown): boolean {
    if (err instanceof EngineError) {
      // Never fallback if user explicitly cancelled, or if input failed strict security DoS limits!
      if (err.code === 'CANCELLED' || err.code === 'INPUT_TOO_LARGE') return false;
      return err.recoverable || err.code === 'INIT_FAILED' || err.code === 'WORKER_CRASHED';
    }
    return false;
  }

  async analyzeStream(
    streamBytes: Uint8Array,
    options?: EngineOperationOptions & { forceEngine?: EngineId },
  ): Promise<StreamAnalysisResult> {
    const targetId = options?.forceEngine ?? this.preferred;
    if (targetId === 'typescript') {
      const res = await this.tsEngine.analyzeStream(streamBytes, options);
      this.lastEngineUsed = 'typescript';
      this.lastFallbackReason = null;
      return res;
    }

    try {
      const res = await this.rustEngine.analyzeStream(streamBytes, options);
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
      const fallbackRes = await this.tsEngine.analyzeStream(streamBytes, options);
      return { ...fallbackRes, engineUsed: 'typescript', fallbackReason: reason };
    }
  }

  async exciseStream(
    streamBytes: Uint8Array,
    targets: ContentExciseTarget[],
    options?: EngineOperationOptions & { forceEngine?: EngineId },
  ): Promise<ContentExciseResult> {
    const targetId = options?.forceEngine ?? this.preferred;
    if (targetId === 'typescript') {
      const res = await this.tsEngine.exciseStream(streamBytes, targets, options);
      this.lastEngineUsed = 'typescript';
      this.lastFallbackReason = null;
      return res;
    }

    try {
      const res = await this.rustEngine.exciseStream(streamBytes, targets, options);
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
      // Source streamBytes was never mutated by failed Rust attempt -> safe clean single-apply fallback
      const fallbackRes = await this.tsEngine.exciseStream(streamBytes, targets, options);
      return { ...fallbackRes, engineUsed: 'typescript', fallbackReason: reason };
    }
  }

  async dispose(): Promise<void> {
    await Promise.allSettled([this.rustEngine.dispose(), this.tsEngine.dispose()]);
  }
}

export const pdfEngineRegistry = new PdfEngineRegistry();
