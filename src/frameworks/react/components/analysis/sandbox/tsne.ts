import { StatsError } from '@/src/utils/stats/errors';
import { mulberry32, normalSample } from '@/src/utils/stats/random';

/**
 * Exact t-SNE (van der Maaten & Hinton, 2008) in plain TypeScript: O(n²) time
 * and memory per iteration, so it is capped at {@link TSNE_MAX_POINTS}. Pure
 * and seeded: the same input, options and seed give the same embedding.
 * Meant to run inside a Web Worker (see tsne.worker.ts).
 *
 * Optimisation follows the reference implementation and scikit-learn:
 * per-point perplexity calibration by binary search, symmetrised P, early
 * exaggeration (×12) for the first quarter of the run, momentum 0.5 → 0.8,
 * delta-bar-delta gains, and the "auto" learning rate max(n / 12 / 4, 50).
 */

export const TSNE_MAX_POINTS = 1000;

export interface TsneOptions {
  /** Effective number of neighbours, 2 ≤ perplexity < (n − 1) / 3. Default 30 (clamped for small n). */
  perplexity?: number;
  /** Gradient steps (default 500). */
  iterations?: number;
  /** Seed for the random initial layout (default 1). */
  seed?: number;
  /** Learning rate; default "auto" = max(n / 48, 50). */
  learningRate?: number;
  /** Called every `progressEvery` iterations with (done, total). */
  onProgress?: (done: number, total: number) => void;
  progressEvery?: number;
}

export interface TsneResult {
  /** n×2 embedding (mean-centred). */
  embedding: number[][];
  /** Final KL(P‖Q). */
  kl: number;
  iterations: number;
  perplexity: number;
  learningRate: number;
}

/** Largest perplexity allowed for n points (scikit-learn requires perplexity < n). */
export function maxPerplexity(n: number): number {
  return Math.max(2, Math.floor((n - 1) / 3));
}

function squaredDistances(x: ReadonlyArray<ReadonlyArray<number>>): Float64Array {
  const n = x.length;
  const d = new Float64Array(n * n);
  for (let i = 0; i < n; i += 1) {
    const xi = x[i];
    for (let j = i + 1; j < n; j += 1) {
      const xj = x[j];
      let s = 0;
      for (let k = 0; k < xi.length; k += 1) {
        const t = xi[k] - xj[k];
        s += t * t;
      }
      d[i * n + j] = s;
      d[j * n + i] = s;
    }
  }
  return d;
}

/**
 * Conditional probabilities p(j|i) with a per-point Gaussian bandwidth found by
 * binary search so that the entropy matches log(perplexity); then the joint
 * P = (P + Pᵀ) / 2n.
 */
export function jointProbabilities(distances: Float64Array, n: number, perplexity: number): Float64Array {
  const target = Math.log(perplexity);
  const p = new Float64Array(n * n);
  const row = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    // Shift by the nearest-neighbour distance: p(j|i) is unchanged, but the
    // nearest term is exp(0) = 1, so the row never underflows to all zeros
    // (e.g. when the target entropy is unreachable and beta keeps growing).
    let dMin = Infinity;
    for (let j = 0; j < n; j += 1) if (j !== i && distances[i * n + j] < dMin) dMin = distances[i * n + j];
    let beta = 1;
    let lo = -Infinity;
    let hi = Infinity;
    for (let step = 0; step < 64; step += 1) {
      let sum = 0;
      for (let j = 0; j < n; j += 1) {
        const v = j === i ? 0 : Math.exp(-(distances[i * n + j] - dMin) * beta);
        row[j] = v;
        sum += v;
      }
      let h = 0;
      for (let j = 0; j < n; j += 1) {
        if (j === i) continue;
        h += beta * (distances[i * n + j] - dMin) * row[j];
      }
      h = h / sum + Math.log(sum);
      for (let j = 0; j < n; j += 1) row[j] /= sum;
      const diff = h - target;
      if (Math.abs(diff) < 1e-5) break;
      if (diff > 0) {
        lo = beta;
        beta = hi === Infinity ? beta * 2 : (beta + hi) / 2;
      } else {
        hi = beta;
        beta = lo === -Infinity ? beta / 2 : (beta + lo) / 2;
      }
    }
    for (let j = 0; j < n; j += 1) p[i * n + j] = row[j];
  }
  const out = new Float64Array(n * n);
  const denom = 2 * n;
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      out[i * n + j] = i === j ? 0 : Math.max((p[i * n + j] + p[j * n + i]) / denom, 1e-12);
    }
  }
  return out;
}

