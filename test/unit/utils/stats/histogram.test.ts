import { describe, expect, it } from 'vitest';
import { freedmanDiaconisBinWidth, histogram, sturgesBinCount } from '@/src/utils/stats';
import { IRIS } from '@/src/utils/stats/datasets/iris';

// Reference: np.histogram(iris petal length, bins=<rule>) with NumPy 1.26.4.
const petalLength = IRIS.map((r) => r.petalLength);

describe('histogram binning', () => {
  it('matches NumPy for the Freedman–Diaconis rule', () => {
    const h = histogram(petalLength, { method: 'freedman-diaconis' });
    expect(h.method).toBe('freedman-diaconis');
    expect(h.bins).toHaveLength(5);
    expect(h.bins.map((b) => b.count)).toEqual([50, 3, 34, 47, 16]);
    expect(h.bins[0].x0).toBe(1);
    expect(h.binWidth).toBeCloseTo(1.18, 12);
    expect(h.bins[h.bins.length - 1].x1).toBe(6.9);
  });

  it('matches NumPy for Sturges, Scott and square-root rules', () => {
    expect(histogram(petalLength, { method: 'sturges' }).bins.map((b) => b.count)).toEqual([44, 6, 0, 6, 17, 31, 21, 19, 6]);
    expect(histogram(petalLength, { method: 'scott' }).bins.map((b) => b.count)).toEqual([50, 0, 11, 43, 35, 11]);
    expect(histogram(petalLength, { method: 'sqrt' }).bins.map((b) => b.count)).toEqual([
      24, 26, 0, 0, 1, 6, 12, 21, 18, 17, 14, 7, 4,
    ]);
  });

  it('defaults to Freedman–Diaconis and normalizes fraction and density', () => {
    const h = histogram(petalLength);
    expect(h.method).toBe('freedman-diaconis');
    const fractions = h.bins.reduce((s, b) => s + b.fraction, 0);
    const area = h.bins.reduce((s, b) => s + b.density * (b.x1 - b.x0), 0);
    expect(fractions).toBeCloseTo(1, 12);
    expect(area).toBeCloseTo(1, 12);
    expect(h.bins.reduce((s, b) => s + b.count, 0)).toBe(150);
  });

  it('supports fixed counts, fixed widths, domains and the bin cap', () => {
    expect(histogram([0, 1, 2, 3, 4], { binCount: 2 }).bins.map((b) => b.count)).toEqual([2, 3]);
    const w = histogram([0, 0.5, 1, 1.5, 2], { binWidth: 0.5 });
    expect(w.method).toBe('fixed-width');
    expect(w.bins).toHaveLength(4);
    expect(w.bins.map((b) => b.count)).toEqual([1, 1, 1, 2]);
    const d = histogram([-5, 0, 1, 2, 50], { domain: [0, 2], binCount: 2 });
    expect(d.n).toBe(3);
    expect(histogram(petalLength, { binCount: 10_000, maxBins: 50 }).bins).toHaveLength(50);
  });

  it('falls back to Sturges when the IQR is zero', () => {
    const values = [1, 1, 1, 1, 1, 1, 1, 2, 9];
    expect(freedmanDiaconisBinWidth(values)).toBe(0);
    const h = histogram(values);
    expect(h.method).toBe('sturges');
    expect(h.bins).toHaveLength(sturgesBinCount(values.length));
  });

  it('handles empty, missing and constant inputs', () => {
    const empty = histogram([]);
    expect(empty.bins).toEqual([]);
    expect(empty.n).toBe(0);
    const withMissing = histogram([1, null, 2, undefined, NaN, 3]);
    expect(withMissing.n).toBe(3);
    expect(withMissing.missing).toBe(3);
    const constant = histogram([4, 4, 4]);
    expect(constant.domain).toEqual([3.5, 4.5]);
    expect(constant.bins.reduce((s, b) => s + b.count, 0)).toBe(3);
  });

  it('puts the maximum in the last bin (right edge inclusive)', () => {
    const h = histogram([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], { binCount: 5 });
    expect(h.bins.map((b) => b.count)).toEqual([2, 2, 2, 2, 3]);
  });
});
