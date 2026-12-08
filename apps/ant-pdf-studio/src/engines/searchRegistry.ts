import type { IndexedLocalDocument } from '../core/storage/types';
import type { LocalSearchQueryOptions } from '../core/search/localFolderIndexer';
import {
  EngineError,
  type EngineId,
  type EngineInfo,
  type EngineOperationOptions,
} from './contracts/pdfContentEngine';
import type {
  FullTextSearchEngine,
  SearchExecutionResult,
  SearchIndexStatsInfo,
} from './contracts/searchEngine';
import { TypeScriptSearchEngine } from './typescript/tsSearchEngine';
import { WasmSearchEngine } from './wasm/wasmSearchEngine';

export interface SearchEngineDiagnosticsSnapshot {
  preferredEngine: EngineId;
  lastEngineUsed: EngineId | null;
  lastFallbackReason: string | null;
  fallbackCount: number;
  rustEngineInfo: EngineInfo;
  tsEngineInfo: EngineInfo;
}

/**
 * Central Hybrid Registry & Section 9 Controlled Fallback Coordinator for Candidate #03
 * Full-Text & Turkish Search Indexing.
 */
class SearchEngineRegistry {
  private preferred: EngineId = 'rust-wasm';
  private rustEngine: FullTextSearchEngine = new WasmSearchEngine();
  private tsEngine: FullTextSearchEngine = new TypeScriptSearchEngine();
  private lastEngineUsed: EngineId | null = null;
  private lastFallbackReason: string | null = null;
  private fallbackCount = 0;

  setPreferredEngine(id: EngineId): void {
    this.preferred = id;
  }

  getPreferredEngine(): EngineId {
    return this.preferred;
  }

  setEnginesForTesting(rustEngine: FullTextSearchEngine, tsEngine?: FullTextSearchEngine): void {
    this.rustEngine = rustEngine;
    if (tsEngine) this.tsEngine = tsEngine;
    this.lastEngineUsed = null;
    this.lastFallbackReason = null;
    this.fallbackCount = 0;
  }

  resetDefaultEngines(): void {
    this.preferred = 'rust-wasm';
    this.rustEngine = new WasmSearchEngine();
    this.tsEngine = new TypeScriptSearchEngine();
    this.lastEngineUsed = null;
    this.lastFallbackReason = null;
    this.fallbackCount = 0;
  }

  getDiagnostics(): SearchEngineDiagnosticsSnapshot {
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
      if (err.code === 'CANCELLED' || err.code === 'INPUT_TOO_LARGE') {
        return false;
      }
      return err.recoverable || err.code === 'INIT_FAILED' || err.code === 'WORKER_CRASHED';
    }
    return false;
  }

  async syncDocuments(
    docs: IndexedLocalDocument[],
    options?: EngineOperationOptions & { forceEngine?: EngineId },
  ): Promise<SearchIndexStatsInfo> {
    const target = options?.forceEngine ?? this.preferred;
    if (target === 'typescript') {
      return this.tsEngine.syncDocuments(docs, options);
    }
    try {
      return await this.rustEngine.syncDocuments(docs, options);
    } catch (err) {
      if (options?.forceEngine || !this.isSafeToFallback(err)) {
        throw err;
      }
      const reason = err instanceof Error ? err.message : String(err);
      this.fallbackCount++;
      this.lastEngineUsed = 'typescript';
      this.lastFallbackReason = reason;
      return this.tsEngine.syncDocuments(docs, options);
    }
  }

  async search(
    docs: IndexedLocalDocument[],
    queryOptions: LocalSearchQueryOptions,
    options?: EngineOperationOptions & { forceEngine?: EngineId },
  ): Promise<SearchExecutionResult> {
    const target = options?.forceEngine ?? this.preferred;
    if (target === 'typescript') {
      const res = await this.tsEngine.search(docs, queryOptions, options);
      this.lastEngineUsed = 'typescript';
      this.lastFallbackReason = null;
      return res;
    }

    try {
      const res = await this.rustEngine.search(docs, queryOptions, options);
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
      const fallbackRes = await this.tsEngine.search(docs, queryOptions, options);
      return { ...fallbackRes, engineUsed: 'typescript', fallbackReason: reason };
    }
  }

  async clear(): Promise<void> {
    await Promise.allSettled([this.rustEngine.clear(), this.tsEngine.clear()]);
  }

  async dispose(): Promise<void> {
    await Promise.allSettled([this.rustEngine.dispose(), this.tsEngine.dispose()]);
  }
}

export const searchEngineRegistry = new SearchEngineRegistry();
