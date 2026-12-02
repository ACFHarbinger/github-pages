import { describe, expect, it } from 'vitest';
import { cosineSimilarity, symmetricEigen } from '../../../../src/simulations/three/linalg';

function multiply(m: number[][], v: number[]): number[] {
  return m.map((row) => row.reduce((s, x, j) => s + x * v[j], 0));
}

describe('symmetricEigen', () => {
  it('diagonalises a symmetric matrix (A v = lambda v) with unit vectors', () => {
    const a = [
      [4, 1, 2],
      [1, 3, 0],
      [2, 0, 5],
    ];
    const { values, vectors } = symmetricEigen(a);
    expect(values[0]).toBeGreaterThanOrEqual(values[1]);
    expect(values[1]).toBeGreaterThanOrEqual(values[2]);
    expect(values.reduce((s, v) => s + v, 0)).toBeCloseTo(12, 8); // trace
    values.forEach((lambda, i) => {
      const av = multiply(a, vectors[i]);
      av.forEach((x, k) => expect(x).toBeCloseTo(lambda * vectors[i][k], 8));
      expect(Math.hypot(...vectors[i])).toBeCloseTo(1, 10);
    });
  });

  it('supports ascending and magnitude ordering and fixes eigenvector signs', () => {
    const a = [
      [-5, 0],
      [0, 2],
    ];
    expect(symmetricEigen(a, { order: 'asc' }).values).toEqual([-5, 2]);
    expect(symmetricEigen(a, { order: 'abs-desc' }).values).toEqual([-5, 2]);
    expect(symmetricEigen(a).values).toEqual([2, -5]);
    for (const v of symmetricEigen(a).vectors) expect(Math.max(...v)).toBeGreaterThan(0);
  });

  it('handles empty input and rejects non-square matrices', () => {
    expect(symmetricEigen([])).toEqual({ values: [], vectors: [] });
    expect(() => symmetricEigen([[1, 2]])).toThrow(/square/);
  });
});

describe('cosineSimilarity', () => {
  it('is 1 for parallel, -1 for opposite and 0 for orthogonal or zero vectors', () => {
    expect(cosineSimilarity([1, 2], [2, 4])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [-3, 0])).toBeCloseTo(-1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
  });
});
