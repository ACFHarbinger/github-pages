'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { runChunked, TaskCancelledError, type ChunkedJob } from './runChunked';

export type TaskStatus = 'idle' | 'running' | 'done' | 'error' | 'cancelled';

export interface TaskState<T> {
  status: TaskStatus;
  /** Last reported progress in [0, 1]. */
  progress: number;
  result: T | undefined;
  /** Human-readable error for an error state, else null. */
  error: string | null;
}

export interface ChunkedTaskApi<A extends unknown[], T> extends TaskState<T> {
  /** Start a job (cancelling any running one). Resolves with the result, or undefined if cancelled/failed. */
  run(...args: A): Promise<T | undefined>;
  cancel(): void;
}

const IDLE = { status: 'idle', progress: 0, result: undefined, error: null } as const;

/**
 * React wrapper around `runChunked`: one job at a time, progress in state,
 * cancellation on re-run and on unmount.
 */
export function useChunkedTask<A extends unknown[], T>(
  makeJob: (...args: A) => ChunkedJob<T>,
  { budgetMs }: { budgetMs?: number } = {},
): ChunkedTaskApi<A, T> {
  const [state, setState] = useState<TaskState<T>>(IDLE);
  const controller = useRef<AbortController | null>(null);
  const makeJobRef = useRef(makeJob);
  makeJobRef.current = makeJob;

  const cancel = useCallback(() => {
    if (!controller.current) return;
    controller.current.abort();
    controller.current = null;
    setState((s) => (s.status === 'running' ? { ...s, status: 'cancelled' } : s));
  }, []);

  useEffect(() => () => controller.current?.abort(), []);

  const run = useCallback(
    async (...args: A) => {
      controller.current?.abort();
      const own = new AbortController();
      controller.current = own;
      setState((s) => ({ ...s, status: 'running', progress: 0, error: null }));
      try {
        const result = await runChunked(makeJobRef.current(...args), {
          budgetMs,
          signal: own.signal,
          onProgress: (progress) => {
            if (!own.signal.aborted) setState((s) => (s.progress === progress ? s : { ...s, progress }));
          },
        });
        if (own.signal.aborted) return undefined;
        controller.current = null;
        setState({ status: 'done', progress: 1, result, error: null });
        return result;
      } catch (error) {
        if (error instanceof TaskCancelledError || own.signal.aborted) return undefined;
        controller.current = null;
        setState((s) => ({ ...s, status: 'error', error: error instanceof Error ? error.message : String(error) }));
        return undefined;
      }
    },
    [budgetMs],
  );

  return { ...state, run, cancel };
}
