// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  applyGradients,
  cloneMLP,
  createMLP,
  evaluate,
  flattenGradients,
  flattenParameters,
  forward,
  inputGradient,
  lossAndGradients,
  parameterCount,
  predictClass,
  predictProba,
  scaleGradients,
  trainEpoch,
  trainStep,
  unflattenParameters,
  type MLP,
} from '@/src/simulations/ml/mlp';
import { makeDataset2D } from '@/src/simulations/ml/datasets';
import { createRng } from '@/src/simulations/ml/rng';
import type { Activation } from '@/src/simulations/ml/nn';

const X = [
  [0.2, -0.4],
  [-0.7, 0.1],
  [0.5, 0.9],
];
const Y = [0, 2, 1];

function numericParamGrad(mlp: MLP, l2: number): number[] {
  const flat = flattenParameters(mlp);
  const h = 1e-5;
  return flat.map((_, i) => {
    const plus = flat.slice();
    const minus = flat.slice();
    plus[i] += h;
    minus[i] -= h;
    const lp = lossAndGradients(unflattenParameters(mlp, plus), X, Y, { l2 }).loss;
    const lm = lossAndGradients(unflattenParameters(mlp, minus), X, Y, { l2 }).loss;
    return (lp - lm) / (2 * h);
  });
}

describe('createMLP', () => {
  it('builds the requested shapes reproducibly', () => {
    const a = createMLP({ sizes: [2, 5, 3], seed: 4 });
    expect(a.layers.map((l) => [l.weights.length, l.weights[0].length, l.bias.length])).toEqual([
      [5, 2, 5],
      [3, 5, 3],
    ]);
    expect(parameterCount(a)).toBe(5 * 2 + 5 + 3 * 5 + 3);
    expect(createMLP({ sizes: [2, 5, 3], seed: 4 })).toEqual(a);
    expect(createMLP({ sizes: [2, 5, 3], seed: 5 })).not.toEqual(a);
  });

  it('rejects invalid sizes', () => {
    expect(() => createMLP({ sizes: [2] })).toThrow(RangeError);
    expect(() => createMLP({ sizes: [2, 0, 1] })).toThrow(RangeError);
  });
});

describe('forward / backward', () => {
  it('caches activations and outputs a distribution', () => {
    const mlp = createMLP({ sizes: [2, 4, 3], seed: 1 });
    const cache = forward(mlp, [0.1, 0.2]);
    expect(cache.activations).toHaveLength(3);
    expect(cache.preActivations).toHaveLength(2);
    expect(cache.logits).toHaveLength(3);
    const p = predictProba(mlp, [0.1, 0.2]);
    expect(p.reduce((s, x) => s + x, 0)).toBeCloseTo(1);
    expect(() => forward(mlp, [1, 2, 3])).toThrow(RangeError);
  });

  it.each<[Activation, number]>([
    ['tanh', 0],
    ['sigmoid', 0],
    ['leakyRelu', 0.01],
    ['relu', 0.05],
  ])('matches finite differences for parameter gradients (%s, l2=%s)', (activation, l2) => {
    const base = createMLP({ sizes: [2, 4, 3, 3], activation, seed: 3, init: activation.includes('elu') ? 'he' : 'xavier' });
    // Offset the zero-initialised biases so no pre-activation sits exactly on the ReLU kink at 0,
    // where the one-sided derivative and the central difference legitimately disagree.
    const mlp: MLP = { ...base, layers: base.layers.map((l, i) => ({ ...l, bias: l.bias.map((_, j) => 0.07 * (i + 1) + 0.03 * j) })) };
    const analytic = flattenGradients(lossAndGradients(mlp, X, Y, { l2 }).gradients);
    const numeric = numericParamGrad(mlp, l2);
    analytic.forEach((g, i) => expect(g).toBeCloseTo(numeric[i], 5));
  });

  it('matches finite differences for the input gradient', () => {
    const mlp = createMLP({ sizes: [2, 6, 2], seed: 8 });
    const x = [0.3, -0.6];
    const { gradient, loss } = inputGradient(mlp, x, 1);
    const h = 1e-6;
    x.forEach((_, i) => {
      const plus = x.slice();
      const minus = x.slice();
      plus[i] += h;
      minus[i] -= h;
      const numeric = (inputGradient(mlp, plus, 1).loss - inputGradient(mlp, minus, 1).loss) / (2 * h);
      expect(gradient[i]).toBeCloseTo(numeric, 6);
    });
    expect(loss).toBeGreaterThan(0);
  });

  it('round-trips flat parameters and never mutates during training', () => {
    const mlp = createMLP({ sizes: [2, 3, 2], seed: 2 });
    const snapshot = cloneMLP(mlp);
    expect(unflattenParameters(mlp, flattenParameters(mlp))).toEqual(mlp);
    expect(() => unflattenParameters(mlp, [1, 2])).toThrow(RangeError);
    const { gradients } = lossAndGradients(mlp, X.slice(0, 2), [0, 1]);
    applyGradients(mlp, gradients, 0.5);
    trainStep(mlp, X.slice(0, 2), [0, 1], { learningRate: 0.5 });
    expect(mlp).toEqual(snapshot);
    expect(flattenGradients(scaleGradients(gradients, 2))).toEqual(flattenGradients(gradients).map((g) => g * 2));
  });

  it('rejects empty and mismatched batches', () => {
    const mlp = createMLP({ sizes: [2, 2] });
    expect(() => lossAndGradients(mlp, [], [])).toThrow(RangeError);
    expect(() => lossAndGradients(mlp, X, [0])).toThrow(RangeError);
    expect(Number.isNaN(evaluate(mlp, [], []).loss)).toBe(true);
  });
});

describe('training', () => {
  it('learns XOR with mini-batch SGD, deterministically', () => {
    const data = makeDataset2D('xor', { n: 120, seed: 3 });
    const run = () => {
      let mlp = createMLP({ sizes: [2, 8, 2], activation: 'tanh', seed: 1 });
      const rng = createRng(2);
      for (let epoch = 0; epoch < 150; epoch += 1) {
        mlp = trainEpoch(mlp, data.points, data.labels, { learningRate: 0.3, batchSize: 16, rng }).mlp;
      }
      return mlp;
    };
    const mlp = run();
    const { accuracy, loss } = evaluate(mlp, data.points, data.labels);
    expect(accuracy).toBeGreaterThan(0.95);
    expect(loss).toBeLessThan(0.3);
    expect(run()).toEqual(mlp);
    expect(predictClass(mlp, [0.7, 0.7])).toBe(0);
    expect(predictClass(mlp, [-0.7, 0.7])).toBe(1);
  });

  it('decreases the full-batch loss on moons', () => {
    const data = makeDataset2D('moons', { n: 100, seed: 1 });
    let mlp = createMLP({ sizes: [2, 10, 2], seed: 9 });
    const first = trainStep(mlp, data.points, data.labels, { learningRate: 0.5 });
    mlp = first.mlp;
    let last = first;
    for (let i = 0; i < 100; i += 1) {
      last = trainStep(mlp, data.points, data.labels, { learningRate: 0.5 });
      mlp = last.mlp;
    }
    expect(last.loss).toBeLessThan(first.loss);
  });
});
