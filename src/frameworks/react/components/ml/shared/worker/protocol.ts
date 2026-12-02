/**
 * Versioned message protocol between a demo and its Web Worker
 * (docs/ARCHITECTURE.md, "Worker protocol shape"). Every message carries
 * the protocol version and a request id; the client drops responses whose
 * id is not the latest, so stale work never overwrites a newer request.
 */

export const WORKER_PROTOCOL_VERSION = 1 as const;

export type WorkerRequest<P> =
  | { version: typeof WORKER_PROTOCOL_VERSION; requestId: string; kind: 'start'; payload: P }
  | { version: typeof WORKER_PROTOCOL_VERSION; requestId: string; kind: 'cancel' };

export type WorkerResponse<R> =
  | { version: typeof WORKER_PROTOCOL_VERSION; requestId: string; kind: 'progress'; fraction: number }
  | { version: typeof WORKER_PROTOCOL_VERSION; requestId: string; kind: 'result'; payload: R }
  | { version: typeof WORKER_PROTOCOL_VERSION; requestId: string; kind: 'error'; message: string };

/** What a task sees while running, in a worker or in the main-thread fallback. */
export interface WorkerTaskContext {
  /** Report progress in [0, 1]. */
  progress(fraction: number): void;
  /** True once this request was cancelled or superseded; long loops should check it and return early. */
  isCancelled(): boolean;
}

export type WorkerTaskHandler<P, R> = (payload: P, context: WorkerTaskContext) => R | Promise<R>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isWorkerRequest(value: unknown): value is WorkerRequest<unknown> {
  return (
    isRecord(value) &&
    value.version === WORKER_PROTOCOL_VERSION &&
    typeof value.requestId === 'string' &&
    (value.kind === 'start' || value.kind === 'cancel')
  );
}

export function isWorkerResponse(value: unknown): value is WorkerResponse<unknown> {
  return (
    isRecord(value) &&
    value.version === WORKER_PROTOCOL_VERSION &&
    typeof value.requestId === 'string' &&
    (value.kind === 'progress' || value.kind === 'result' || value.kind === 'error')
  );
}
