import { describe, expect, it } from 'vitest';
import { boxPlotStats, minMaxScale, mulberry32, normalSamples, sampleIndices, shuffled } from '@/src/utils/stats';
import { mean, standardDeviation } from '@/src/utils/stats';

describe('box-plot statistics', () => {
  it('computes Tukey whiskers and outliers with type-7 quartiles (NumPy reference)', () => {
    const s = boxPlotStats([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 30, -15]);
    expect(s.q1).toBe(2.75);
    expect(s.median).toBe(5.5);
    expect(s.q3).toBe(8.25);
    expect(s.lowerWhisker).toBe(1);
    expect(s.upperWhisker).toBe(10);
    expect(s.outliers).toEqual([-15, 30]);
    expect(s.min).toBe(-15);
    expect(s.max).toBe(30);
  });

  it('handles empty and missing input', () => {
    const s = boxPlotStats([null, undefined, NaN]);
    expect(s.n).toBe(0);
    expect(s.missing).toBe(3);
    expect(s.median).toBeNaN();
    expect(s.outliers).toEqual([]);
  });
});

describe('seeded randomness', () => {
  it('is deterministic per seed and in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const xs = Array.from({ length: 1000 }, () => a());
    expect(xs).toEqual(Array.from({ length: 1000 }, () => b()));
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it('draws approximately normal samples', () => {
    const xs = normalSamples(mulberry32(7), 20_000, 3, 2);
    expect(mean(xs)).toBeCloseTo(3, 1);
    expect(standardDeviation(xs)).toBeCloseTo(2, 1);
  });

  it('shuffles copies and samples sorted index subsets deterministically', () => {
    const items = [1, 2, 3, 4, 5];
    const s = shuffled(mulberry32(3), items);
    expect([...s].sort()).toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5]);
    const idx = sampleIndices(100, 10, 9);
    expect(idx).toEqual(sampleIndices(100, 10, 9));
    expect(idx).toHaveLength(10);
    expect([...idx].sort((p, q) => p - q)).toEqual(idx);
    expect(sampleIndices(3, 10)).toEqual([0, 1, 2]);
  });

  it('min-max scales', () => {
    expect(minMaxScale([2, 4, 6])).toEqual([0, 0.5, 1]);
    expect(minMaxScale([1, 1])).toEqual([0, 0]);
  });
});
