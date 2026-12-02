'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { TaskState } from '../tasks/useChunkedTask';
import { isWorkerResponse, WORKER_PROTOCOL_VERSION, type WorkerTaskHandler } from './protocol';

/** The part of the DOM `Worker` interface the hook needs (lets tests pass a fake). */
export interface WorkerLike {
  postMessage(message: unknown): void;
  terminate(): void;
  onmessage: ((event: MessageEvent) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
}

export interface UseWorkerTaskOptions<P, R> {
  /**
   * Creates the worker. Write the URL literally in the demo module so webpack
   * bundles the worker file:
   *   createWorker: () => new Worker(new URL('./train.worker.ts', import.meta.url))
   * Omit it to always use `fallback`.
   */
  createWorker?: () => WorkerLike;
  /** The same computation on the main thread. Used when workers are unavailable or the worker fails to load. */
  fallback: WorkerTaskHandler<P, R>;
}

export interface WorkerTaskApi<P, R> extends TaskState<R> {
  /** True once the hook has switched to the main-thread fallback. */
  usingFallback: boolean;
  /** Start a request; a newer `run` supersedes it. Resolves with the result, or undefined if superseded, cancelled or failed. */
  run(payload: P): Promise<R | undefined>;
  /** Cancel the running request; terminates the worker so synchronous loops stop too. */
  cancel(): void;
}

interface Pending<R> {
  id: string;
  resolve: (value: R | undefined) => void;
}

const IDLE = { status: 'idle', progress: 0, result: undefined, error: null } as const;

/**
 * Runs a pure task in a Web Worker using the versioned protocol, with a
 * main-thread fallback. Only the latest request's messages are applied.
 * The worker is created lazily on the first `run` and terminated on unmount.
 */
export function useWorkerTask<P, R>({ createWorker, fallback }: UseWorkerTaskOptions<P, R>): WorkerTaskApi<P, R> {
  const [state, setState] = useState<TaskState<R>>(IDLE);
  const [usingFallback, setUsingFallback] = useState(!createWorker);
  const worker = useRef<WorkerLike | null>(null);
  const fallbackMode = useRef(!createWorker);
  const pending = useRef<Pending<R> | null>(null);
  const counter = useRef(0);
  const cancelledFallback = useRef(new Set<string>());
  const lastPayload = useRef<{ value: P } | undefined>(undefined);
  const mounted = useRef(true);
  const createRef = useRef(createWorker);
  createRef.current = createWorker;
  const fallbackRef = useRef(fallback);
  fallbackRef.current = fallback;

  const safeSet = useCallback((updater: (s: TaskState<R>) => TaskState<R>) => {
    if (mounted.current) setState(updater);
  }, []);

  const settle = useCallback(
    (id: string, outcome: { result?: R; error?: string }) => {
      const current = pending.current;
      if (!current || current.id !== id) return;
      pending.current = null;
      if (outcome.error !== undefined) {
        safeSet((s) => ({ ...s, status: 'error', error: outcome.error ?? 'Unknown error' }));
        current.resolve(undefined);
      } else {
        safeSet(() => ({ status: 'done', progress: 1, result: outcome.result, error: null }));
        current.resolve(outcome.result);
      }
    },
    [safeSet],
  );

  const runFallback = useCallback(
    (id: string, payload: P) => {
      const isCancelled = () => cancelledFallback.current.has(id) || pending.current?.id !== id;
      Promise.resolve()
        .then(() =>
          fallbackRef.current(payload, {
            progress: (fraction) => {
              if (!isCancelled()) safeSet((s) => ({ ...s, progress: fraction }));
            },
            isCancelled,
          }),
        )
        .then(
          (result) => settle(id, { result }),
          (error: unknown) => settle(id, { error: error instanceof Error ? error.message : String(error) }),
        )
        .finally(() => cancelledFallback.current.delete(id));
    },
    [safeSet, settle],
  );

  const switchToFallback = useCallback(() => {
    worker.current?.terminate();
    worker.current = null;
    fallbackMode.current = true;
    if (mounted.current) setUsingFallback(true);
  }, []);

  const ensureWorker = useCallback((): WorkerLike | null => {
    if (fallbackMode.current) return null;
    if (worker.current) return worker.current;
    const create = createRef.current;
    if (!create || typeof Worker === 'undefined') {
      switchToFallback();
      return null;
    }
    try {
      const w = create();
      w.onmessage = (event: MessageEvent) => {
        const message = event.data;
        if (!isWorkerResponse(message) || message.requestId !== pending.current?.id) return;
        if (message.kind === 'progress') safeSet((s) => ({ ...s, progress: message.fraction }));
        else if (message.kind === 'result') settle(message.requestId, { result: message.payload as R });
        else settle(message.requestId, { error: message.message });
      };
      w.onerror = (event) => {
        // The worker script failed (load error or uncaught exception): retry this request on the main thread.
        if ('preventDefault' in event) event.preventDefault();
        switchToFallback();
        const current = pending.current;
        if (current && lastPayload.current !== undefined) runFallback(current.id, lastPayload.current.value);
      };
      worker.current = w;
      return w;
    } catch {
      switchToFallback();
      return null;
    }
  }, [runFallback, safeSet, settle, switchToFallback]);

  const run = useCallback(
    (payload: P) => {
      // Supersede any running request.
      const previous = pending.current;
      if (previous) {
        pending.current = null;
        cancelledFallback.current.add(previous.id);
        worker.current?.postMessage({ version: WORKER_PROTOCOL_VERSION, requestId: previous.id, kind: 'cancel' });
        previous.resolve(undefined);
      }
      counter.current += 1;
      const id = `r${counter.current}`;
      lastPayload.current = { value: payload };
      safeSet((s) => ({ ...s, status: 'running', progress: 0, error: null }));
      return new Promise<R | undefined>((resolve) => {
        pending.current = { id, resolve };
        const w = ensureWorker();
        if (w) w.postMessage({ version: WORKER_PROTOCOL_VERSION, requestId: id, kind: 'start', payload });
        else runFallback(id, payload);
      });
    },
    [ensureWorker, runFallback, safeSet],
  );

  const cancel = useCallback(() => {
    const current = pending.current;
    if (!current) return;
    pending.current = null;
    cancelledFallback.current.add(current.id);
    // Terminate so a synchronous loop inside the worker stops; a fresh worker is created on the next run.
    worker.current?.terminate();
    worker.current = null;
    current.resolve(undefined);
    safeSet((s) => ({ ...s, status: 'cancelled' }));
  }, [safeSet]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pending.current?.resolve(undefined);
      pending.current = null;
      worker.current?.terminate();
      worker.current = null;
    };
  }, []);

  return { ...state, usingFallback, run, cancel };
}
