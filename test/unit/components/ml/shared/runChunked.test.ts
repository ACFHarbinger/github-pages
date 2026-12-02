import { describe, expect, it } from 'vitest';
import { runChunked, TaskCancelledError, type ChunkedJob } from '@/src/frameworks/react/components/ml/shared/tasks/runChunked';

function* count(n: number): ChunkedJob<number> {
  let total = 0;
  for (let i = 0; i < n; i += 1) {
    total += i;
    yield (i + 1) / n;
  }
  return total;
}

/** Fake clock: each call advances 1 ms, so a budget of 3 ms yields every ~3 units. */
function fakeClock() {
  let t = 0;
  return () => (t += 1);
}

describe('runChunked', () => {
  it('resolves with the result, reports progress and yields to the host between slices', async () => {
    const progress: number[] = [];
    let slices = 0;
    const result = await runChunked(count(10), {
      budgetMs: 3,
      now: fakeClock(),
      onProgress: (p) => progress.push(p),
      yieldToHost: (resume) => {
        slices += 1;
        queueMicrotask(resume);
        return () => {};
      },
    });
    expect(result).toBe(45);
    expect(progress.at(-1)).toBe(1);
    expect(slices).toBeGreaterThan(1);
  });

  it('rejects with TaskCancelledError when aborted between slices', async () => {
    const controller = new AbortController();
    let cleanedUp = false;
    function* job(): ChunkedJob<number> {
      try {
        for (;;) yield;
      } finally {
        cleanedUp = true;
      }
    }
    const promise = runChunked(job(), {
      budgetMs: 2,
      now: fakeClock(),
      signal: controller.signal,
      yieldToHost: (resume) => {
        const id = setTimeout(resume, 0);
        return () => clearTimeout(id);
      },
    });
    controller.abort();
    await expect(promise).rejects.toBeInstanceOf(TaskCancelledError);
    expect(cleanedUp).toBe(true);
  });

  it('rejects immediately for an already-aborted signal, and propagates job errors', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(runChunked(count(3), { signal: controller.signal })).rejects.toBeInstanceOf(TaskCancelledError);
    // eslint-disable-next-line require-yield
    function* broken(): ChunkedJob<number> {
      throw new Error('boom');
    }
    await expect(runChunked(broken())).rejects.toThrow('boom');
  });
});
