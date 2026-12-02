/**
 * Cooperative scheduling for compute that is too slow for one frame but too
 * small to justify a Web Worker (training a few hundred epochs, BPE merges,
 * a decision-boundary grid). Write the work as a generator that yields
 * between small units; `runChunked` runs units until the time budget is
 * used, then gives the browser a turn, and repeats.
 *
 *   function* train(): ChunkedJob<MLP> {
 *     for (let e = 0; e < epochs; e += 1) { model = trainEpoch(...).mlp; yield (e + 1) / epochs; }
 *     return model;
 *   }
 *
 * Yield a number in [0, 1] to report progress, or yield nothing.
 */

export type ChunkedJob<T> = Generator<number | void, T, void>;

export class TaskCancelledError extends Error {
  constructor() {
    super('Task cancelled');
    this.name = 'TaskCancelledError';
  }
}

export interface RunChunkedOptions {
  /** Milliseconds of work per slice before yielding (default 8, about half a 60 Hz frame). */
  budgetMs?: number;
  /** Abort to stop between units; the promise rejects with `TaskCancelledError`. */
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
  /** Schedules the next slice and returns a canceller (default: `setTimeout(resume, 0)`). */
  yieldToHost?: (resume: () => void) => () => void;
  /** Clock in ms (default `performance.now`, else `Date.now`). */
  now?: () => number;
}

const defaultYield = (resume: () => void) => {
  const id = setTimeout(resume, 0);
  return () => clearTimeout(id);
};

const defaultNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function runChunked<T>(job: ChunkedJob<T>, options: RunChunkedOptions = {}): Promise<T> {
  const { budgetMs = 8, signal, onProgress, yieldToHost = defaultYield, now = defaultNow } = options;
  return new Promise<T>((resolve, reject) => {
    let cancelPending: (() => void) | null = null;
    let finished = false;

    const finish = () => {
      finished = true;
      signal?.removeEventListener('abort', onAbort);
    };
    function onAbort() {
      if (finished) return;
      finish();
      cancelPending?.();
      try {
        job.return(undefined as never);
      } catch {
        // A generator's finally block threw while cancelling; the task is cancelled either way.
      }
      reject(new TaskCancelledError());
    }

    if (signal?.aborted) {
      reject(new TaskCancelledError());
      return;
    }
    signal?.addEventListener('abort', onAbort);

    const slice = () => {
      cancelPending = null;
      if (finished) return;
      const start = now();
      try {
        for (;;) {
          const step = job.next();
          if (step.done) {
            finish();
            resolve(step.value);
            return;
          }
          if (typeof step.value === 'number') onProgress?.(Math.min(1, Math.max(0, step.value)));
          if (now() - start >= budgetMs) break;
        }
      } catch (error) {
        finish();
        reject(error);
        return;
      }
      cancelPending = yieldToHost(slice);
    };

    slice();
  });
}
