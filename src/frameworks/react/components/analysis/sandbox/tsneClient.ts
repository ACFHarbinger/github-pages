import type { TsneResult } from './tsne';
import { TSNE_PROTOCOL_VERSION } from './tsneProtocol';
import type { TsneJob, TsneOutbound } from './tsneProtocol';

/** The subset of `Worker` the client uses (lets tests inject a fake). */
export interface WorkerLike {
  postMessage(message: unknown): void;
  terminate(): void;
  onmessage: ((event: MessageEvent) => void) | null;
  onerror: ((event: Event) => void) | null;
}

export type WorkerFactory = () => WorkerLike;

/** Thrown (as a rejection) when a run is cancelled or superseded. */
export class TsneCancelledError extends Error {
  constructor() {
    super('t-SNE run cancelled.');
    this.name = 'TsneCancelledError';
  }
}

/** True when this browser can run module Web Workers at all. */
export function workersSupported(): boolean {
  return typeof window !== 'undefined' && typeof Worker !== 'undefined';
}

/**
 * Create the real worker. Only ever called in the browser (never at module
 * scope), so SSR and unit tests never evaluate the worker URL.
 */
export function createBrowserTsneWorker(): WorkerLike {
  // `onerror` receives an ErrorEvent; the client only needs the Event shape.
  return new Worker(new URL('./tsne.worker.ts', import.meta.url)) as unknown as WorkerLike;
}

interface Pending {
  requestId: string;
  resolve: (result: TsneResult) => void;
  reject: (error: Error) => void;
  onProgress?: (fraction: number) => void;
}

export interface TsneClient {
  /** Start a job; any running job is cancelled first. */
  run(job: TsneJob, onProgress?: (fraction: number) => void): Promise<TsneResult>;
  /** Cancel the running job (terminates the worker; a fresh one is made on the next run). */
  cancel(): void;
  /** Cancel and release everything (call on unmount). */
  dispose(): void;
  /** Whether a job is in flight. */
  busy(): boolean;
}

/**
 * Controller for the t-SNE worker. It keys every job by a request id and drops
 * replies that do not match the job it is waiting for (stale or foreign) or
 * that use an unknown protocol version. Cancellation terminates the worker,
 * because the exact t-SNE loop cannot yield to a cancel message mid-run.
 */
export function createTsneClient(factory: WorkerFactory): TsneClient {
  let worker: WorkerLike | null = null;
  let pending: Pending | null = null;
  let counter = 0;

  const teardownWorker = () => {
    if (worker) {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
      worker = null;
    }
  };

  const settleCancelled = () => {
    const p = pending;
    pending = null;
    if (p) p.reject(new TsneCancelledError());
  };

  const handleMessage = (event: MessageEvent) => {
    const msg = event.data as TsneOutbound | undefined;
    if (!msg || typeof msg !== 'object' || msg.version !== TSNE_PROTOCOL_VERSION) return;
    const p = pending;
    if (!p || msg.requestId !== p.requestId) return;
    if (msg.kind === 'progress') {
      p.onProgress?.(Math.min(1, Math.max(0, msg.fraction)));
      return;
    }
    pending = null;
    if (msg.kind === 'result') p.resolve(msg.payload);
    else if (msg.kind === 'error') p.reject(new Error(msg.message));
  };

  const ensureWorker = (): WorkerLike => {
    if (worker) return worker;
    const w = factory();
    w.onmessage = handleMessage;
    w.onerror = () => {
      const p = pending;
      pending = null;
      teardownWorker();
      if (p) p.reject(new Error('The t-SNE worker stopped unexpectedly.'));
    };
    worker = w;
    return w;
  };

  return {
    run(job, onProgress) {
      if (pending) {
        teardownWorker();
        settleCancelled();
      }
      counter += 1;
      const requestId = `tsne-${counter}`;
      return new Promise<TsneResult>((resolve, reject) => {
        pending = { requestId, resolve, reject, onProgress };
        try {
          ensureWorker().postMessage({ version: TSNE_PROTOCOL_VERSION, requestId, kind: 'start', payload: job });
        } catch (error) {
          pending = null;
          teardownWorker();
          reject(error instanceof Error ? error : new Error('Could not start the t-SNE worker.'));
        }
      });
    },
    cancel() {
      if (!pending) return;
      teardownWorker();
      settleCancelled();
    },
    dispose() {
      teardownWorker();
      settleCancelled();
    },
    busy() {
      return pending !== null;
    },
  };
}
