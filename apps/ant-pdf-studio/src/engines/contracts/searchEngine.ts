import type { IndexedLocalDocument } from '../../core/storage/types';
import type { LocalSearchHit, LocalSearchQueryOptions } from '../../core/search/localFolderIndexer';
import type { EngineId, EngineInfo, EngineOperationOptions } from './pdfContentEngine';

export interface SearchIndexStatsInfo {
  documentCount: number;
  pageCount: number;
  uniqueTrigrams: number;
  indexedTextBytes: number;
}

export interface SearchExecutionResult {
  hits: LocalSearchHit[];
  engineUsed: EngineId;
  fallbackReason?: string;
  durationMs: number;
  transferOverheadMs: number;
}

export interface FullTextSearchEngine {
  readonly id: EngineId;
  initialize(): Promise<EngineInfo>;
  getInfo(): EngineInfo;
  /** Incrementally synchronizes the current indexed document list into engine memory. */
  syncDocuments(
    docs: IndexedLocalDocument[],
    options?: EngineOperationOptions,
  ): Promise<SearchIndexStatsInfo>;
  /** Executes a full-text search against the synchronized corpus. */
  search(
    docs: IndexedLocalDocument[],
    queryOptions: LocalSearchQueryOptions,
    options?: EngineOperationOptions,
  ): Promise<SearchExecutionResult>;
  clear(): Promise<void>;
  dispose(): Promise<void>;
}
