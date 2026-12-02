import { describe, expect, it } from 'vitest';
import {
  KNAPSACK_PRESETS,
  bruteForceKnapsack,
  fractionalBound,
  greedyByRatio,
  randomKnapsack,
  solveKnapsackDp,
  validateKnapsack,
} from '@/src/simulations/optimization/knapsack';
import { createRng } from '@/src/simulations/optimization/rng';

describe('0/1 knapsack DP', () => {
  it('finds the known optimum of the presets (checked by brute force)', () => {
    const expected: Record<string, number> = { classic: 9, 'greedy-trap': 10, 'five-items': 15 };
    for (const preset of KNAPSACK_PRESETS) {
      const dp = solveKnapsackDp(preset.instance);
      expect(dp.optimum).toBe(expected[preset.id]);
      expect(dp.optimum).toBe(bruteForceKnapsack(preset.instance));
    }
  });

  it('backtracks to a feasible item set whose value is the optimum', () => {
    const { instance } = KNAPSACK_PRESETS[0];
    const dp = solveKnapsackDp(instance);
    expect(dp.chosen).toEqual([1, 2]);
    expect(dp.totalWeight).toBeLessThanOrEqual(instance.capacity);
    expect(dp.chosen.reduce((s, k) => s + instance.items[k].value, 0)).toBe(dp.optimum);
    expect(dp.backtrack).toHaveLength(instance.items.length);
  });

  it('records one step per cell in row-major order with the recurrence values', () => {
    const { instance } = KNAPSACK_PRESETS[0];
    const dp = solveKnapsackDp(instance);
    expect(dp.steps).toHaveLength(instance.items.length * (instance.capacity + 1));
    expect(dp.steps[0]).toMatchObject({ i: 1, w: 0, take: null, value: 0, choice: 'skip' });
    for (const s of dp.steps) {
      expect(s.value).toBe(Math.max(s.skip, s.take ?? -Infinity));
      expect(dp.table[s.i][s.w]).toBe(s.value);
    }
  });

  it('matches brute force and satisfies greedy <= DP <= fractional bound on random instances', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const rng = createRng(seed);
      const instance = randomKnapsack(rng, rng.int(1, 10), rng.int(0, 30));
      const dp = solveKnapsackDp(instance);
      const greedy = greedyByRatio(instance);
      const frac = fractionalBound(instance);
      expect(dp.optimum).toBe(bruteForceKnapsack(instance));
      expect(greedy.weight).toBeLessThanOrEqual(instance.capacity);
      expect(greedy.value).toBeLessThanOrEqual(dp.optimum);
      expect(frac.bound).toBeGreaterThanOrEqual(dp.optimum - 1e-9);
    }
  });

  it('shows the greedy gap on the greedy-trap preset', () => {
    const { instance } = KNAPSACK_PRESETS[1];
    expect(greedyByRatio(instance)).toMatchObject({ value: 7, chosen: [0] });
    const frac = fractionalBound(instance);
    expect(frac.bound).toBeCloseTo(7 + (4 / 5) * 5);
    expect(frac.splitItem).toBe(1);
  });

  it('handles empty instances and zero capacity', () => {
    expect(solveKnapsackDp({ items: [], capacity: 5 }).optimum).toBe(0);
    const zero = { items: [{ name: 'A', weight: 1, value: 3 }], capacity: 0 };
    expect(solveKnapsackDp(zero).optimum).toBe(0);
    expect(fractionalBound(zero).bound).toBe(0);
  });

  it('rejects invalid input with messages instead of throwing', () => {
    expect(validateKnapsack(KNAPSACK_PRESETS[0].instance)).toEqual([]);
    const errors = validateKnapsack({ capacity: 99, items: [{ name: 'X', weight: 0, value: -1 }, { name: 'Y', weight: 2.5, value: 1 }] });
    expect(errors.length).toBe(4);
    expect(errors.join(' ')).toMatch(/Capacity/);
  });
});
