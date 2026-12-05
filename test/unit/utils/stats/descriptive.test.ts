import { describe as suite, expect, it } from 'vitest';
import {
  describe,
  extent,
  finiteValues,
  interquartileRange,
  kurtosis,
  mean,
  median,
  quantile,
  skewness,
  sortAscending,
  standardDeviation,
  sum,
  variance,
} from '@/src/utils/stats';
import { IRIS } from '@/src/utils/stats/datasets/iris';

// Reference values computed with NumPy 1.26.4 / SciPy 1.15.3 (scipy.stats.skew,
// scipy.stats.kurtosis, np.percentile with the default linear method).
const A = [2, 8, 0, 4, 1, 9, 9, 0];

suite('descriptive statistics', () => {
  it('computes mean and variance (sample and population)', () => {
    expect(mean(A)).toBe(4.125);
    expect(variance(A)).toBeCloseTo(15.839285714285714, 12);
    expect(variance(A, 0)).toBeCloseTo(13.859375, 12);
    expect(standardDeviation(A)).toBeCloseTo(Math.sqrt(15.839285714285714), 12);
  });

  it('matches SciPy skewness and excess kurtosis, biased and bias-corrected', () => {
    expect(skewness(A, { bias: true })).toBeCloseTo(0.2650554122698573, 12);
    expect(skewness(A)).toBeCloseTo(0.3305821804079746, 12);
    expect(kurtosis(A, { bias: true })).toBeCloseTo(-1.6660010752838508, 12);
    expect(kurtosis(A)).toBeCloseTo(-2.098602258096087, 12);
  });

  it('computes type-7 quantiles like np.percentile', () => {
    expect([0.1, 0.25, 0.5, 0.75, 0.9].map((p) => quantile(A, p))).toEqual([0, 0.75, 3, 8.25, 9]);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(interquartileRange(A)).toBe(7.5);
    expect(quantile([5], 0.3)).toBe(5);
    expect(quantile(A, 1.5)).toBeNaN();
  });

  it('describes the Iris sepal length column', () => {
    const d = describe(IRIS.map((r) => r.sepalLength));
    expect(d.count).toBe(150);
    expect(d.missing).toBe(0);
    expect(d.mean).toBeCloseTo(5.843333333333334, 12);
    expect(d.std).toBeCloseTo(0.828066127977863, 12);
    expect([d.q1, d.median, d.q3]).toEqual([5.1, 5.8, 6.4]);
    expect(d.skewness).toBeCloseTo(0.3149109566369729, 10);
    expect(d.kurtosis).toBeCloseTo(-0.5520640413156395, 10);
    expect(d.iqr).toBeCloseTo(1.3, 12);
  });

  it('drops missing values and reports them', () => {
    const d = describe([1, null, 2, undefined, Number.NaN, 3, Infinity]);
    expect(d.count).toBe(3);
    expect(d.missing).toBe(4);
    expect(d.mean).toBe(2);
    expect(finiteValues([1, null, -Infinity, 2])).toEqual([1, 2]);
  });

  it('returns NaN rather than throwing for too few observations', () => {
    expect(mean([])).toBeNaN();
    expect(variance([1])).toBeNaN();
    expect(skewness([1, 2])).toBeNaN();
    expect(kurtosis([1, 2, 3])).toBeNaN();
    expect(skewness([4, 4, 4, 4])).toBeNaN();
    expect(extent([])).toEqual([NaN, NaN]);
    const d = describe([]);
    expect(d.count).toBe(0);
    expect(d.mean).toBeNaN();
    expect(d.min).toBeNaN();
  });

  it('sums accurately and sorts numerically without mutating input', () => {
    expect(sum([1e16, 1, -1e16])).toBe(1);
    const input = [10, 9, 100, 1];
    expect(sortAscending(input)).toEqual([1, 9, 10, 100]);
    expect(input).toEqual([10, 9, 100, 1]);
    expect(extent(input)).toEqual([1, 100]);
  });

  it('is numerically stable for large offsets', () => {
    const shifted = [1e9 + 4, 1e9 + 7, 1e9 + 13, 1e9 + 16];
    expect(variance(shifted)).toBeCloseTo(30, 6);
  });
});
