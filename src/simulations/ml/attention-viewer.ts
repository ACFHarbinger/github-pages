/**
 * Scaled dot-product attention (Vaswani et al. 2017) over a toy sentence.
 *
 * Everything here is ILLUSTRATIVE: token embeddings are deterministic hashed
 * random vectors plus sinusoidal positional encodings, and the projections
 * W_q, W_k, W_v are seeded random matrices. No model was trained, so the
 * maps show the mechanics of attention, not linguistic structure.
 *
 * Pure and deterministic: no React, no DOM, no Math.random.
 */
import { matMul, matrixFrom, randomMatrix, transpose, type Mat, type Vec } from './linalg';
import { entropy, softmax } from './nn';
import { createRng, hashString } from './rng';

/** Lower-cased words, numbers and single punctuation marks. */
export function tokenize(text: string, maxTokens = Infinity): { tokens: string[]; truncated: boolean } {
  const all = text.toLowerCase().match(/[\p{L}\p{N}']+|[^\s\p{L}\p{N}]/gu) ?? [];
  const limit = Math.max(0, Math.floor(maxTokens));
  return { tokens: all.slice(0, limit), truncated: all.length > limit };
}

/** Deterministic pseudo-embedding of a token: a Gaussian vector seeded by its hash (std 1/sqrt(d)). */
export function hashedEmbedding(token: string, dim: number, seed = 0): Vec {
  const rng = createRng((hashString(token) ^ Math.imul(seed + 1, 0x9e3779b1)) >>> 0);
  const std = 1 / Math.sqrt(dim);
  return Array.from({ length: dim }, () => rng.gaussian(0, std));
}

/** Sinusoidal positional encoding: PE[pos, 2i] = sin(pos / 10000^(2i/d)), PE[pos, 2i+1] = cos(...). */
export function positionalEncoding(position: number, dim: number): Vec {
  const out: Vec = [];
  for (let i = 0; i < dim; i += 1) {
    const pair = Math.floor(i / 2);
    const angle = position / 10000 ** ((2 * pair) / dim);
    out.push(i % 2 === 0 ? Math.sin(angle) : Math.cos(angle));
  }
  return out;
}

export interface AttentionOptions {
  /** Model width d_model (split evenly across heads). Default 16. */
  dModel?: number;
  /** Number of heads H; d_k = d_model / H. Default 2. */
  heads?: number;
  /** Seed for the random projections. Default 1. */
  seed?: number;
  /** Softmax temperature applied on top of the 1/sqrt(d_k) scaling. Default 1. */
  temperature?: number;
  /** Mask future positions (j > i) before the softmax. */
  causal?: boolean;
  /** Scale of the positional encoding added to the embeddings. Default 0.5. */
  positionScale?: number;
}

export interface AttentionHead {
  /** n x d_k */
  q: Mat;
  k: Mat;
  v: Mat;
  /** n x n scaled scores QK^T / sqrt(d_k); masked entries are -Infinity. */
  scores: Mat;
  /** n x n row-softmax attention weights; every row sums to 1, masked entries are exactly 0. */
  weights: Mat;
  /** n x d_k weighted value mixtures (weights V). */
  output: Mat;
}

export interface AttentionResult {
  tokens: string[];
  dModel: number;
  dK: number;
  /** n x d_model embeddings + positional encoding. */
  inputs: Mat;
  heads: AttentionHead[];
}

/** Row-wise softmax that tolerates -Infinity (masked) entries. */
export function maskedSoftmaxRows(scores: Mat, temperature = 1): Mat {
  return scores.map((row) => {
    const finite = row.map((x, j) => ({ x, j })).filter((e) => Number.isFinite(e.x));
    const out = new Array<number>(row.length).fill(0);
    if (finite.length === 0) return out;
    const probs = softmax(
      finite.map((e) => e.x),
      temperature,
    );
    finite.forEach((e, i) => {
      out[e.j] = probs[i];
    });
    return out;
  });
}

/** Full multi-head attention forward pass for `tokens`. */
export function computeAttention(tokens: readonly string[], options: AttentionOptions = {}): AttentionResult {
  const { dModel = 16, heads = 2, seed = 1, temperature = 1, causal = false, positionScale = 0.5 } = options;
  if (!Number.isInteger(heads) || heads < 1) throw new RangeError(`computeAttention: heads must be a positive integer, got ${heads}`);
  if (!Number.isInteger(dModel) || dModel % heads !== 0) {
    throw new RangeError(`computeAttention: d_model ${dModel} must be divisible by heads ${heads}`);
  }
  if (!(temperature > 0)) throw new RangeError(`computeAttention: temperature must be > 0, got ${temperature}`);
  const dK = dModel / heads;
  const n = tokens.length;
  const inputs: Mat = tokens.map((token, pos) => {
    const e = hashedEmbedding(token, dModel, seed);
    const pe = positionalEncoding(pos, dModel);
    return e.map((x, i) => x + positionScale * pe[i]);
  });
  const root = createRng(seed);
  // Unit-variance projections so random weights still give visibly peaked maps.
  const std = 1;
  const headResults: AttentionHead[] = [];
  for (let h = 0; h < heads; h += 1) {
    const rng = root.fork(`head-${h}`);
    const wq = randomMatrix(dModel, dK, rng, std);
    const wk = randomMatrix(dModel, dK, rng, std);
    const wv = randomMatrix(dModel, dK, rng, std);
    if (n === 0) {
      headResults.push({ q: [], k: [], v: [], scores: [], weights: [], output: [] });
      continue;
    }
    const q = matMul(inputs, wq);
    const k = matMul(inputs, wk);
    const v = matMul(inputs, wv);
    const raw = matMul(q, transpose(k));
    const scores = matrixFrom(n, n, (i, j) => (causal && j > i ? -Infinity : raw[i][j] / Math.sqrt(dK)));
    const weights = maskedSoftmaxRows(scores, temperature);
    const output = matMul(weights, v);
    headResults.push({ q, k, v, scores, weights, output });
  }
  return { tokens: tokens.slice(), dModel, dK, inputs, heads: headResults };
}

/** Per-key contributions w_ij * v_j for query i (rows = keys), plus their sum (the output row). */
export function valueMixing(head: AttentionHead, query: number): { contributions: Mat; output: Vec } {
  const weights = head.weights[query] ?? [];
  const contributions = head.v.map((vj, j) => vj.map((x) => x * (weights[j] ?? 0)));
  return { contributions, output: head.output[query]?.slice() ?? [] };
}

/** Mean row entropy in nats (lower = sharper attention). */
export function meanRowEntropy(weights: Mat): number {
  if (weights.length === 0) return NaN;
  return weights.reduce((s, row) => s + entropy(row), 0) / weights.length;
}
