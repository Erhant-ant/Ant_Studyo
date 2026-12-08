import type { IndexedLocalDocument } from '../../core/storage/types';
import type { LocalSearchQueryOptions } from '../../core/search/localFolderIndexer';
import {
  EngineError,
  TASK_PRIORITY,
  type EngineInfo,
  type EngineOperationOptions,
} from '../contracts/pdfContentEngine';
import { parseRustEngineError } from '../contracts/pdfOperationsEngine';
import type {
  FullTextSearchEngine,
  SearchExecutionResult,
  SearchIndexStatsInfo,
} from '../contracts/searchEngine';
import type {
  RustWorkerRequest,
  RustWorkerResponse,
  WorkerSearchDocPayload,
} from '../../workers/protocol';
import { PriorityTaskScheduler } from '../../workers/scheduler';
import {
  computeDocFingerprint,
  DirectWasmSearchEngine,
  hydrateRustHits,
  toWorkerSearchDocPayload,
} from './wasmDirectSearchAdapter';

interface PendingWorkerRequest {
  resolve: (res: RustWorkerResponse) => void;
  reject: (err: unknown) => void;
}

interface RawRustHit {
  docId: string;
  matchCount: number;
  snippets: Array<{ pageNumber?: number; snippet: string }>;
}

function canUseBrowserWebWorker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    !(typeof process !== 'undefined' && Boolean(process.versions?.node))
  );
}

/**
 * Production Rust/WASM Session-Resident Full-Text Search Index Engine:
 * - In browsers (Edge/Chrome/Firefox MV3): holds the inverted trigram index inside the dedicated
 *   `rust.worker.ts` ES Module Web Worker, incrementally syncing only added/changed/removed documents
 *   and sending only the ~120-byte query payload on each keystroke (ZERO main-thread blocking!).
 * - In Node/Vitest without Web Workers: delegates cleanly to `DirectWasmSearchEngine`.
 */
export class WasmSearchEngine implements FullTextSearchEngine {
  readonly id = 'rust-wasm' as const;
  private worker: Worker | null = null;
  private directFallback: DirectWasmSearchEngine | null = null;
  private scheduler: PriorityTaskScheduler;
  private pending = new Map<number, PendingWorkerRequest>();
  private nextReqId = 1;
  private initPromise: Promise<EngineInfo> | null = null;
  private handle: number | null = null;
  private syncedFingerprints = new Map<string, string>();
  private lastStats: SearchIndexStatsInfo = {
    documentCount: 0,
    pageCount: 0,
    uniqueTrigrams: 0,
    indexedTextBytes: 0,
  };
  private info: EngineInfo = {
    id: 'rust-wasm',
    name: 'ant-search-rust-wasm',
    version: '0.1.0',
    capabilities: [],
    initialized: false,
    initDurationMs: 0,
    usesWorker: canUseBrowserWebWorker(),
  };

  constructor() {
    this.scheduler = new PriorityTaskScheduler({
      engineId: 'rust-wasm',
      maxConcurrent: 1,
      maxQueueSize: 32,
      onHardTimeoutOrAbort: () => {
        this.terminateWorker('Active search worker task cancelled or timed out.');
      },
    });
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL('../../workers/rust.worker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = (event: MessageEvent<RustWorkerResponse>) => {
      const msg = event.data;
      if (!msg || typeof msg.id !== 'number') return;
      const waiter = this.pending.get(msg.id);
      if (!waiter) return;
      this.pending.delete(msg.id);
      if (msg.ok) {
        waiter.resolve(msg);
      } else {
        waiter.reject(parseRustEngineError(msg.errorMessage, 'rust-wasm'));
      }
    };

    worker.onerror = (ev) => {
      this.terminateWorker(`Rust search worker crashed: ${ev.message || 'unknown error'}`);
    };

    this.worker = worker;
    return worker;
  }

  private terminateWorker(reason: string): void {
    const w = this.worker;
    this.worker = null;
    this.initPromise = null;
    this.handle = null;
    this.syncedFingerprints.clear();
    this.info = { ...this.info, initialized: false };
    if (w) {
      try {
        w.terminate();
      } catch {
        // Ignore termination error
      }
    }
    const err = new EngineError('WORKER_CRASHED', 'rust-wasm', reason, { recoverable: true });
    for (const waiter of this.pending.values()) {
      waiter.reject(err);
    }
    this.pending.clear();
  }

