/**
 * Worker-side half of the protocol. In a `*.worker.ts` file:
 *
 *   import { exposeWorker } from '../shared/worker/exposeWorker';
 *   import { trainSomething } from '@/src/simulations/ml/something';
 *   exposeWorker((payload: Input, ctx) => trainSomething(payload, ctx));
 *
 * The handler is the same pure function the main-thread fallback runs.
 */
import { isWorkerRequest, WORKER_PROTOCOL_VERSION, type WorkerResponse, type WorkerTaskHandler } from './protocol';

/** The subset of `DedicatedWorkerGlobalScope` we use (the DOM lib has no worker types). */
export interface WorkerScopeLike {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
}

export function exposeWorker<P, R>(handler: WorkerTaskHandler<P, R>, scope?: WorkerScopeLike): void {
  const target = scope ?? (globalThis as unknown as WorkerScopeLike);
  let current: string | null = null;
  const cancelled = new Set<string>();

  const post = (message: WorkerResponse<R>) => target.postMessage(message);

  target.addEventListener('message', (event) => {
    const message = event.data;
    if (!isWorkerRequest(message)) {
      const id = typeof (message as { requestId?: unknown })?.requestId === 'string' ? (message as { requestId: string }).requestId : '';
      post({ version: WORKER_PROTOCOL_VERSION, requestId: id, kind: 'error', message: 'Unsupported worker message or protocol version' });
      return;
    }
    if (message.kind === 'cancel') {
      cancelled.add(message.requestId);
      return;
    }
    const { requestId } = message;
    if (current) cancelled.add(current); // a new request supersedes the old one
    current = requestId;
    const isCancelled = () => cancelled.has(requestId);
    Promise.resolve()
      .then(() =>
        handler(message.payload as P, {
          progress: (fraction) => {
            if (!isCancelled()) post({ version: WORKER_PROTOCOL_VERSION, requestId, kind: 'progress', fraction });
          },
          isCancelled,
        }),
      )
      .then(
        (payload) => {
          if (!isCancelled()) post({ version: WORKER_PROTOCOL_VERSION, requestId, kind: 'result', payload });
        },
        (error: unknown) => {
          if (!isCancelled()) {
            post({ version: WORKER_PROTOCOL_VERSION, requestId, kind: 'error', message: error instanceof Error ? error.message : String(error) });
          }
        },
      )
      .finally(() => {
        cancelled.delete(requestId);
        if (current === requestId) current = null;
      });
  });
}
