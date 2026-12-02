import { describe, expect, it } from 'vitest';
import { createRng, hashString } from '@/src/simulations/optimization/rng';
import { approxEqual, cleanZero, formatFraction, formatNumber, toFraction } from '@/src/simulations/optimization/format';
import { dot, matVec, solveLinearSystem, transpose } from '@/src/simulations/optimization/linalg';

describe('createRng', () => {
  it('is deterministic per seed and differs across seeds', () => {
    const a = createRng(42);
    const b = createRng(42);
    const c = createRng(43);
    const seqA = Array.from({ length: 5 }, () => a.next());
    const seqB = Array.from({ length: 5 }, () => b.next());
    const seqC = Array.from({ length: 5 }, () => c.next());
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
    seqA.forEach((v) => {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    });
  });

  it('accepts string seeds via hashString', () => {
    expect(createRng('tsp').seed).toBe(hashString('tsp'));
    expect(createRng('tsp').next()).toBe(createRng('tsp').next());
  });

  it('int is inclusive and covers the range', () => {
    const rng = createRng(7);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i += 1) {
      const v = rng.int(1, 4);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(4);
      seen.add(v);
    }
    expect([...seen].sort()).toEqual([1, 2, 3, 4]);
  });

  it('shuffle is a permutation and does not mutate its input', () => {
    const items = [1, 2, 3, 4, 5, 6];
    const out = createRng(3).shuffle(items);
    expect(items).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...out].sort()).toEqual(items);
  });

  it('pick throws on empty arrays; fork is deterministic and independent', () => {
    const rng = createRng(1);
    expect(() => rng.pick([])).toThrow();
    expect(createRng(5).fork('a').next()).toBe(createRng(5).fork('a').next());
    expect(createRng(5).fork('a').next()).not.toBe(createRng(5).fork('b').next());
  });

  it('normal samples have roughly the requested moments', () => {
    const rng = createRng(11);
    const xs = Array.from({ length: 4000 }, () => rng.normal(2, 3));
    const mean = xs.reduce((s, v) => s + v, 0) / xs.length;
    const variance = xs.reduce((s, v) => s + (v - mean) ** 2, 0) / xs.length;
    expect(mean).toBeCloseTo(2, 0);
    expect(Math.sqrt(variance)).toBeGreaterThan(2.7);
    expect(Math.sqrt(variance)).toBeLessThan(3.3);
  });
});

describe('format helpers', () => {
  it('formatNumber trims zeros and avoids -0', () => {
    expect(formatNumber(1.5)).toBe('1.5');
    expect(formatNumber(2)).toBe('2');
    expect(formatNumber(-0.0000001)).toBe('0');
    expect(formatNumber(1 / 3)).toBe('0.333');
    expect(formatNumber(Infinity)).toBe('∞');
    expect(formatNumber(Number.NaN)).toBe('—');
  });

  it('toFraction / formatFraction find small rationals', () => {
    expect(toFraction(0.75)).toEqual({ numerator: 3, denominator: 4 });
    expect(toFraction(-1 / 3)).toEqual({ numerator: -1, denominator: 3 });
    expect(formatFraction(7 / 2)).toBe('7/2');
    expect(formatFraction(4)).toBe('4');
    expect(formatFraction(-2 / 3)).toBe('-2/3');
    expect(formatFraction(1e-13)).toBe('0');
    expect(formatFraction(Math.PI, 10)).toBe('3.142');
  });

  it('approxEqual and cleanZero', () => {
    expect(approxEqual(1, 1 + 1e-9)).toBe(true);
    expect(approxEqual(1, 1.01)).toBe(false);
    expect(Object.is(cleanZero(-0), 0)).toBe(true);
  });
});

describe('linalg', () => {
  it('solves a square system with pivoting', () => {
    const x = solveLinearSystem([[0, 2], [3, 1]], [4, 5]);
    expect(x).not.toBeNull();
    expect(x![0]).toBeCloseTo(1);
    expect(x![1]).toBeCloseTo(2);
  });

  it('returns null for singular systems and handles empty ones', () => {
    expect(solveLinearSystem([[1, 2], [2, 4]], [1, 2])).toBeNull();
    expect(solveLinearSystem([], [])).toEqual([]);
  });

  it('transpose, matVec and dot', () => {
    expect(transpose([[1, 2, 3], [4, 5, 6]])).toEqual([[1, 4], [2, 5], [3, 6]]);
    expect(matVec([[1, 2], [3, 4]], [1, 1])).toEqual([3, 7]);
    expect(dot([1, 2], [3, 4])).toBe(11);
  });
});
