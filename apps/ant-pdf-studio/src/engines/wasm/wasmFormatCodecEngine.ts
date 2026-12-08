import type { JSONContent } from '@tiptap/core';
import { DEFAULT_PAGE_SETUP, type PageSetupConfig } from '../../core/storage/types';
import type { ArchiveAuditLimits } from '../contracts/archiveEngine';
import {
  EngineError,
  TASK_PRIORITY,
  type EngineInfo,
  type EngineOperationOptions,
} from '../contracts/pdfContentEngine';
import { parseRustEngineError } from '../contracts/pdfOperationsEngine';
import type {
  DocxInspectReport,
  DocxInspectResult,
  FormatCodecEngine,
  ParsedUdfPayload,
  UdfBuildResult,
  UdfParseResult,
} from '../contracts/formatCodecEngine';
import type { RustWorkerRequest, RustWorkerResponse } from '../../workers/protocol';
import { PriorityTaskScheduler } from '../../workers/scheduler';
import { DirectWasmFormatCodecEngine } from './wasmDirectFormatAdapter';

interface PendingWorkerRequest {
  resolve: (res: RustWorkerResponse) => void;
  reject: (err: unknown) => void;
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
 * Production Rust/WASM Format Codec Engine running inside `rust.worker.ts`
 * with Transferable ArrayBuffers (off-main-thread UYAP `.udf` import/export & DOCX pre-flight).
 */
export class WasmFormatCodecEngine implements FormatCodecEngine {
  readonly id = 'rust-wasm' as const;
  private worker: Worker | null = null;
  private directFallback: DirectWasmFormatCodecEngine | null = null;
  private scheduler: PriorityTaskScheduler;
  private pending = new Map<number, PendingWorkerRequest>();
  private nextReqId = 1;
  private initPromise: Promise<EngineInfo> | null = null;
  private info: EngineInfo = {
    id: 'rust-wasm',
    name: 'ant-formats-rust-wasm',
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
        this.terminateWorker('Active format codec worker task cancelled or timed out.');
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
      this.terminateWorker(`Rust format codec worker crashed: ${ev.message || 'unknown error'}`);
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
        this.directFallback = new DirectWasmFormatCodecEngine();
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
          throw new EngineError('INIT_FAILED', 'rust-wasm', `Rust format worker init failed: ${String(err)}`, {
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

  async parseUdf(
    archiveBytes: Uint8Array,
    limits?: ArchiveAuditLimits,
    options?: EngineOperationOptions,
  ): Promise<UdfParseResult> {
    if (this.directFallback || !canUseBrowserWebWorker()) {
      await this.initialize();
      return this.directFallback!.parseUdf(archiveBytes, limits, options);
    }
    await this.initialize();
    const t0 = performance.now();
    const archiveBuffer = cloneToTransferableBuffer(archiveBytes);

    const res = await this.scheduler.schedule(
      () =>
        this.sendWorkerRequest((id) => ({
          req: { id, type: 'PARSE_UDF', archiveBuffer, limits },
          transfer: [archiveBuffer],
        })),
      {
        priority: options?.priority ?? TASK_PRIORITY.USER_INTERACTION,
        signal: options?.signal,
        timeoutMs: options?.timeoutMs ?? 60_000,
      },
    );

    if (!res.ok || res.type !== 'PARSE_UDF') {
      throw new EngineError('EXECUTION_FAILED', 'rust-wasm', 'Unexpected PARSE_UDF response');
    }
    const totalMs = Number((performance.now() - t0).toFixed(3));
    const transferOverheadMs = Number(Math.max(0, totalMs - res.workerDurationMs).toFixed(3));
    const document = JSON.parse(res.parsedJson) as ParsedUdfPayload;

    return {
      document,
      engineUsed: 'rust-wasm',
      durationMs: totalMs,
      transferOverheadMs,
    };
  }

  async buildUdf(
    docJson: JSONContent,
    pageSetup: PageSetupConfig = DEFAULT_PAGE_SETUP,
    options?: EngineOperationOptions,
  ): Promise<UdfBuildResult> {
    if (this.directFallback || !canUseBrowserWebWorker()) {
      await this.initialize();
      return this.directFallback!.buildUdf(docJson, pageSetup, options);
    }
    await this.initialize();
    const t0 = performance.now();
    const docJsonStr = JSON.stringify(docJson);
    const pageSetupJson = JSON.stringify(pageSetup);

    const res = await this.scheduler.schedule(
      () =>
        this.sendWorkerRequest((id) => ({
          req: { id, type: 'BUILD_UDF', docJson: docJsonStr, pageSetupJson },
        })),
      {
        priority: options?.priority ?? TASK_PRIORITY.USER_SAVE,
        signal: options?.signal,
        timeoutMs: options?.timeoutMs ?? 60_000,
      },
    );

    if (!res.ok || res.type !== 'BUILD_UDF') {
      throw new EngineError('EXECUTION_FAILED', 'rust-wasm', 'Unexpected BUILD_UDF response');
    }
    const totalMs = Number((performance.now() - t0).toFixed(3));
    const transferOverheadMs = Number(Math.max(0, totalMs - res.workerDurationMs).toFixed(3));

    return {
      bytes: new Uint8Array(res.outputBuffer),
      engineUsed: 'rust-wasm',
      durationMs: totalMs,
      transferOverheadMs,
    };
  }

  async inspectDocx(
    archiveBytes: Uint8Array,
    limits?: ArchiveAuditLimits,
    options?: EngineOperationOptions,
  ): Promise<DocxInspectResult> {
    if (this.directFallback || !canUseBrowserWebWorker()) {
      await this.initialize();
      return this.directFallback!.inspectDocx(archiveBytes, limits, options);
    }
    await this.initialize();
    const t0 = performance.now();
    const archiveBuffer = cloneToTransferableBuffer(archiveBytes);

    const res = await this.scheduler.schedule(
      () =>
        this.sendWorkerRequest((id) => ({
          req: { id, type: 'INSPECT_DOCX', archiveBuffer, limits },
          transfer: [archiveBuffer],
        })),
      {
        priority: options?.priority ?? TASK_PRIORITY.USER_INTERACTION,
        signal: options?.signal,
        timeoutMs: options?.timeoutMs ?? 30_000,
      },
    );

    if (!res.ok || res.type !== 'INSPECT_DOCX') {
      throw new EngineError('EXECUTION_FAILED', 'rust-wasm', 'Unexpected INSPECT_DOCX response');
    }
    const totalMs = Number((performance.now() - t0).toFixed(3));
    const transferOverheadMs = Number(Math.max(0, totalMs - res.workerDurationMs).toFixed(3));
    const report = JSON.parse(res.reportJson) as DocxInspectReport;

    return {
      report,
      engineUsed: 'rust-wasm',
      durationMs: totalMs,
      transferOverheadMs,
    };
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
        // Ignore
      }
      this.worker = null;
    }
    this.initPromise = null;
    this.pending.clear();
    this.info = { ...this.info, initialized: false };
  }
}
