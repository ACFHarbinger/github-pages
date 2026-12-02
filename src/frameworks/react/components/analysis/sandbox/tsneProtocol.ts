import { tsne } from './tsne';
import type { TsneResult } from './tsne';

/**
 * Versioned message protocol between the sandbox and the t-SNE worker
 * (shape from docs/ARCHITECTURE.md, "Worker protocol shape"). Every message
 * carries `version` and `requestId`; the client ignores replies for any
 * request other than the one it is waiting for, and the worker answers
 * unknown versions with an error instead of guessing.
 */

export const TSNE_PROTOCOL_VERSION = 1 as const;

export interface TsneJob {
  /** n×d finite matrix (already standardised if wanted). */
  rows: number[][];
  perplexity: number;
  iterations: number;
  seed: number;
}

export type TsneInbound =
  | { version: typeof TSNE_PROTOCOL_VERSION; requestId: string; kind: 'start'; payload: TsneJob }
  | { version: typeof TSNE_PROTOCOL_VERSION; requestId: string; kind: 'cancel' };

export type TsneOutbound =
  | { version: typeof TSNE_PROTOCOL_VERSION; requestId: string; kind: 'progress'; fraction: number }
  | { version: typeof TSNE_PROTOCOL_VERSION; requestId: string; kind: 'result'; payload: TsneResult }
  | { version: typeof TSNE_PROTOCOL_VERSION; requestId: string; kind: 'error'; message: string };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function isJob(v: unknown): v is TsneJob {
  return (
    isRecord(v) &&
    Array.isArray(v.rows) &&
    v.rows.every((r) => Array.isArray(r)) &&
    typeof v.perplexity === 'number' &&
    typeof v.iterations === 'number' &&
    typeof v.seed === 'number'
  );
}

/**
 * Worker-side handler (pure apart from `post`). The exact t-SNE loop is
 * synchronous, so a `cancel` cannot interrupt a running job: the client
 * cancels by terminating the worker. `cancel` here is accepted and ignored.
 */
export function handleTsneMessage(message: unknown, post: (reply: TsneOutbound) => void): void {
  if (!isRecord(message) || typeof message.requestId !== 'string') return;
  const requestId = message.requestId;
  if (message.version !== TSNE_PROTOCOL_VERSION) {
    post({ version: TSNE_PROTOCOL_VERSION, requestId, kind: 'error', message: `Unsupported protocol version ${String(message.version)}.` });
    return;
  }
  if (message.kind === 'cancel') return;
  if (message.kind !== 'start' || !isJob(message.payload)) {
    post({ version: TSNE_PROTOCOL_VERSION, requestId, kind: 'error', message: 'Malformed t-SNE request.' });
    return;
  }
  const job = message.payload;
  try {
    const result = tsne(job.rows, {
      perplexity: job.perplexity,
      iterations: job.iterations,
      seed: job.seed,
      progressEvery: Math.max(1, Math.floor(job.iterations / 20)),
      onProgress: (done, total) => post({ version: TSNE_PROTOCOL_VERSION, requestId, kind: 'progress', fraction: done / total }),
    });
    post({ version: TSNE_PROTOCOL_VERSION, requestId, kind: 'result', payload: result });
  } catch (error) {
    post({ version: TSNE_PROTOCOL_VERSION, requestId, kind: 'error', message: error instanceof Error ? error.message : 't-SNE failed.' });
  }
}
