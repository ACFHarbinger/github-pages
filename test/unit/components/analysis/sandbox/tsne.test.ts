import { describe, expect, it, vi } from 'vitest';
import { mulberry32, normalSample } from '@/src/utils/stats/random';
import { TSNE_MAX_POINTS, jointProbabilities, maxPerplexity, tsne } from '@/src/frameworks/react/components/analysis/sandbox/tsne';
import { TSNE_PROTOCOL_VERSION, handleTsneMessage } from '@/src/frameworks/react/components/analysis/sandbox/tsneProtocol';
import type { TsneOutbound } from '@/src/frameworks/react/components/analysis/sandbox/tsneProtocol';
import { TsneCancelledError, createTsneClient } from '@/src/frameworks/react/components/analysis/sandbox/tsneClient';
import type { WorkerLike } from '@/src/frameworks/react/components/analysis/sandbox/tsneClient';

/** Two well-separated Gaussian blobs in 3-D, 15 points each. */
function blobs(): number[][] {
  const rng = mulberry32(7);
  return Array.from({ length: 30 }, (_, i) => {
    const c = i < 15 ? 0 : 20;
    return [c + normalSample(rng), c + normalSample(rng), normalSample(rng)];
  });
}

describe('exact t-SNE', () => {
  it('produces a normalised joint P', () => {
    const d = new Float64Array([0, 1, 4, 1, 0, 1, 4, 1, 0]);
    const p = jointProbabilities(d, 3, 1.5);
    const total = Array.from(p).reduce((s, v) => s + v, 0);
    expect(total).toBeCloseTo(1, 6);
    expect(p[1]).toBeCloseTo(p[3], 12);
  });

  it('is deterministic for a seed and different across seeds', () => {
    const x = blobs();
    const a = tsne(x, { perplexity: 5, iterations: 120, seed: 3 });
    const b = tsne(x, { perplexity: 5, iterations: 120, seed: 3 });
    const c = tsne(x, { perplexity: 5, iterations: 120, seed: 4 });
    expect(a.embedding).toEqual(b.embedding);
    expect(a.embedding).not.toEqual(c.embedding);
    expect(a.embedding).toHaveLength(30);
    expect(Number.isFinite(a.kl)).toBe(true);
  });

  it('keeps two separated clusters apart', () => {
    const { embedding } = tsne(blobs(), { perplexity: 5, iterations: 200, seed: 1 });
    const centroid = (pts: number[][]) => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
    const a = embedding.slice(0, 15);
    const b = embedding.slice(15);
    const ca = centroid(a);
    const cb = centroid(b);
    const between = Math.hypot(ca[0] - cb[0], ca[1] - cb[1]);
    const within = Math.max(...a.map((p) => Math.hypot(p[0] - ca[0], p[1] - ca[1])), ...b.map((p) => Math.hypot(p[0] - cb[0], p[1] - cb[1])));
    expect(between).toBeGreaterThan(within);
  });

  it('clamps perplexity, reports progress and validates input', () => {
    const progress = vi.fn();
    const r = tsne(blobs(), { perplexity: 500, iterations: 10, progressEvery: 5, onProgress: progress });
    expect(r.perplexity).toBe(maxPerplexity(30));
    expect(progress).toHaveBeenCalledWith(5, 10);
    expect(progress).toHaveBeenLastCalledWith(10, 10);
    expect(() => tsne([[1], [2], [3]])).toThrow(/at least four/);
    expect(() => tsne([[1], [2], [NaN], [4]])).toThrow(/Row 3/);
    expect(() => tsne(Array.from({ length: TSNE_MAX_POINTS + 1 }, (_, i) => [i]))).toThrow(/limited to 1000/);
  });
});

