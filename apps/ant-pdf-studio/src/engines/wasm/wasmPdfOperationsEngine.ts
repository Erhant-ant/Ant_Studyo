import type { PagePlanItem, PdfSecurityAuditReport } from '../../core/pdf/pdfTools';
import {
  EngineError,
  TASK_PRIORITY,
  type EngineInfo,
  type EngineOperationOptions,
} from '../contracts/pdfContentEngine';
import {
  parseRustEngineError,
  type PdfMergeOptions,
  type PdfOperationResult,
  type PdfOperationsEngine,
  type PdfOptimizeOptions,
  type PdfSecurityInspectionResult,
} from '../contracts/pdfOperationsEngine';
import type { RustWorkerRequest, RustWorkerResponse } from '../../workers/protocol';
import { PriorityTaskScheduler } from '../../workers/scheduler';
import { DirectWasmPdfOperationsEngine, packPdfSources } from './wasmDirectOperationsAdapter';

interface PendingWorkerRequest {
  resolve: (res: RustWorkerResponse) => void;
  reject: (err: unknown) => void;
}

interface RawPdfOpMeta {
  pageCount: number;
  originalBytes: number;
  outputBytes: number;
  deduplicatedObjects: number;
  compressedStreams: number;
  removedOrphans: number;
}

function cloneToTransferableBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

function canUseBrowserWebWorker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    !(typeof process !== 'undefined' && Boolean(process.versions?.node))
  );
}

/**
 * Production Rust/WASM PDF Binary Operations Engine:
 * - In browsers (Edge/Chrome/Firefox MV3): isolates ALL multi-page merge/split/reorder/optimize
 *   binary work off the main thread inside the dedicated `rust.worker.ts` ES module Web Worker
 *   using Transferable ArrayBuffers, priority scheduling, cancellation, timeout, and crash recovery.
 * - In Node/Vitest without Web Workers: delegates cleanly to `DirectWasmPdfOperationsEngine`.
 */
export class WasmPdfOperationsEngine implements PdfOperationsEngine {
  readonly id = 'rust-wasm' as const;
  private worker: Worker | null = null;
  private directFallback: DirectWasmPdfOperationsEngine | null = null;
  private scheduler: PriorityTaskScheduler;
  private pending = new Map<number, PendingWorkerRequest>();
  private nextReqId = 1;
  private initPromise: Promise<EngineInfo> | null = null;
  private info: EngineInfo = {
    id: 'rust-wasm',
    name: 'ant-pdf-operations-rust-wasm',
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
        this.terminateWorker('Active PDF operations worker task cancelled or timed out.');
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
      this.terminateWorker(`Rust operations worker crashed: ${ev.message || 'unknown error'}`);
    };

