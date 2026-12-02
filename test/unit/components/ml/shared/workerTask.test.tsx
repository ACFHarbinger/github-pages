import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { exposeWorker } from '@/src/frameworks/react/components/ml/shared/worker/exposeWorker';
import { useWorkerTask, type WorkerLike } from '@/src/frameworks/react/components/ml/shared/worker/useWorkerTask';
import { useChunkedTask } from '@/src/frameworks/react/components/ml/shared/tasks/useChunkedTask';
import type { WorkerTaskHandler } from '@/src/frameworks/react/components/ml/shared/worker/protocol';
import type { ChunkedJob } from '@/src/frameworks/react/components/ml/shared/tasks/runChunked';

type Listener = (event: { data: unknown }) => void;

/** A fake Worker wired to `exposeWorker` through async message passing. */
function fakeWorker(handler: WorkerTaskHandler<number, number>): WorkerLike & { terminate: ReturnType<typeof vi.fn> } {
  const listeners: Listener[] = [];
  let alive = true;
  const worker = {
    onmessage: null as WorkerLike['onmessage'],
    onerror: null as WorkerLike['onerror'],
    postMessage: (message: unknown) => {
      queueMicrotask(() => alive && listeners.forEach((l) => l({ data: message })));
    },
    terminate: vi.fn(() => {
      alive = false;
    }),
  };
  exposeWorker(handler, {
    addEventListener: (_type, listener) => listeners.push(listener),
    postMessage: (message) => queueMicrotask(() => alive && worker.onmessage?.({ data: message } as MessageEvent)),
  });
  return worker;
}

const square: WorkerTaskHandler<number, number> = (n, ctx) => {
  ctx.progress(0.5);
  return n * n;
};

const OriginalWorker = (globalThis as { Worker?: unknown }).Worker;
beforeEach(() => {
  (globalThis as { Worker?: unknown }).Worker = class {};
});
afterEach(() => {
  (globalThis as { Worker?: unknown }).Worker = OriginalWorker;
});

describe('useWorkerTask', () => {
  it('runs in the worker and returns the result', async () => {
    const fallback = vi.fn(square);
    const worker = fakeWorker(square);
    const { result } = renderHook(() => useWorkerTask<number, number>({ createWorker: () => worker, fallback }));
    let value: number | undefined;
    await act(async () => {
      value = await result.current.run(7);
    });
    expect(value).toBe(49);
    expect(result.current.status).toBe('done');
    expect(result.current.result).toBe(49);
    expect(result.current.usingFallback).toBe(false);
    expect(fallback).not.toHaveBeenCalled();
  });

  it('lets a newer run supersede an older one', async () => {
    const worker = fakeWorker(async (n) => {
      await new Promise((r) => setTimeout(r, n === 1 ? 20 : 0));
      return n * 10;
    });
    const { result } = renderHook(() => useWorkerTask<number, number>({ createWorker: () => worker, fallback: (n) => n }));
    let first: Promise<number | undefined> = Promise.resolve(undefined);
    let second: Promise<number | undefined> = Promise.resolve(undefined);
    act(() => {
      first = result.current.run(1);
      second = result.current.run(2);
    });
    await act(async () => {
      expect(await first).toBeUndefined();
      expect(await second).toBe(20);
    });
    expect(result.current.result).toBe(20);
  });

  it('reports handler errors as an error state', async () => {
    const worker = fakeWorker(() => {
      throw new Error('diverged');
    });
    const { result } = renderHook(() => useWorkerTask<number, number>({ createWorker: () => worker, fallback: (n) => n }));
    await act(async () => {
      await result.current.run(1);
    });
    expect(result.current.status).toBe('error');
    expect(result.current.error).toBe('diverged');
  });

  it('falls back to the main thread when the worker fails to load', async () => {
    const broken: WorkerLike = {
      onmessage: null,
      onerror: null,
      postMessage() {
        queueMicrotask(() => broken.onerror?.(new ErrorEvent('error')));
      },
      terminate: vi.fn(),
    };
    const fallback = vi.fn(square);
    const { result } = renderHook(() => useWorkerTask<number, number>({ createWorker: () => broken, fallback }));
    let value: number | undefined;
    await act(async () => {
      value = await result.current.run(3);
    });
    expect(value).toBe(9);
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(result.current.usingFallback).toBe(true);
    expect(broken.terminate).toHaveBeenCalled();
  });

  it('uses the fallback directly when Worker is unavailable, and terminates on unmount', async () => {
    (globalThis as { Worker?: unknown }).Worker = undefined;
    const create = vi.fn(() => fakeWorker(square));
    const { result, unmount } = renderHook(() => useWorkerTask<number, number>({ createWorker: create, fallback: square }));
    await act(async () => {
      expect(await result.current.run(4)).toBe(16);
    });
    expect(create).not.toHaveBeenCalled();
    unmount();

    (globalThis as { Worker?: unknown }).Worker = class {};
    const worker = fakeWorker(square);
    const second = renderHook(() => useWorkerTask<number, number>({ createWorker: () => worker, fallback: square }));
    await act(async () => {
      await second.result.current.run(2);
    });
    second.unmount();
    expect(worker.terminate).toHaveBeenCalled();
  });

  it('cancel() resolves undefined and marks the task cancelled', async () => {
    const worker = fakeWorker(() => new Promise<number>(() => {}));
    const { result } = renderHook(() => useWorkerTask<number, number>({ createWorker: () => worker, fallback: square }));
    let pending: Promise<number | undefined> = Promise.resolve(0);
    act(() => {
      pending = result.current.run(1);
    });
    act(() => result.current.cancel());
    await expect(pending).resolves.toBeUndefined();
    expect(result.current.status).toBe('cancelled');
    expect(worker.terminate).toHaveBeenCalled();
  });
});

describe('exposeWorker', () => {
  it('answers unsupported messages with an error', async () => {
    const posted: unknown[] = [];
    let listener: Listener = () => {};
    exposeWorker(square, { addEventListener: (_t, l) => (listener = l), postMessage: (m) => posted.push(m) });
    listener({ data: { version: 99, requestId: 'x', kind: 'start', payload: 1 } });
    expect(posted).toEqual([expect.objectContaining({ requestId: 'x', kind: 'error' })]);
  });
});

describe('useChunkedTask', () => {
  function* job(n: number): ChunkedJob<number> {
    for (let i = 0; i < n; i += 1) yield (i + 1) / n;
    return n * 2;
  }

  it('runs a job to completion with progress', async () => {
    const { result } = renderHook(() => useChunkedTask(job));
    await act(async () => {
      expect(await result.current.run(5)).toBe(10);
    });
    expect(result.current).toMatchObject({ status: 'done', progress: 1, result: 10, error: null });
  });

  it('surfaces errors', async () => {
    // eslint-disable-next-line require-yield
    function* bad(): ChunkedJob<number> {
      throw new Error('nope');
    }
    const { result } = renderHook(() => useChunkedTask(bad));
    await act(async () => {
      await result.current.run();
    });
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error).toBe('nope');
  });
});
