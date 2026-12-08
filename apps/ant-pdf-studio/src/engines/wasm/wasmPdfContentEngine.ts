import {
  EngineError,
  TASK_PRIORITY,
  type ContentExciseResult,
  type ContentExciseTarget,
  type EngineInfo,
  type EngineMemoryStats,
  type EngineOperationOptions,
  type PdfContentEngine,
  type StreamAnalysisResult,
  type TargetExciseOutcomeInfo,
  type XObjectInvocationInfo,
} from '../contracts/pdfContentEngine';
import type { RustWorkerRequest, RustWorkerResponse } from '../../workers/protocol';
import { PriorityTaskScheduler } from '../../workers/scheduler';
import { DirectWasmPdfContentEngine } from './wasmDirectAdapter';

interface PendingWorkerRequest {
  resolve: (res: RustWorkerResponse) => void;
  reject: (err: unknown) => void;
}

interface RawExciseMeta {
  totalExcised: number;
  partialTjSplits: number;
  targetOutcomes: TargetExciseOutcomeInfo[];
  xobjectInvocations: XObjectInvocationInfo[];
  rewrittenByteLen: number;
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
 * Production Rust/WASM PDF Content Engine:
 * - In browsers (Edge/Chrome/Firefox MV3): isolates ALL Rust/WASM CPU work inside a dedicated
 *   ES Module Web Worker with Transferable ArrayBuffers, priority scheduling, cancellation,
 *   stale response rejection, and automatic crash recovery.
 * - In Node/Vitest environments without Web Workers: delegates transparently to the real
 *   compiled WASM binary via `DirectWasmPdfContentEngine`.
 */
export class WasmPdfContentEngine implements PdfContentEngine {
  readonly id = 'rust-wasm' as const;
  private worker: Worker | null = null;
  private directFallback: DirectWasmPdfContentEngine | null = null;
  private scheduler: PriorityTaskScheduler;
  private pending = new Map<number, PendingWorkerRequest>();
  private nextReqId = 1;
  private initPromise: Promise<EngineInfo> | null = null;
  private info: EngineInfo = {
    id: 'rust-wasm',
    name: 'ant-pdf-content-rust-wasm',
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
      maxQueueSize: 64,
      onHardTimeoutOrAbort: () => {
        // Real CPU/RAM stop on active cancellation or timeout: terminate and respawn cleanly on next call
        this.terminateWorker('Active worker task cancelled or timed out.');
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
      if (!waiter) return; // Stale response cleanly ignored!
      this.pending.delete(msg.id);
      if (msg.ok) {
        waiter.resolve(msg);
      } else {
        waiter.reject(new EngineError('EXECUTION_FAILED', 'rust-wasm', msg.errorMessage));
      }
    };

    worker.onerror = (ev) => {
      this.terminateWorker(`Rust WASM worker crashed: ${ev.message || 'unknown error'}`);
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
        this.directFallback = new DirectWasmPdfContentEngine();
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

  async getMemoryStats(): Promise<EngineMemoryStats> {
    if (this.directFallback || !canUseBrowserWebWorker()) {
      await this.initialize();
      return this.directFallback!.getMemoryStats();
    }
    await this.initialize();
    const res = await this.scheduler.schedule(
      () => this.sendWorkerRequest((id) => ({ req: { id, type: 'MEMORY_STATS' } })),
      { priority: TASK_PRIORITY.BACKGROUND_INDEX },
    );
    if (!res.ok || res.type !== 'MEMORY_STATS') {
      throw new EngineError('EXECUTION_FAILED', 'rust-wasm', 'Unexpected MEMORY_STATS response');
    }
    const parsed = JSON.parse(res.statsJson) as {
      openHandles: number;
      storedStreamBytes: number;
      totalOperations: number;
    };
    return {
      engineId: 'rust-wasm',
      openHandles: parsed.openHandles,
      storedStreamBytes: parsed.storedStreamBytes,
      totalOperations: parsed.totalOperations,
      wasmLinearMemoryBytes: res.wasmLinearMemoryBytes,
    };
  }

  async openDocument(): Promise<number> {
    if (this.directFallback || !canUseBrowserWebWorker()) {
      await this.initialize();
      return this.directFallback!.openDocument();
    }
    await this.initialize();
    const res = await this.scheduler.schedule(
      () => this.sendWorkerRequest((id) => ({ req: { id, type: 'OPEN_DOCUMENT' } })),
      { priority: TASK_PRIORITY.ACTIVE_EDIT },
    );
    if (!res.ok || res.type !== 'OPEN_DOCUMENT') {
      throw new EngineError('EXECUTION_FAILED', 'rust-wasm', 'Unexpected OPEN_DOCUMENT response');
    }
    return res.handle;
  }

  async registerPageStream(
    handle: number,
    pageNumber: number,
    streamBytes: Uint8Array,
    options?: EngineOperationOptions,
  ): Promise<number> {
    if (this.directFallback || !canUseBrowserWebWorker()) {
      await this.initialize();
      return this.directFallback!.registerPageStream(handle, pageNumber, streamBytes, options);
    }
    await this.initialize();
    const res = await this.scheduler.schedule(
      () =>
        this.sendWorkerRequest((id) => {
          const buf = cloneToTransferableBuffer(streamBytes);
          return {
            req: { id, type: 'REGISTER_PAGE_STREAM', handle, pageNumber, streamBuffer: buf },
            transfer: [buf],
          };
        }),
      { priority: options?.priority ?? TASK_PRIORITY.ACTIVE_EDIT, signal: options?.signal, timeoutMs: options?.timeoutMs },
    );
    if (!res.ok || res.type !== 'REGISTER_PAGE_STREAM') {
      throw new EngineError('EXECUTION_FAILED', 'rust-wasm', 'Unexpected REGISTER_PAGE_STREAM response');
    }
    return res.streamIndex;
  }

  async clearPageStreams(handle: number, pageNumber: number): Promise<void> {
    if (this.directFallback || !canUseBrowserWebWorker()) {
      await this.initialize();
      return this.directFallback!.clearPageStreams(handle, pageNumber);
    }
    await this.initialize();
    await this.scheduler.schedule(
      () => this.sendWorkerRequest((id) => ({ req: { id, type: 'CLEAR_PAGE_STREAMS', handle, pageNumber } })),
      { priority: TASK_PRIORITY.ACTIVE_EDIT },
    );
  }

  async closeDocument(handle: number): Promise<boolean> {
    if (this.directFallback || !canUseBrowserWebWorker()) {
      await this.initialize();
      return this.directFallback!.closeDocument(handle);
    }
    if (!this.worker) return false;
    const res = await this.scheduler.schedule(
      () => this.sendWorkerRequest((id) => ({ req: { id, type: 'CLOSE_DOCUMENT', handle } })),
      { priority: TASK_PRIORITY.BACKGROUND_INDEX },
    );
    return res.ok && res.type === 'CLOSE_DOCUMENT' ? res.closed : false;
  }

  async analyzeStream(
    streamBytes: Uint8Array,
    options?: EngineOperationOptions,
  ): Promise<StreamAnalysisResult> {
    if (this.directFallback || !canUseBrowserWebWorker()) {
      await this.initialize();
      return this.directFallback!.analyzeStream(streamBytes, options);
    }
    await this.initialize();
    const t0 = performance.now();
    const res = await this.scheduler.schedule(
      () =>
        this.sendWorkerRequest((id) => {
          const buf = cloneToTransferableBuffer(streamBytes);
          return { req: { id, type: 'ANALYZE_STREAM', streamBuffer: buf }, transfer: [buf] };
        }),
      { priority: options?.priority ?? TASK_PRIORITY.ACTIVE_EDIT, signal: options?.signal, timeoutMs: options?.timeoutMs },
    );
    if (!res.ok || res.type !== 'ANALYZE_STREAM') {
      throw new EngineError('EXECUTION_FAILED', 'rust-wasm', 'Unexpected ANALYZE_STREAM response');
    }
    const parsed = JSON.parse(res.analysisJson) as Omit<StreamAnalysisResult, 'engineUsed' | 'durationMs'>;
    return {
      ...parsed,
      engineUsed: 'rust-wasm',
      durationMs: Number((performance.now() - t0).toFixed(3)),
    };
  }

  async exciseStream(
    streamBytes: Uint8Array,
    targets: ContentExciseTarget[],
    options?: EngineOperationOptions,
  ): Promise<ContentExciseResult> {
    if (this.directFallback || !canUseBrowserWebWorker()) {
      await this.initialize();
      return this.directFallback!.exciseStream(streamBytes, targets, options);
    }
    await this.initialize();
    const t0 = performance.now();
    const res = await this.scheduler.schedule(
      () =>
        this.sendWorkerRequest((id) => {
          const buf = cloneToTransferableBuffer(streamBytes);
          return {
            req: { id, type: 'EXCISE_STREAM', streamBuffer: buf, targets },
            transfer: [buf],
          };
        }),
      { priority: options?.priority ?? TASK_PRIORITY.USER_SAVE, signal: options?.signal, timeoutMs: options?.timeoutMs },
    );
    if (!res.ok || res.type !== 'EXCISE_STREAM') {
      throw new EngineError('EXECUTION_FAILED', 'rust-wasm', 'Unexpected EXCISE_STREAM response');
    }
    const totalMs = performance.now() - t0;
    const meta = JSON.parse(res.metadataJson) as RawExciseMeta;
    return {
      engineUsed: 'rust-wasm',
      durationMs: Number(totalMs.toFixed(3)),
      transferOverheadMs: Number(Math.max(0, totalMs - res.workerDurationMs).toFixed(3)),
      rewrittenBytes: new Uint8Array(res.rewrittenBuffer),
      totalExcised: meta.totalExcised,
      partialTjSplits: meta.partialTjSplits,
      targetOutcomes: meta.targetOutcomes,
      xobjectInvocations: meta.xobjectInvocations,
    };
  }

  async exciseRegisteredStream(
    handle: number,
    pageNumber: number,
    streamIndex: number,
    targets: ContentExciseTarget[],
    options?: EngineOperationOptions,
  ): Promise<ContentExciseResult> {
    if (this.directFallback || !canUseBrowserWebWorker()) {
      await this.initialize();
      return this.directFallback!.exciseRegisteredStream(handle, pageNumber, streamIndex, targets, options);
    }
    await this.initialize();
    const t0 = performance.now();
    const res = await this.scheduler.schedule(
      () =>
        this.sendWorkerRequest((id) => ({
          req: { id, type: 'EXCISE_REGISTERED_STREAM', handle, pageNumber, streamIndex, targets },
        })),
      { priority: options?.priority ?? TASK_PRIORITY.USER_SAVE, signal: options?.signal, timeoutMs: options?.timeoutMs },
    );
    if (!res.ok || res.type !== 'EXCISE_REGISTERED_STREAM') {
      throw new EngineError('EXECUTION_FAILED', 'rust-wasm', 'Unexpected EXCISE_REGISTERED_STREAM response');
    }
    const totalMs = performance.now() - t0;
    const meta = JSON.parse(res.metadataJson) as RawExciseMeta;
    return {
      engineUsed: 'rust-wasm',
      durationMs: Number(totalMs.toFixed(3)),
      transferOverheadMs: Number(Math.max(0, totalMs - res.workerDurationMs).toFixed(3)),
      rewrittenBytes: new Uint8Array(res.rewrittenBuffer),
      totalExcised: meta.totalExcised,
      partialTjSplits: meta.partialTjSplits,
      targetOutcomes: meta.targetOutcomes,
      xobjectInvocations: meta.xobjectInvocations,
    };
  }

  async dispose(): Promise<void> {
    if (this.directFallback) {
      await this.directFallback.dispose();
    }
    if (this.worker) {
      try {
        await this.sendWorkerRequest((id) => ({ req: { id, type: 'DISPOSE_ALL' } }));
      } catch {
        // Worker may already be terminating
      }
    }
    this.scheduler.dispose();
    this.terminateWorker('Engine disposed cleanly.');
  }
}
