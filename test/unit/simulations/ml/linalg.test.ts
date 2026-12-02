// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  add,
  allClose,
  argmax,
  argmin,
  axpyInPlace,
  clampVec,
  cosineSimilarity,
  dot,
  flatten,
  identity,
  linspace,
  matExtent,
  matMul,
  matTVec,
  matVec,
  mean,
  norm2,
  normInf,
  normalize,
  outer,
  randomMatrix,
  reshape,
  sign,
  sub,
  transpose,
  variance,
  zeros,
} from '@/src/simulations/ml/linalg';
import { createRng } from '@/src/simulations/ml/rng';

describe('vector ops', () => {
  it('computes basic arithmetic and reductions', () => {
    expect(add([1, 2], [3, 4])).toEqual([4, 6]);
    expect(sub([1, 2], [3, 4])).toEqual([-2, -2]);
    expect(dot([1, 2, 3], [4, 5, 6])).toBe(32);
    expect(norm2([3, 4])).toBe(5);
    expect(normInf([1, -7, 3])).toBe(7);
    expect(mean([1, 2, 3])).toBe(2);
    expect(variance([1, 2, 3])).toBeCloseTo(2 / 3);
    expect(Number.isNaN(mean([]))).toBe(true);
  });

  it('handles direction helpers and edge cases', () => {
    expect(normalize([0, 0])).toEqual([0, 0]);
    expect(norm2(normalize([2, 2]))).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
    expect(cosineSimilarity([1, 1], [2, 2])).toBeCloseTo(1);
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
    expect(sign([-2, 0, 3])).toEqual([-1, 0, 1]);
    expect(clampVec([-2, 0.5, 3], 0, 1)).toEqual([0, 0.5, 1]);
    expect(clampVec([5, 5], [0, 6], [4, 9])).toEqual([4, 6]);
    expect(argmax([1, 9, 9, 2])).toBe(1);
    expect(argmin([3, -1, 2])).toBe(1);
    expect(argmax([])).toBe(-1);
  });

  it('mutates only in the InPlace variant', () => {
    const a = [1, 1];
    const out = axpyInPlace(a, 2, [1, 2]);
    expect(out).toBe(a);
    expect(a).toEqual([3, 5]);
  });

  it('throws on shape mismatches', () => {
    expect(() => add([1], [1, 2])).toThrow(RangeError);
    expect(() => dot([1, 2], [1])).toThrow(/length 2 vs 1/);
  });

  it('builds inclusive linspaces', () => {
    expect(linspace(0, 1, 5)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(linspace(2, 3, 1)).toEqual([2]);
    expect(linspace(0, 1, 0)).toEqual([]);
  });
});

describe('matrix ops', () => {
  const A = [
    [1, 2, 3],
    [4, 5, 6],
  ];

  it('multiplies consistently with transpose identities', () => {
    expect(matVec(A, [1, 0, -1])).toEqual([-2, -2]);
    expect(matTVec(A, [1, 1])).toEqual(matVec(transpose(A), [1, 1]));
    expect(matMul(A, identity(3))).toEqual(A);
    expect(matMul(A, transpose(A))).toEqual([
      [14, 32],
      [32, 77],
    ]);
    expect(() => matMul(A, A)).toThrow(RangeError);
    expect(() => matVec(A, [1, 2])).toThrow(RangeError);
  });

  it('builds outer products, flattens and reshapes', () => {
    expect(outer([1, 2], [3, 4])).toEqual([
      [3, 4],
      [6, 8],
    ]);
    expect(reshape(flatten(A), 2, 3)).toEqual(A);
    expect(() => reshape([1, 2, 3], 2, 2)).toThrow(RangeError);
    expect(matExtent(A)).toEqual([1, 6]);
    expect(matExtent([]).every(Number.isNaN)).toBe(true);
  });

  it('draws reproducible random matrices', () => {
    const m1 = randomMatrix(3, 4, createRng(2));
    const m2 = randomMatrix(3, 4, createRng(2));
    expect(m1).toEqual(m2);
    expect(m1).toHaveLength(3);
    expect(m1[0]).toHaveLength(4);
  });

  it('compares with tolerance', () => {
    expect(allClose([1, 2], [1 + 1e-12, 2])).toBe(true);
    expect(allClose([1, 2], [1.1, 2], 0.01)).toBe(false);
    expect(allClose([1], [1, 2])).toBe(false);
    expect(zeros(3)).toEqual([0, 0, 0]);
  });
});
