import { describe, expect, it } from 'vitest';
import { createRng, hashString, mulberry32, toSeed } from '../../../../src/simulations/three/rng';

describe('seeded rng', () => {
  it('reproduces the same sequence for the same seed', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const seqA = Array.from({ length: 5 }, () => a());
    const seqB = Array.from({ length: 5 }, () => b());
    expect(seqA).toEqual(seqB);
    expect(seqA.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(mulberry32(43)()).not.toBe(seqA[0]);
  });

  it('accepts string seeds via FNV-1a and normalizes numeric seeds', () => {
    expect(createRng('abc').seed).toBe(hashString('abc'));
    expect(toSeed(Number.NaN)).toBe(0);
    expect(toSeed(-1)).toBe(4294967295);
  });

  it('keeps helper outputs in range', () => {
    const rng = createRng(7);
    for (let i = 0; i < 200; i += 1) {
      const k = rng.int(5);
      expect(Number.isInteger(k) && k >= 0 && k < 5).toBe(true);
      const [x, y, z] = rng.onSphere();
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 9);
      expect(Math.hypot(...rng.inBall())).toBeLessThanOrEqual(1 + 1e-12);
    }
    expect(() => rng.pick([])).toThrow();
    const items = [1, 2, 3, 4, 5];
    const shuffled = rng.shuffle(items);
    expect(shuffled.slice().sort()).toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5]);
  });

  it('produces roughly standard normal samples', () => {
    const rng = createRng(3);
    const n = 4000;
    const xs = Array.from({ length: n }, () => rng.normal());
    const mean = xs.reduce((s, x) => s + x, 0) / n;
    const variance = xs.reduce((s, x) => s + (x - mean) ** 2, 0) / n;
    expect(Math.abs(mean)).toBeLessThan(0.08);
    expect(Math.abs(variance - 1)).toBeLessThan(0.1);
  });
});
