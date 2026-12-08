import {
  EngineError,
  TASK_PRIORITY,
  type EngineId,
  type TaskPriority,
} from '../engines/contracts/pdfContentEngine';

export interface ScheduledTaskOptions {
  priority?: TaskPriority;
  signal?: AbortSignal;
  timeoutMs?: number;
}

interface QueuedJob<T> {
  id: number;
  priority: TaskPriority;
  enqueuedAt: number;
  timeoutMs: number;
  signal?: AbortSignal;
  run: () => Promise<T>;
  resolve: (value: T) => void;
  reject: (err: unknown) => void;
  abortHandler?: () => void;
}

/**
 * Bounded, priority-aware, cancellation-safe asynchronous task scheduler.
 * Guarantees:
 * - Strictly bounded queue with explicit backpressure (`QUEUE_FULL`)
 * - Strict priority ordering (user interaction > first page > visible render > edit > save > search > bg)
 * - Immediate cancellation of queued tasks & timeout rejection of stalled jobs
 * - Stale response rejection via monotonic task IDs
 */
export class PriorityTaskScheduler {
  private readonly maxConcurrent: number;
  private readonly maxQueueSize: number;
  private readonly engineId: EngineId;
  private readonly onHardTimeoutOrAbort?: () => void;

  private activeCount = 0;
  private nextId = 1;
  private queue: Array<QueuedJob<unknown>> = [];
  private disposed = false;

  constructor(options: {
    engineId: EngineId;
    maxConcurrent?: number;
    maxQueueSize?: number;
    onHardTimeoutOrAbort?: () => void;
  }) {
    this.engineId = options.engineId;
    this.maxConcurrent = Math.max(1, options.maxConcurrent ?? 1);
    this.maxQueueSize = Math.max(4, options.maxQueueSize ?? 64);
    this.onHardTimeoutOrAbort = options.onHardTimeoutOrAbort;
  }

  getQueueDepth(): number {
    return this.queue.length;
  }

  getActiveCount(): number {
    return this.activeCount;
  }

  schedule<T>(run: () => Promise<T>, options: ScheduledTaskOptions = {}): Promise<T> {
    if (this.disposed) {
      return Promise.reject(
        new EngineError('CANCELLED', this.engineId, 'Task scheduler has been disposed.'),
      );
    }

    if (options.signal?.aborted) {
      return Promise.reject(
        new EngineError('CANCELLED', this.engineId, 'Operation cancelled before scheduling.'),
      );
    }

    if (this.queue.length >= this.maxQueueSize) {
      return Promise.reject(
        new EngineError(
          'QUEUE_FULL',
          this.engineId,
          `Worker queue limit (${this.maxQueueSize}) exceeded — backpressure applied.`,
          { recoverable: true },
        ),
      );
    }

    const id = this.nextId++;
    const priority = options.priority ?? TASK_PRIORITY.ACTIVE_EDIT;
    const timeoutMs = options.timeoutMs ?? 30_000;

    return new Promise<T>((resolve, reject) => {
      const job: QueuedJob<unknown> = {
        id,
        priority,
        enqueuedAt: performance.now(),
        timeoutMs,
        signal: options.signal,
        run: run as () => Promise<unknown>,
        resolve: resolve as (v: unknown) => void,
        reject,
      };

      if (options.signal) {
        const onAbort = () => {
          const idx = this.queue.findIndex((q) => q.id === id);
          if (idx !== -1) {
            this.queue.splice(idx, 1);
            reject(new EngineError('CANCELLED', this.engineId, 'Queued operation cancelled.'));
          }
        };
        job.abortHandler = onAbort;
        options.signal.addEventListener('abort', onAbort, { once: true });
      }

      // Insert in priority order (lower number = higher priority; FIFO within same priority)
      const insertIdx = this.queue.findIndex((q) => q.priority > priority);
      if (insertIdx === -1) {
        this.queue.push(job);
      } else {
        this.queue.splice(insertIdx, 0, job);
      }

      this.drain();
    });
  }

  private drain(): void {
    while (!this.disposed && this.activeCount < this.maxConcurrent && this.queue.length > 0) {
      const job = this.queue.shift()!;
      if (job.abortHandler && job.signal) {
        job.signal.removeEventListener('abort', job.abortHandler);
      }
      if (job.signal?.aborted) {
        job.reject(new EngineError('CANCELLED', this.engineId, 'Operation cancelled before start.'));
        continue;
      }

      this.activeCount++;
      let settled = false;

      let timerId: ReturnType<typeof setTimeout> | null = null;
      const onActiveAbort = () => {
        if (settled) return;
        settled = true;
        if (timerId !== null) clearTimeout(timerId);
        this.onHardTimeoutOrAbort?.();
        job.reject(new EngineError('CANCELLED', this.engineId, 'Running operation aborted.'));
      };

      if (job.signal) {
        job.signal.addEventListener('abort', onActiveAbort, { once: true });
      }

      if (job.timeoutMs > 0) {
        timerId = setTimeout(() => {
          if (settled) return;
          settled = true;
          if (job.signal) job.signal.removeEventListener('abort', onActiveAbort);
          this.onHardTimeoutOrAbort?.();
          job.reject(
            new EngineError(
              'TIMEOUT',
              this.engineId,
              `Operation timed out after ${job.timeoutMs} ms.`,
              { recoverable: true },
            ),
          );
        }, job.timeoutMs);
      }

      job
        .run()
        .then((result) => {
          if (settled) return; // Stale response rejected cleanly!
          settled = true;
          if (timerId !== null) clearTimeout(timerId);
          if (job.signal) job.signal.removeEventListener('abort', onActiveAbort);
          job.resolve(result);
        })
        .catch((err) => {
          if (settled) return;
          settled = true;
          if (timerId !== null) clearTimeout(timerId);
          if (job.signal) job.signal.removeEventListener('abort', onActiveAbort);
          job.reject(err);
        })
        .finally(() => {
          this.activeCount = Math.max(0, this.activeCount - 1);
          this.drain();
        });
    }
  }

  dispose(): void {
    this.disposed = true;
    const pending = this.queue.splice(0, this.queue.length);
    for (const job of pending) {
      if (job.abortHandler && job.signal) {
        job.signal.removeEventListener('abort', job.abortHandler);
      }
      job.reject(new EngineError('CANCELLED', this.engineId, 'Scheduler disposed.'));
    }
  }
}