    this.worker = worker;
    return worker;
  }

  private terminateWorker(reason: string): void {
    const w = this.worker;
    this.worker = null;
    this.initPromise = null;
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
        this.directFallback = new DirectWasmPdfOperationsEngine();
      }
      this.info = await this.directFallback.initialize();
      return this.info;
    }

    if (this.info.initialized && this.worker) {
      return this.info;
    }
    if (!this.initPromise) {
      this.initPromise = (async () => {
        try {
          const res = await this.sendWorkerRequest((id) => ({ req: { id, type: 'INIT' } }));
          if (!res.ok || res.type !== 'INIT') {
            throw new Error('Unexpected INIT response from Rust worker.');
          }
          const parsed = JSON.parse(res.infoJson) as {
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
            initDurationMs: res.initDurationMs,
            usesWorker: true,
          };
          return this.info;
        } catch (err) {
          this.initPromise = null;
          throw new EngineError('INIT_FAILED', 'rust-wasm', `Rust worker WASM init failed: ${String(err)}`, {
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

  private decodeWorkerOpResponse(
    res: RustWorkerResponse,
    expectedType: 'MERGE_PDFS' | 'EXTRACT_PAGES' | 'REBUILD_PAGE_PLAN' | 'OPTIMIZE_PDF' | 'SANITIZE_PDF_SECURITY',
    t0: number,
  ): PdfOperationResult {
    if (!res.ok || res.type !== expectedType) {
      throw new EngineError('EXECUTION_FAILED', 'rust-wasm', `Unexpected ${expectedType} response`);
    }
    const totalMs = Number((performance.now() - t0).toFixed(3));
    const transferOverheadMs = Number(Math.max(0, totalMs - res.workerDurationMs).toFixed(3));
    const meta = JSON.parse(res.metadataJson) as RawPdfOpMeta;
    return {
      bytes: new Uint8Array(res.outputBuffer),
      engineUsed: 'rust-wasm',
      durationMs: totalMs,
      transferOverheadMs,
      ...meta,
    };
  }

  async mergePdfs(
    sources: Uint8Array[],
    options?: PdfMergeOptions & EngineOperationOptions,
  ): Promise<PdfOperationResult> {
    if (this.directFallback || !canUseBrowserWebWorker()) {
      await this.initialize();
      return this.directFallback!.mergePdfs(sources, options);
    }
    await this.initialize();
    const t0 = performance.now();
    const { packed, lengths } = packPdfSources(sources);
    const packedBuffer = packed.buffer as ArrayBuffer;
    const byteLengths = Array.from(lengths);
    const mergeOpts: PdfMergeOptions = {
      deduplicateResources: options?.deduplicateResources ?? true,
      compressStreams: options?.compressStreams ?? false,
      useObjectStreams: options?.useObjectStreams ?? false,
    };

    const res = await this.scheduler.schedule(
      () =>
        this.sendWorkerRequest((id) => ({
          req: { id, type: 'MERGE_PDFS', packedBuffer, byteLengths, options: mergeOpts },
          transfer: [packedBuffer],
        })),
      {
        priority: options?.priority ?? TASK_PRIORITY.USER_SAVE,
        signal: options?.signal,
        timeoutMs: options?.timeoutMs ?? 60_000,
      },
    );

    return this.decodeWorkerOpResponse(res, 'MERGE_PDFS', t0);
  }

  async extractPages(
    sourceBytes: Uint8Array,
    oneBasedPages: number[],
    options?: EngineOperationOptions,
  ): Promise<PdfOperationResult> {
    if (this.directFallback || !canUseBrowserWebWorker()) {
      await this.initialize();
      return this.directFallback!.extractPages(sourceBytes, oneBasedPages, options);
    }
    await this.initialize();
    const t0 = performance.now();
    const sourceBuffer = cloneToTransferableBuffer(sourceBytes);
    const sanitized = oneBasedPages.filter((p) => Number.isInteger(p) && p > 0);

    const res = await this.scheduler.schedule(
      () =>
        this.sendWorkerRequest((id) => ({
          req: { id, type: 'EXTRACT_PAGES', sourceBuffer, oneBasedPages: sanitized },
          transfer: [sourceBuffer],
        })),
      {
        priority: options?.priority ?? TASK_PRIORITY.USER_SAVE,
        signal: options?.signal,
        timeoutMs: options?.timeoutMs ?? 60_000,
      },
    );

    return this.decodeWorkerOpResponse(res, 'EXTRACT_PAGES', t0);
  }

  async rebuildPagePlan(
    sourceBytes: Uint8Array,
    plan: PagePlanItem[],
    options?: EngineOperationOptions,
  ): Promise<PdfOperationResult> {
    if (this.directFallback || !canUseBrowserWebWorker()) {
      await this.initialize();
      return this.directFallback!.rebuildPagePlan(sourceBytes, plan, options);
    }
    await this.initialize();
    const t0 = performance.now();
    const sourceBuffer = cloneToTransferableBuffer(sourceBytes);

    const res = await this.scheduler.schedule(
      () =>
        this.sendWorkerRequest((id) => ({
          req: { id, type: 'REBUILD_PAGE_PLAN', sourceBuffer, plan },
          transfer: [sourceBuffer],
        })),
      {
        priority: options?.priority ?? TASK_PRIORITY.USER_SAVE,
        signal: options?.signal,
        timeoutMs: options?.timeoutMs ?? 60_000,
      },
    );

    return this.decodeWorkerOpResponse(res, 'REBUILD_PAGE_PLAN', t0);
  }

  async optimizePdf(
    sourceBytes: Uint8Array,
    options?: PdfOptimizeOptions & EngineOperationOptions,
  ): Promise<PdfOperationResult> {
    if (this.directFallback || !canUseBrowserWebWorker()) {
      await this.initialize();
      return this.directFallback!.optimizePdf(sourceBytes, options);
    }
    await this.initialize();
    const t0 = performance.now();
    const sourceBuffer = cloneToTransferableBuffer(sourceBytes);
    const optOpts: PdfOptimizeOptions = {
      deduplicateResources: options?.deduplicateResources ?? true,
      compressStreams: options?.compressStreams ?? true,
      useObjectStreams: options?.useObjectStreams ?? true,
    };

    const res = await this.scheduler.schedule(
      () =>
        this.sendWorkerRequest((id) => ({
          req: { id, type: 'OPTIMIZE_PDF', sourceBuffer, options: optOpts },
          transfer: [sourceBuffer],
        })),
      {
        priority: options?.priority ?? TASK_PRIORITY.USER_SAVE,
        signal: options?.signal,
        timeoutMs: options?.timeoutMs ?? 60_000,
      },
    );

    return this.decodeWorkerOpResponse(res, 'OPTIMIZE_PDF', t0);
  }

  async inspectSecurity(
    sourceBytes: Uint8Array,
    options?: EngineOperationOptions,
  ): Promise<PdfSecurityInspectionResult> {
    if (this.directFallback || !canUseBrowserWebWorker()) {
      await this.initialize();
      return this.directFallback!.inspectSecurity(sourceBytes, options);
    }
    await this.initialize();
    const t0 = performance.now();
    const sourceBuffer = cloneToTransferableBuffer(sourceBytes);

    const res = await this.scheduler.schedule(
      () =>
        this.sendWorkerRequest((id) => ({
          req: { id, type: 'INSPECT_PDF_SECURITY', sourceBuffer },
          transfer: [sourceBuffer],
        })),
      {
        priority: options?.priority ?? TASK_PRIORITY.USER_INTERACTION,
        signal: options?.signal,
        timeoutMs: options?.timeoutMs ?? 30_000,
      },
    );

    if (!res.ok || res.type !== 'INSPECT_PDF_SECURITY') {
      throw new EngineError('EXECUTION_FAILED', 'rust-wasm', 'Unexpected INSPECT_PDF_SECURITY response');
    }
    const totalMs = Number((performance.now() - t0).toFixed(3));
    const transferOverheadMs = Number(Math.max(0, totalMs - res.workerDurationMs).toFixed(3));
    const report = JSON.parse(res.reportJson) as PdfSecurityAuditReport;
    return {
      report,
      engineUsed: 'rust-wasm',
      durationMs: totalMs,
      transferOverheadMs,
    };
  }

  async sanitizeSecurity(
    sourceBytes: Uint8Array,
    options?: EngineOperationOptions,
  ): Promise<PdfOperationResult> {
    if (this.directFallback || !canUseBrowserWebWorker()) {
      await this.initialize();
      return this.directFallback!.sanitizeSecurity(sourceBytes, options);
    }
    await this.initialize();
    const t0 = performance.now();
    const sourceBuffer = cloneToTransferableBuffer(sourceBytes);

    const res = await this.scheduler.schedule(
      () =>
        this.sendWorkerRequest((id) => ({
          req: { id, type: 'SANITIZE_PDF_SECURITY', sourceBuffer },
          transfer: [sourceBuffer],
        })),
      {
        priority: options?.priority ?? TASK_PRIORITY.USER_SAVE,
        signal: options?.signal,
        timeoutMs: options?.timeoutMs ?? 60_000,
      },
    );

    return this.decodeWorkerOpResponse(res, 'SANITIZE_PDF_SECURITY', t0);
  }

  async dispose(): Promise<void> {
    if (this.directFallback) {
      await this.directFallback.dispose();
    }
    this.scheduler.dispose();
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch {
        // Ignore termination error
      }
      this.worker = null;
    }
    this.initPromise = null;
    this.pending.clear();
    this.info = { ...this.info, initialized: false };
  }
}
