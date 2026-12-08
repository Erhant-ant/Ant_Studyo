import {
  clearSearchIndex,
  closeSearchIndex,
  createSearchIndex,
  engineInfoJson,
  querySearchIndex,
  removeSearchDoc,
  upsertSearchDocs,
} from './pkg/ant_wasm';
import { ensureDirectWasmReady } from './wasmDirectAdapter';
import type { IndexedLocalDocument } from '../../core/storage/types';
import type { LocalSearchHit, LocalSearchQueryOptions } from '../../core/search/localFolderIndexer';
import {
  EngineError,
  type EngineInfo,
  type EngineOperationOptions,
} from '../contracts/pdfContentEngine';
import { parseRustEngineError } from '../contracts/pdfOperationsEngine';
import type {
  FullTextSearchEngine,
  SearchExecutionResult,
  SearchIndexStatsInfo,
} from '../contracts/searchEngine';
import type { WorkerSearchDocPayload } from '../../workers/protocol';

interface RawRustHit {
  docId: string;
  matchCount: number;
  snippets: Array<{ pageNumber?: number; snippet: string }>;
}

export function toWorkerSearchDocPayload(doc: IndexedLocalDocument): WorkerSearchDocPayload {
  return {
    id: doc.id,
    formatId: doc.formatId,
    title: doc.title,
    fileName: doc.fileName,
    author: doc.author || '',
    pages: doc.pages,
  };
}

export function computeDocFingerprint(doc: IndexedLocalDocument): string {
  return `${doc.indexedAt}:${doc.lastModified}:${doc.pageCount}:${doc.fullText.length}`;
}

export function hydrateRustHits(
  rawHits: RawRustHit[],
  docs: IndexedLocalDocument[],
): LocalSearchHit[] {
  const byId = new Map<string, IndexedLocalDocument>();
  for (const d of docs) byId.set(d.id, d);
  const out: LocalSearchHit[] = [];
  for (const h of rawHits) {
    const doc = byId.get(h.docId);
    if (!doc) continue;
    out.push({
      doc,
      matchCount: h.matchCount,
      snippets: h.snippets,
    });
  }
  return out;
}

/**
 * In-process direct Rust/WASM Full-Text Search Index Engine (Node/Vitest + direct-vs-worker benchmark).
 * Maintains an incremental session-resident trigram index so repeated queries pay ZERO corpus transfer.
 */
export class DirectWasmSearchEngine implements FullTextSearchEngine {
  readonly id = 'rust-wasm' as const;
  private handle: number | null = null;
  private syncedFingerprints = new Map<string, string>();
  private lastStats: SearchIndexStatsInfo = {
    documentCount: 0,
    pageCount: 0,
    uniqueTrigrams: 0,
    indexedTextBytes: 0,
  };
  private cachedInfo: EngineInfo = {
    id: 'rust-wasm',
    name: 'ant-search-rust-wasm',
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
      if (this.handle === null) {
        this.handle = createSearchIndex();
      }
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
      throw new EngineError('INIT_FAILED', 'rust-wasm', `Failed to initialize Rust search WASM: ${String(err)}`, {
        recoverable: true,
        cause: err,
      });
    }
  }

  getInfo(): EngineInfo {
    return this.cachedInfo;
  }

  async syncDocuments(
    docs: IndexedLocalDocument[],
    options?: EngineOperationOptions,
  ): Promise<SearchIndexStatsInfo> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'rust-wasm', 'Search index sync cancelled.');
    }
    await this.initialize();
    const h = this.handle!;

    if (docs.length === 0) {
      if (this.syncedFingerprints.size > 0) {
        clearSearchIndex(h);
        this.syncedFingerprints.clear();
      }
      this.lastStats = {
        documentCount: 0,
        pageCount: 0,
        uniqueTrigrams: 0,
        indexedTextBytes: 0,
      };
      return this.lastStats;
    }

    const currentIds = new Set<string>();
    const toUpsert: WorkerSearchDocPayload[] = [];

    for (const doc of docs) {
      currentIds.add(doc.id);
      const fp = computeDocFingerprint(doc);
      if (this.syncedFingerprints.get(doc.id) !== fp) {
        toUpsert.push(toWorkerSearchDocPayload(doc));
        this.syncedFingerprints.set(doc.id, fp);
      }
    }

    const toRemove: string[] = [];
    for (const prevId of this.syncedFingerprints.keys()) {
      if (!currentIds.has(prevId)) {
        toRemove.push(prevId);
      }
    }

    try {
      for (const id of toRemove) {
        removeSearchDoc(h, id);
        this.syncedFingerprints.delete(id);
      }
      if (toUpsert.length > 0) {
        const statsJson = upsertSearchDocs(h, JSON.stringify(toUpsert));
        this.lastStats = JSON.parse(statsJson) as SearchIndexStatsInfo;
      } else if (toRemove.length > 0) {
        this.lastStats = { ...this.lastStats, documentCount: this.syncedFingerprints.size };
      }
      return this.lastStats;
    } catch (err) {
      throw parseRustEngineError(err, 'rust-wasm');
    }
  }

  async search(
    docs: IndexedLocalDocument[],
    queryOptions: LocalSearchQueryOptions,
    options?: EngineOperationOptions,
  ): Promise<SearchExecutionResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'rust-wasm', 'Search cancelled.');
    }
    await this.syncDocuments(docs, options);
    const t0 = performance.now();
    try {
      const hitsJson = querySearchIndex(
        this.handle!,
        JSON.stringify({
          query: queryOptions.query,
          fileType: queryOptions.fileType ?? 'all',
          authorFilter: queryOptions.authorFilter ?? '',
          titleOnly: Boolean(queryOptions.titleOnly),
          caseSensitive: Boolean(queryOptions.caseSensitive),
          wholeWord: Boolean(queryOptions.wholeWord),
          turkishAware: queryOptions.turkishAware ?? true,
        }),
      );
      const rawHits = JSON.parse(hitsJson) as RawRustHit[];
      const hits = hydrateRustHits(rawHits, docs);
      return {
        hits,
        engineUsed: 'rust-wasm',
        durationMs: Number((performance.now() - t0).toFixed(3)),
        transferOverheadMs: 0,
      };
    } catch (err) {
      throw parseRustEngineError(err, 'rust-wasm');
    }
  }

  async clear(): Promise<void> {
    if (this.handle !== null) {
      clearSearchIndex(this.handle);
    }
    this.syncedFingerprints.clear();
    this.lastStats = {
      documentCount: 0,
      pageCount: 0,
      uniqueTrigrams: 0,
      indexedTextBytes: 0,
    };
  }

  async dispose(): Promise<void> {
    if (this.handle !== null) {
      closeSearchIndex(this.handle);
      this.handle = null;
    }
    this.syncedFingerprints.clear();
  }
}
