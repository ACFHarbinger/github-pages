import { describe, expect, it } from 'vitest';
import {
  correlationMatrix,
  correlationTest,
  covariance,
  pairwiseComplete,
  pearson,
  rank,
  spearman,
  StatsError,
} from '@/src/utils/stats';
import { IRIS } from '@/src/utils/stats/datasets/iris';

// References: scipy.stats.pearsonr / spearmanr / rankdata (SciPy 1.15.3).
const col = (k: 'sepalLength' | 'sepalWidth' | 'petalLength' | 'petalWidth') => IRIS.map((r) => r[k]);

describe('correlation', () => {
  it('matches SciPy Pearson and Spearman on Iris', () => {
    expect(pearson(col('sepalLength'), col('sepalWidth'))).toBeCloseTo(-0.11756978413300204, 12);
    expect(spearman(col('sepalLength'), col('sepalWidth'))).toBeCloseTo(-0.166777658283235, 12);
    expect(pearson(col('petalLength'), col('petalWidth'))).toBeCloseTo(0.9628654314027961, 12);
    expect(spearman(col('petalLength'), col('petalWidth'))).toBeCloseTo(0.9376668235763412, 12);
  });

  it('computes the two-sided p-value of r like scipy.stats.pearsonr', () => {
    const r = pearson(col('sepalLength'), col('sepalWidth'));
    const test = correlationTest(r, 150);
    expect(test.df).toBe(148);
    expect(test.pValue).toBeCloseTo(0.1518982607114476, 10);
    expect(correlationTest(1, 10).pValue).toBe(0);
    expect(correlationTest(0.5, 2).pValue).toBeNaN();
  });

  it('assigns average ranks to ties like scipy.stats.rankdata', () => {
    expect(rank([3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5])).toEqual([4.5, 1.5, 6, 1.5, 8, 11, 3, 10, 8, 4.5, 8]);
  });

  it('is exactly ±1 for monotone relationships and NaN for constant input', () => {
    const x = [1, 2, 3, 4, 5];
    expect(pearson(x, x.map((v) => 3 * v + 1))).toBeCloseTo(1, 15);
    expect(spearman(x, x.map((v) => -Math.exp(v)))).toBeCloseTo(-1, 15);
    expect(pearson(x, [2, 2, 2, 2, 2])).toBeNaN();
    expect(pearson([1], [2])).toBeNaN();
  });

  it('computes sample covariance', () => {
    expect(covariance([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(10 / 3, 12);
    expect(covariance([1, 2, 3, 4], [2, 4, 6, 8], 0)).toBeCloseTo(2.5, 12);
  });

  it('uses pairwise-complete observations and rejects mismatched lengths', () => {
    expect(pairwiseComplete([1, null, 3, 4], [1, 2, NaN, 8])).toEqual({ x: [1, 4], y: [1, 8] });
    expect(() => pearson([1, 2], [1])).toThrow(StatsError);
    const m = correlationMatrix([
      [1, 2, 3, null],
      [2, 4, 6, 8],
      [3, 1, 2, 0],
    ]);
    expect(m.n[0][1]).toBe(3);
    expect(m.n[1][2]).toBe(4);
    expect(m.r[0][1]).toBeCloseTo(1, 12);
    expect(m.r[1][0]).toBe(m.r[0][1]);
    expect(m.r[2][2]).toBeCloseTo(1, 12);
  });

  it('builds a symmetric Spearman matrix', () => {
    const m = correlationMatrix([col('sepalLength'), col('sepalWidth')], 'spearman');
    expect(m.method).toBe('spearman');
    expect(m.r[0][1]).toBeCloseTo(-0.166777658283235, 12);
  });
});
