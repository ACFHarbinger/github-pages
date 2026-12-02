// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createRng, hashString, mulberry32, mulberry32Step, toSeed } from '@/src/simulations/ml/rng';

describe('mulberry32', () => {
  it('is deterministic for a seed and differs across seeds', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const c = mulberry32(43);
    const seqA = Array.from({ length: 5 }, a);
    expect(Array.from({ length: 5 }, b)).toEqual(seqA);
    expect(Array.from({ length: 5 }, c)).not.toEqual(seqA);
  });

  it('matches the reference mulberry32 output for seed 0', () => {
    // First value of the canonical mulberry32 (Tommy Ettinger) for seed 0.
    expect(mulberry32Step(0).value).toBeCloseTo(0.26642920868471265, 15);
  });

  it('stays in [0, 1)', () => {
    const r = mulberry32(7);
    for (let i = 0; i < 10_000; i += 1) {
      const x = r();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('normalises seeds', () => {
    expect(toSeed(Number.NaN)).toBe(0);
    expect(toSeed(-1)).toBe(4294967295);
    expect(toSeed(3.9)).toBe(3);
  });
});

describe('createRng', () => {
  it('resumes exactly from getState()', () => {
    const rng = createRng(9);
    rng.next();
    rng.gaussian();
    const resumed = createRng(9, rng.getState());
    expect(Array.from({ length: 4 }, () => resumed.next())).toEqual(Array.from({ length: 4 }, () => rng.next()));
  });

  it('draws gaussians with roughly the requested moments', () => {
    const rng = createRng(1);
    const xs = Array.from({ length: 20_000 }, () => rng.gaussian(2, 3));
    const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
    const variance = xs.reduce((s, x) => s + (x - mean) ** 2, 0) / xs.length;
    expect(mean).toBeCloseTo(2, 1);
    expect(Math.sqrt(variance)).toBeCloseTo(3, 1);
    expect(xs.every(Number.isFinite)).toBe(true);
  });

  it('samples integers and categories in range', () => {
    const rng = createRng(3);
    const counts = [0, 0, 0];
    for (let i = 0; i < 3000; i += 1) counts[rng.categorical([1, 0, 3])] += 1;
    expect(counts[1]).toBe(0);
    expect(counts[2] / counts[0]).toBeGreaterThan(2);
    for (let i = 0; i < 500; i += 1) {
      const k = rng.intBetween(-2, 2);
      expect(k).toBeGreaterThanOrEqual(-2);
      expect(k).toBeLessThanOrEqual(2);
    }
  });

  it('shuffles without mutating and keeps every element', () => {
    const rng = createRng(5);
    const items = [1, 2, 3, 4, 5, 6];
    const shuffled = rng.shuffle(items);
    expect(items).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...shuffled].sort()).toEqual(items);
  });

  it('forks independent, reproducible children', () => {
    const childA = createRng(11).fork('a');
    const childA2 = createRng(11).fork('a');
    const childB = createRng(11).fork('b');
    expect(childA.next()).toBe(childA2.next());
    expect(createRng(11).fork('a').next()).not.toBe(childB.next());
  });

  it('rejects invalid arguments', () => {
    const rng = createRng(1);
    expect(() => rng.int(0)).toThrow(RangeError);
    expect(() => rng.choice([])).toThrow(RangeError);
    expect(() => rng.categorical([0, 0])).toThrow(RangeError);
    expect(() => rng.categorical([1, -1])).toThrow(RangeError);
  });

  it('hashes strings stably', () => {
    expect(hashString('')).toBe(0x811c9dc5);
    expect(hashString('moons')).toBe(hashString('moons'));
    expect(hashString('moons')).not.toBe(hashString('circles'));
  });
});
