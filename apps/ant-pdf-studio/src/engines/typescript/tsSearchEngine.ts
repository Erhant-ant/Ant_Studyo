import type { IndexedLocalDocument } from '../../core/storage/types';
import {
  searchIndexedDocuments,
  type LocalSearchQueryOptions,
} from '../../core/search/localFolderIndexer';
import {
  EngineError,
  type EngineInfo,
  type EngineOperationOptions,
} from '../contracts/pdfContentEngine';
import type {
  FullTextSearchEngine,
  SearchExecutionResult,
  SearchIndexStatsInfo,
} from '../contracts/searchEngine';

/**
 * TypeScript baseline & Section 9 controlled-fallback full-text search engine.
 */
export class TypeScriptSearchEngine implements FullTextSearchEngine {
  readonly id = 'typescript' as const;
  private lastStats: SearchIndexStatsInfo = {
    documentCount: 0,
    pageCount: 0,
    uniqueTrigrams: 0,
    indexedTextBytes: 0,
  };

  async initialize(): Promise<EngineInfo> {
    return this.getInfo();
  }

  getInfo(): EngineInfo {
    return {
      id: 'typescript',
      name: 'turkish-locale-ts-search',
      version: '1.1.0',
      capabilities: ['turkish-linear-search', 'whole-word', 'author-file-filter'],
      initialized: true,
      initDurationMs: 0,
      usesWorker: false,
    };
  }

  async syncDocuments(docs: IndexedLocalDocument[]): Promise<SearchIndexStatsInfo> {
    let pageCount = 0;
    let indexedTextBytes = 0;
    for (const d of docs) {
      pageCount += d.pages.length;
      indexedTextBytes += d.fullText.length;
    }
    this.lastStats = {
      documentCount: docs.length,
      pageCount,
      uniqueTrigrams: 0,
      indexedTextBytes,
    };
    return this.lastStats;
  }

  async search(
    docs: IndexedLocalDocument[],
    queryOptions: LocalSearchQueryOptions,
    options?: EngineOperationOptions,
  ): Promise<SearchExecutionResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'typescript', 'Search cancelled.');
    }
    const t0 = performance.now();
    const hits = searchIndexedDocuments(docs, queryOptions);
    const durationMs = Number((performance.now() - t0).toFixed(3));
    return {
      hits,
      engineUsed: 'typescript',
      durationMs,
      transferOverheadMs: 0,
    };
  }

  async clear(): Promise<void> {
    this.lastStats = {
      documentCount: 0,
      pageCount: 0,
      uniqueTrigrams: 0,
      indexedTextBytes: 0,
    };
  }

  async dispose(): Promise<void> {
    await this.clear();
  }
}
