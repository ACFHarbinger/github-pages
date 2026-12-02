/**
 * Numerically stable softmax, cross-entropy and activation helpers shared by
 * the MLP, attention, policy-gradient and adversarial demos.
 */
import { argmax, type ReadonlyVec, type Vec } from './linalg';

/** `log(sum(exp(v)))`, shifted by the max so large logits don't overflow. */
export function logSumExp(v: ReadonlyVec): number {
  if (v.length === 0) return -Infinity;
  let max = -Infinity;
  for (const x of v) if (x > max) max = x;
  if (max === -Infinity || max === Infinity) return max;
  let s = 0;
  for (const x of v) s += Math.exp(x - max);
  return max + Math.log(s);
}

/**
 * Softmax with optional temperature `T` (`softmax(v / T)`). Lower `T` sharpens
 * the distribution; `T` must be > 0.
 */
export function softmax(logits: ReadonlyVec, temperature = 1): Vec {
  if (!(temperature > 0)) throw new RangeError(`softmax: temperature must be > 0, got ${temperature}`);
  if (logits.length === 0) return [];
  const scaled = temperature === 1 ? logits : logits.map((x) => x / temperature);
  let max = -Infinity;
  for (const x of scaled) if (x > max) max = x;
  const exps = scaled.map((x) => Math.exp(x - max));
  let total = 0;
  for (const e of exps) total += e;
  return exps.map((e) => e / total);
}

export function logSoftmax(logits: ReadonlyVec): Vec {
  const lse = logSumExp(logits);
  return logits.map((x) => x - lse);
}

/** Row-wise softmax of a matrix (e.g. attention scores). */
export function softmaxRows(scores: readonly ReadonlyVec[], temperature = 1): Vec[] {
  return scores.map((row) => softmax(row, temperature));
}

export function oneHot(index: number, size: number): Vec {
  if (!Number.isInteger(index) || index < 0 || index >= size) throw new RangeError(`oneHot: index ${index} outside [0, ${size})`);
  const out = new Array<number>(size).fill(0);
  out[index] = 1;
  return out;
}

/** Cross-entropy `-log p[target]` computed from logits (stable). */
export function crossEntropyFromLogits(logits: ReadonlyVec, target: number): number {
  if (target < 0 || target >= logits.length) throw new RangeError(`crossEntropy: target ${target} outside [0, ${logits.length})`);
  return logSumExp(logits) - logits[target];
}

/** Cross-entropy from probabilities, with `eps` clipping to avoid log(0). */
export function crossEntropyFromProbs(probs: ReadonlyVec, target: number, eps = 1e-12): number {
  if (target < 0 || target >= probs.length) throw new RangeError(`crossEntropy: target ${target} outside [0, ${probs.length})`);
  return -Math.log(Math.max(probs[target], eps));
}

export interface SoftmaxCrossEntropy {
  loss: number;
  probs: Vec;
  /** dLoss/dLogits = probs - onehot(target). */
  grad: Vec;
}

/** Fused softmax + cross-entropy with its gradient with respect to the logits. */
export function softmaxCrossEntropy(logits: ReadonlyVec, target: number): SoftmaxCrossEntropy {
  const probs = softmax(logits);
  const grad = probs.slice();
  grad[target] -= 1;
  return { loss: crossEntropyFromLogits(logits, target), probs, grad };
}

/** Shannon entropy in nats; zero-probability entries contribute 0. */
export function entropy(probs: ReadonlyVec): number {
  let h = 0;
  for (const p of probs) if (p > 0) h -= p * Math.log(p);
  return h;
}

/** KL(p || q) in nats; infinite where q = 0 < p. */
export function klDivergence(p: ReadonlyVec, q: ReadonlyVec): number {
  if (p.length !== q.length) throw new RangeError(`klDivergence: length ${p.length} vs ${q.length}`);
  let kl = 0;
  for (let i = 0; i < p.length; i += 1) {
    if (p[i] === 0) continue;
    if (q[i] === 0) return Infinity;
    kl += p[i] * Math.log(p[i] / q[i]);
  }
  return kl;
}

/** Fraction of predictions (argmax of each row) equal to the labels. */
export function accuracyFromScores(scores: readonly ReadonlyVec[], labels: readonly number[]): number {
  if (scores.length === 0) return NaN;
  let hits = 0;
  scores.forEach((row, i) => {
    if (argmax(row) === labels[i]) hits += 1;
  });
  return hits / scores.length;
}

// ---------------------------------------------------------------- activations

export type Activation = 'linear' | 'relu' | 'leakyRelu' | 'tanh' | 'sigmoid';

export const ACTIVATIONS: readonly Activation[] = ['linear', 'relu', 'leakyRelu', 'tanh', 'sigmoid'];

const LEAKY_SLOPE = 0.01;

export function sigmoid(x: number): number {
  // Split by sign so exp never overflows.
  if (x >= 0) return 1 / (1 + Math.exp(-x));
  const e = Math.exp(x);
  return e / (1 + e);
}

export function activate(name: Activation, x: number): number {
  switch (name) {
    case 'linear':
      return x;
    case 'relu':
      return x > 0 ? x : 0;
    case 'leakyRelu':
      return x > 0 ? x : LEAKY_SLOPE * x;
    case 'tanh':
      return Math.tanh(x);
    case 'sigmoid':
      return sigmoid(x);
  }
}

/**
 * Derivative of the activation at pre-activation `pre`, given the already
 * computed output `post = activate(name, pre)` (cheaper for tanh/sigmoid).
 */
export function activationDerivative(name: Activation, pre: number, post: number): number {
  switch (name) {
    case 'linear':
      return 1;
    case 'relu':
      return pre > 0 ? 1 : 0;
    case 'leakyRelu':
      return pre > 0 ? 1 : LEAKY_SLOPE;
    case 'tanh':
      return 1 - post * post;
    case 'sigmoid':
      return post * (1 - post);
  }
}

export function activateVec(name: Activation, v: ReadonlyVec): Vec {
  return v.map((x) => activate(name, x));
}
