// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  ACTIVATIONS,
  accuracyFromScores,
  activate,
  activationDerivative,
  crossEntropyFromLogits,
  crossEntropyFromProbs,
  entropy,
  klDivergence,
  logSoftmax,
  logSumExp,
  oneHot,
  sigmoid,
  softmax,
  softmaxCrossEntropy,
  softmaxRows,
} from '@/src/simulations/ml/nn';

describe('softmax family', () => {
  it('produces a distribution and is shift invariant', () => {
    const p = softmax([1, 2, 3]);
    expect(p.reduce((s, x) => s + x, 0)).toBeCloseTo(1);
    expect(softmax([101, 102, 103])).toEqual(p.map((x) => expect.closeTo(x, 12)));
  });

  it('stays finite for huge logits', () => {
    const p = softmax([1000, 0, -1000]);
    expect(p[0]).toBeCloseTo(1);
    expect(p.every(Number.isFinite)).toBe(true);
    expect(logSumExp([1000, 1000])).toBeCloseTo(1000 + Math.log(2));
    expect(logSumExp([])).toBe(-Infinity);
  });

  it('sharpens with low temperature and flattens with high temperature', () => {
    const cold = softmax([1, 2], 0.1);
    const hot = softmax([1, 2], 100);
    expect(cold[1]).toBeGreaterThan(0.99);
    expect(hot[1]).toBeCloseTo(0.5, 2);
    expect(() => softmax([1], 0)).toThrow(RangeError);
    expect(softmax([])).toEqual([]);
  });

  it('agrees between log-softmax, cross-entropy variants and rows', () => {
    const logits = [0.3, -1.2, 2.5];
    const ls = logSoftmax(logits);
    expect(crossEntropyFromLogits(logits, 2)).toBeCloseTo(-ls[2]);
    expect(crossEntropyFromProbs(softmax(logits), 2)).toBeCloseTo(-ls[2]);
    expect(softmaxRows([logits, logits])[1]).toEqual(softmax(logits));
    expect(crossEntropyFromProbs([0, 1], 0)).toBeCloseTo(-Math.log(1e-12));
  });

  it('returns the analytic gradient probs - onehot', () => {
    const logits = [0.5, -0.25, 1];
    const { grad, loss } = softmaxCrossEntropy(logits, 1);
    const h = 1e-6;
    logits.forEach((_, i) => {
      const plus = logits.slice();
      const minus = logits.slice();
      plus[i] += h;
      minus[i] -= h;
      const numeric = (crossEntropyFromLogits(plus, 1) - crossEntropyFromLogits(minus, 1)) / (2 * h);
      expect(grad[i]).toBeCloseTo(numeric, 6);
    });
    expect(loss).toBeGreaterThan(0);
  });

  it('validates indices', () => {
    expect(oneHot(1, 3)).toEqual([0, 1, 0]);
    expect(() => oneHot(3, 3)).toThrow(RangeError);
    expect(() => crossEntropyFromLogits([1, 2], 2)).toThrow(RangeError);
  });
});

describe('information measures', () => {
  it('computes entropy and KL divergence', () => {
    expect(entropy([0.5, 0.5])).toBeCloseTo(Math.log(2));
    expect(entropy([1, 0])).toBe(0);
    expect(klDivergence([0.5, 0.5], [0.5, 0.5])).toBe(0);
    expect(klDivergence([1, 0], [0, 1])).toBe(Infinity);
    expect(() => klDivergence([1], [0.5, 0.5])).toThrow(RangeError);
  });

  it('scores argmax accuracy', () => {
    expect(accuracyFromScores([[0, 1], [2, 1]], [1, 1])).toBe(0.5);
    expect(Number.isNaN(accuracyFromScores([], []))).toBe(true);
  });
});

describe('activations', () => {
  it('matches finite-difference derivatives', () => {
    const h = 1e-6;
    for (const name of ACTIVATIONS) {
      for (const x of [-1.3, -0.2, 0.4, 2.1]) {
        const numeric = (activate(name, x + h) - activate(name, x - h)) / (2 * h);
        expect(activationDerivative(name, x, activate(name, x))).toBeCloseTo(numeric, 5);
      }
    }
  });

  it('keeps sigmoid stable at the extremes', () => {
    expect(sigmoid(1000)).toBe(1);
    expect(sigmoid(-1000)).toBe(0);
    expect(sigmoid(0)).toBe(0.5);
  });
});