  private sendWorkerRequest(
    buildRequest: (id: number) => { req: RustWorkerRequest; transfer?: Transferable[] },
  ): Promise<RustWorkerResponse> {
    const worker = this.ensureWorker();
    const id = this.nextReqId++;
    const { req, transfer } = buildRequest(id);
    return new Promise<RustWorkerResponse>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      try {
        if (transfer && transfer.length > 0) {
          worker.postMessage(req, transfer);
        } else {
          worker.postMessage(req);
        }
      } catch (err) {
        this.pending.delete(id);
        reject(new EngineError('EXECUTION_FAILED', 'rust-wasm', String(err), { cause: err }));
      }
    });
  }

  async initialize(): Promise<EngineInfo> {
    if (!canUseBrowserWebWorker()) {
      if (!this.directFallback) {
        this.directFallback = new DirectWasmSearchEngine();
      }
      this.info = await this.directFallback.initialize();
      return this.info;
    }

    if (this.info.initialized && this.worker && this.handle !== null) {
      return this.info;
    }
    if (!this.initPromise) {
      this.initPromise = (async () => {
        try {
          const initRes = await this.sendWorkerRequest((id) => ({ req: { id, type: 'INIT' } }));
          if (!initRes.ok || initRes.type !== 'INIT') {
            throw new Error('Unexpected INIT response from Rust worker.');
          }
          const createRes = await this.sendWorkerRequest((id) => ({
            req: { id, type: 'CREATE_SEARCH_INDEX' },
          }));
          if (!createRes.ok || createRes.type !== 'CREATE_SEARCH_INDEX') {
            throw new Error('Unexpected CREATE_SEARCH_INDEX response.');
          }
          this.handle = createRes.handle;
          const parsed = JSON.parse(initRes.infoJson) as {
            engine: string;
            version: string;
            capabilities: string[];
          };
          this.info = {
            id: 'rust-wasm',
            name: parsed.engine,
            version: parsed.version,
            capabilities: parsed.capabilities,
            initialized: true,
            initDurationMs: initRes.initDurationMs,
            usesWorker: true,
          };
          return this.info;
        } catch (err) {
          this.initPromise = null;
          this.handle = null;
          throw new EngineError('INIT_FAILED', 'rust-wasm', `Rust search worker init failed: ${String(err)}`, {
            recoverable: true,
            cause: err,
          });
        }
      })();
    }
    return this.initPromise;
  }

  getInfo(): EngineInfo {
    return this.info;
  }

  async syncDocuments(
    docs: IndexedLocalDocument[],
    options?: EngineOperationOptions,
  ): Promise<SearchIndexStatsInfo> {
    if (this.directFallback || !canUseBrowserWebWorker()) {
      await this.initialize();
      return this.directFallback!.syncDocuments(docs, options);
    }
    await this.initialize();
    const h = this.handle!;

    if (docs.length === 0) {
      if (this.syncedFingerprints.size > 0) {
        await this.scheduler.schedule(
          () => this.sendWorkerRequest((id) => ({ req: { id, type: 'CLEAR_SEARCH_INDEX', handle: h } })),
          { priority: options?.priority ?? TASK_PRIORITY.BACKGROUND_INDEX, signal: options?.signal },
        );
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
      }
    }

    const toRemove: string[] = [];
    for (const prevId of this.syncedFingerprints.keys()) {
      if (!currentIds.has(prevId)) toRemove.push(prevId);
    }

    for (const docId of toRemove) {
      await this.scheduler.schedule(
        () =>
          this.sendWorkerRequest((id) => ({
            req: { id, type: 'REMOVE_SEARCH_DOC', handle: h, docId },
          })),
        { priority: options?.priority ?? TASK_PRIORITY.TEXT_SEARCH, signal: options?.signal },
      );
      this.syncedFingerprints.delete(docId);
    }

    if (toUpsert.length > 0) {
      const res = await this.scheduler.schedule(
        () =>
          this.sendWorkerRequest((id) => ({
            req: { id, type: 'UPSERT_SEARCH_DOCS', handle: h, docs: toUpsert },
          })),
        {
          priority: options?.priority ?? TASK_PRIORITY.TEXT_SEARCH,
          signal: options?.signal,
          timeoutMs: options?.timeoutMs ?? 60_000,
        },
      );
      if (!res.ok || res.type !== 'UPSERT_SEARCH_DOCS') {
        throw new EngineError('EXECUTION_FAILED', 'rust-wasm', 'Unexpected UPSERT_SEARCH_DOCS response');
      }
      for (const doc of docs) {
        this.syncedFingerprints.set(doc.id, computeDocFingerprint(doc));
      }
      this.lastStats = JSON.parse(res.statsJson) as SearchIndexStatsInfo;
    }

    return this.lastStats;
  }

  async search(
    docs: IndexedLocalDocument[],
    queryOptions: LocalSearchQueryOptions,
    options?: EngineOperationOptions,
  ): Promise<SearchExecutionResult> {
    if (this.directFallback || !canUseBrowserWebWorker()) {
      await this.initialize();
      return this.directFallback!.search(docs, queryOptions, options);
    }

    await this.syncDocuments(docs, options);
    const h = this.handle!;
    const t0 = performance.now();

    const normalizedOpts: LocalSearchQueryOptions = {
      query: queryOptions.query,
      fileType: queryOptions.fileType ?? 'all',
      authorFilter: queryOptions.authorFilter ?? '',
      titleOnly: Boolean(queryOptions.titleOnly),
      caseSensitive: Boolean(queryOptions.caseSensitive),
      wholeWord: Boolean(queryOptions.wholeWord),
      turkishAware: queryOptions.turkishAware ?? true,
    };

    const res = await this.scheduler.schedule(
      () =>
        this.sendWorkerRequest((id) => ({
          req: { id, type: 'QUERY_SEARCH_INDEX', handle: h, queryOptions: normalizedOpts },
        })),
      {
        priority: options?.priority ?? TASK_PRIORITY.TEXT_SEARCH,
        signal: options?.signal,
        timeoutMs: options?.timeoutMs ?? 15_000,
      },
    );

    if (!res.ok || res.type !== 'QUERY_SEARCH_INDEX') {
      throw new EngineError('EXECUTION_FAILED', 'rust-wasm', 'Unexpected QUERY_SEARCH_INDEX response');
    }

    const totalMs = Number((performance.now() - t0).toFixed(3));
    const transferOverheadMs = Number(Math.max(0, totalMs - res.workerDurationMs).toFixed(3));
    const rawHits = JSON.parse(res.hitsJson) as RawRustHit[];

    return {
      hits: hydrateRustHits(rawHits, docs),
      engineUsed: 'rust-wasm',
      durationMs: totalMs,
      transferOverheadMs,
    };
  }

  async clear(): Promise<void> {
    if (this.directFallback) {
      await this.directFallback.clear();
      return;
    }
    this.syncedFingerprints.clear();
    if (this.worker && this.handle !== null) {
      const h = this.handle;
      await this.sendWorkerRequest((id) => ({
        req: { id, type: 'CLEAR_SEARCH_INDEX', handle: h },
      }));
    }
    this.lastStats = {
      documentCount: 0,
      pageCount: 0,
      uniqueTrigrams: 0,
      indexedTextBytes: 0,
    };
  }

  async dispose(): Promise<void> {
    if (this.directFallback) {
      await this.directFallback.dispose();
    }
    this.scheduler.dispose();
    if (this.worker) {
      try {
        if (this.handle !== null) {
          this.worker.postMessage({
            id: this.nextReqId++,
            type: 'CLOSE_SEARCH_INDEX',
            handle: this.handle,
          } satisfies RustWorkerRequest);
        }
        this.worker.terminate();
      } catch {
        // Ignore termination error
      }
      this.worker = null;
    }
    this.handle = null;
    this.initPromise = null;
    this.syncedFingerprints.clear();
    this.pending.clear();
    this.info = { ...this.info, initialized: false };
  }
}