describe('t-SNE worker protocol', () => {
  const job = { rows: blobs(), perplexity: 5, iterations: 20, seed: 1 };

  it('answers a start with progress then a result for the same request id', () => {
    const replies: TsneOutbound[] = [];
    handleTsneMessage({ version: 1, requestId: 'r1', kind: 'start', payload: job }, (m) => replies.push(m));
    expect(replies.some((m) => m.kind === 'progress')).toBe(true);
    const last = replies[replies.length - 1];
    expect(last.kind).toBe('result');
    expect(replies.every((m) => m.requestId === 'r1' && m.version === TSNE_PROTOCOL_VERSION)).toBe(true);
  });

  it('rejects unknown versions and malformed payloads, ignores cancel and junk', () => {
    const replies: TsneOutbound[] = [];
    const post = (m: TsneOutbound) => replies.push(m);
    handleTsneMessage({ version: 2, requestId: 'v', kind: 'start', payload: job }, post);
    handleTsneMessage({ version: 1, requestId: 'm', kind: 'start', payload: { rows: 'nope' } }, post);
    handleTsneMessage({ version: 1, requestId: 'c', kind: 'cancel' }, post);
    handleTsneMessage('junk', post);
    handleTsneMessage({ version: 1, requestId: 'e', kind: 'start', payload: { ...job, rows: [[1], [2]] } }, post);
    expect(replies).toEqual([
      { version: 1, requestId: 'v', kind: 'error', message: 'Unsupported protocol version 2.' },
      { version: 1, requestId: 'm', kind: 'error', message: 'Malformed t-SNE request.' },
      { version: 1, requestId: 'e', kind: 'error', message: 't-SNE needs at least four rows.' },
    ]);
  });
});

/** Fake worker that records messages; tests push replies with `reply()`. */
class FakeWorker implements WorkerLike {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  sent: unknown[] = [];
  terminated = false;
  postMessage(message: unknown) {
    this.sent.push(message);
  }
  terminate() {
    this.terminated = true;
  }
  reply(data: unknown) {
    this.onmessage?.({ data } as MessageEvent);
  }
  lastId(): string {
    return (this.sent[this.sent.length - 1] as { requestId: string }).requestId;
  }
}

describe('t-SNE client', () => {
  const job = { rows: [[1], [2], [3], [4]], perplexity: 2, iterations: 5, seed: 1 };
  const payload = { embedding: [[0, 0]], kl: 0, iterations: 5, perplexity: 2, learningRate: 50 };

  it('resolves with the matching result and forwards progress', async () => {
    const workers: FakeWorker[] = [];
    const client = createTsneClient(() => {
      const w = new FakeWorker();
      workers.push(w);
      return w;
    });
    const progress = vi.fn();
    const p = client.run(job, progress);
    const w = workers[0];
    expect(w.sent[0]).toMatchObject({ version: 1, kind: 'start', payload: job });
    const id = w.lastId();
    w.reply({ version: 1, requestId: id, kind: 'progress', fraction: 0.5 });
    w.reply({ version: 1, requestId: 'someone-else', kind: 'result', payload: { ...payload, kl: 99 } });
    w.reply({ version: 9, requestId: id, kind: 'result', payload: { ...payload, kl: 98 } });
    expect(client.busy()).toBe(true);
    w.reply({ version: 1, requestId: id, kind: 'result', payload });
    await expect(p).resolves.toEqual(payload);
    expect(progress).toHaveBeenCalledWith(0.5);
    expect(client.busy()).toBe(false);
  });

  it('a new run supersedes the old one: the old promise is cancelled and the worker replaced', async () => {
    const workers: FakeWorker[] = [];
    const client = createTsneClient(() => {
      const w = new FakeWorker();
      workers.push(w);
      return w;
    });
    const first = client.run(job);
    const firstId = workers[0].lastId();
    const second = client.run(job);
    await expect(first).rejects.toBeInstanceOf(TsneCancelledError);
    expect(workers[0].terminated).toBe(true);
    expect(workers).toHaveLength(2);
    // A late reply from the terminated worker's job is ignored.
    workers[1].reply({ version: 1, requestId: firstId, kind: 'result', payload: { ...payload, kl: 5 } });
    workers[1].reply({ version: 1, requestId: workers[1].lastId(), kind: 'result', payload });
    await expect(second).resolves.toEqual(payload);
  });

  it('surfaces worker errors and crashes, and dispose cancels', async () => {
    const workers: FakeWorker[] = [];
    const client = createTsneClient(() => {
      const w = new FakeWorker();
      workers.push(w);
      return w;
    });
    const a = client.run(job);
    workers[0].reply({ version: 1, requestId: workers[0].lastId(), kind: 'error', message: 'bad input' });
    await expect(a).rejects.toThrow('bad input');
    const b = client.run(job);
    workers[0].onerror?.(new Event('error'));
    await expect(b).rejects.toThrow(/stopped unexpectedly/);
    expect(workers[0].terminated).toBe(true);
    const c = client.run(job);
    client.dispose();
    await expect(c).rejects.toBeInstanceOf(TsneCancelledError);
    expect(workers[1].terminated).toBe(true);
  });
});