/** Run exact t-SNE on an n×d matrix of finite values (n between 4 and {@link TSNE_MAX_POINTS}). */
export function tsne(x: ReadonlyArray<ReadonlyArray<number>>, options: TsneOptions = {}): TsneResult {
  const n = x.length;
  if (n < 4) throw new StatsError('t-SNE needs at least four rows.');
  if (n > TSNE_MAX_POINTS) throw new StatsError(`Exact t-SNE is limited to ${TSNE_MAX_POINTS} rows (got ${n}).`);
  const dims = x[0]?.length ?? 0;
  if (dims < 1) throw new StatsError('t-SNE needs at least one numeric column.');
  x.forEach((row, i) => {
    if (row.length !== dims) throw new StatsError(`Row ${i + 1} has ${row.length} values; expected ${dims}.`);
    if (row.some((v) => !Number.isFinite(v))) throw new StatsError(`Row ${i + 1} has a missing or non-finite value.`);
  });
  const perplexity = Math.min(Math.max(2, options.perplexity ?? 30), maxPerplexity(n));
  const iterations = Math.max(1, Math.floor(options.iterations ?? 500));
  const exaggerationEnd = Math.min(250, Math.floor(iterations / 4));
  const exaggeration = 12;
  const learningRate = options.learningRate ?? Math.max(n / exaggeration / 4, 50);
  const progressEvery = Math.max(1, options.progressEvery ?? 25);

  const P = jointProbabilities(squaredDistances(x), n, perplexity);
  const rng = mulberry32(options.seed ?? 1);
  const y = new Float64Array(n * 2);
  for (let i = 0; i < n * 2; i += 1) y[i] = normalSample(rng, 0, 1e-4);
  const update = new Float64Array(n * 2);
  const gains = new Float64Array(n * 2).fill(1);
  const grad = new Float64Array(n * 2);
  const num = new Float64Array(n * n);

  for (let iter = 0; iter < iterations; iter += 1) {
    const exag = iter < exaggerationEnd ? exaggeration : 1;
    const momentum = iter < exaggerationEnd ? 0.5 : 0.8;
    let sumQ = 0;
    for (let i = 0; i < n; i += 1) {
      const yi0 = y[2 * i];
      const yi1 = y[2 * i + 1];
      for (let j = i + 1; j < n; j += 1) {
        const d0 = yi0 - y[2 * j];
        const d1 = yi1 - y[2 * j + 1];
        const q = 1 / (1 + d0 * d0 + d1 * d1);
        num[i * n + j] = q;
        num[j * n + i] = q;
        sumQ += 2 * q;
      }
    }
    grad.fill(0);
    for (let i = 0; i < n; i += 1) {
      let g0 = 0;
      let g1 = 0;
      const yi0 = y[2 * i];
      const yi1 = y[2 * i + 1];
      for (let j = 0; j < n; j += 1) {
        if (j === i) continue;
        const q = num[i * n + j];
        const mult = (exag * P[i * n + j] - q / sumQ) * q;
        g0 += mult * (yi0 - y[2 * j]);
        g1 += mult * (yi1 - y[2 * j + 1]);
      }
      grad[2 * i] = 4 * g0;
      grad[2 * i + 1] = 4 * g1;
    }
    let mean0 = 0;
    let mean1 = 0;
    for (let k = 0; k < n * 2; k += 1) {
      const sameSign = grad[k] > 0 === update[k] > 0;
      gains[k] = Math.max(sameSign ? gains[k] * 0.8 : gains[k] + 0.2, 0.01);
      update[k] = momentum * update[k] - learningRate * gains[k] * grad[k];
      y[k] += update[k];
      if (k % 2 === 0) mean0 += y[k];
      else mean1 += y[k];
    }
    mean0 /= n;
    mean1 /= n;
    for (let i = 0; i < n; i += 1) {
      y[2 * i] -= mean0;
      y[2 * i + 1] -= mean1;
    }
    if (options.onProgress && ((iter + 1) % progressEvery === 0 || iter + 1 === iterations)) options.onProgress(iter + 1, iterations);
  }

  // Final KL(P‖Q) on the un-exaggerated P.
  let sumQ = 0;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const d0 = y[2 * i] - y[2 * j];
      const d1 = y[2 * i + 1] - y[2 * j + 1];
      const q = 1 / (1 + d0 * d0 + d1 * d1);
      num[i * n + j] = q;
      num[j * n + i] = q;
      sumQ += 2 * q;
    }
  }
  let kl = 0;
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      if (i === j) continue;
      const pij = P[i * n + j];
      const qij = Math.max(num[i * n + j] / sumQ, 1e-12);
      kl += pij * Math.log(pij / qij);
    }
  }
  const embedding = Array.from({ length: n }, (_, i) => [y[2 * i], y[2 * i + 1]]);
  return { embedding, kl, iterations, perplexity, learningRate };
}
