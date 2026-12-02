/**
 * 0/1 knapsack: bottom-up dynamic programming with a cell-by-cell trace,
 * backtracking, greedy-by-ratio and the fractional (LP relaxation) bound.
 *
 * Pure and deterministic: no React, no DOM, no Math.random.
 */
import type { Rng } from '../rng';

export interface KnapsackItem {
  /** Short label shown in tables ("A", "Tent", ...). */
  name: string;
  /** Positive integer weight. */
  weight: number;
  /** Non-negative value. */
  value: number;
}

export interface KnapsackInstance {
  items: KnapsackItem[];
  /** Non-negative integer capacity. */
  capacity: number;
}

export const KNAPSACK_LIMITS = { maxItems: 12, maxCapacity: 40, maxWeight: 40, maxValue: 999 } as const;

/** Validation messages (empty when the instance can be solved by the DP). */
export function validateKnapsack(instance: KnapsackInstance, limits = KNAPSACK_LIMITS): string[] {
  const errors: string[] = [];
  const { items, capacity } = instance;
  if (!Number.isInteger(capacity) || capacity < 0) errors.push('Capacity must be a whole number ≥ 0.');
  else if (capacity > limits.maxCapacity) errors.push(`Capacity must be at most ${limits.maxCapacity} so the table stays readable.`);
  if (items.length > limits.maxItems) errors.push(`Use at most ${limits.maxItems} items.`);
  items.forEach((item, i) => {
    const label = item.name || `#${i + 1}`;
    if (!Number.isInteger(item.weight) || item.weight < 1) errors.push(`Item ${label}: weight must be a whole number ≥ 1.`);
    else if (item.weight > limits.maxWeight) errors.push(`Item ${label}: weight must be at most ${limits.maxWeight}.`);
    if (!Number.isFinite(item.value) || item.value < 0) errors.push(`Item ${label}: value must be a number ≥ 0.`);
    else if (item.value > limits.maxValue) errors.push(`Item ${label}: value must be at most ${limits.maxValue}.`);
  });
  return errors;
}

/** One DP cell evaluation: V[i][w] for items 1..i and capacity w. */
export interface DpCellStep {
  /** Item row (1-based; row 0 is the all-zero base row). */
  i: number;
  /** Capacity column 0..W. */
  w: number;
  /** V[i-1][w]: value without item i. */
  skip: number;
  /** V[i-1][w - w_i] + v_i, or null when item i does not fit. */
  take: number | null;
  /** max(skip, take). */
  value: number;
  /** Which branch produced the value (ties favour 'skip'). */
  choice: 'skip' | 'take';
}

export interface KnapsackDpResult {
  /** (n+1) x (W+1) table, fully filled. */
  table: number[][];
  /** Cell evaluations in fill order (row-major, rows 1..n). */
  steps: DpCellStep[];
  optimum: number;
  /** Indices of chosen items (ascending). */
  chosen: number[];
  /** Cells visited by the backtrack, from (n, W) upward. */
  backtrack: Array<{ i: number; w: number; took: boolean }>;
  totalWeight: number;
}

/** Bottom-up DP. Assumes a valid instance (see `validateKnapsack`). */
export function solveKnapsackDp(instance: KnapsackInstance): KnapsackDpResult {
  const { items, capacity } = instance;
  const n = items.length;
  const W = capacity;
  const table: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(W + 1).fill(0));
  const steps: DpCellStep[] = [];
  for (let i = 1; i <= n; i += 1) {
    const item = items[i - 1];
    for (let w = 0; w <= W; w += 1) {
      const skip = table[i - 1][w];
      const take = item.weight <= w ? table[i - 1][w - item.weight] + item.value : null;
      const choice = take !== null && take > skip ? 'take' : 'skip';
      const value = choice === 'take' ? (take as number) : skip;
      table[i][w] = value;
      steps.push({ i, w, skip, take, value, choice });
    }
  }
  const chosen: number[] = [];
  const backtrack: KnapsackDpResult['backtrack'] = [];
  let w = W;
  for (let i = n; i >= 1; i -= 1) {
    const took = table[i][w] !== table[i - 1][w];
    backtrack.push({ i, w, took });
    if (took) {
      chosen.push(i - 1);
      w -= items[i - 1].weight;
    }
  }
  chosen.reverse();
  return {
    table,
    steps,
    optimum: table[n][W],
    chosen,
    backtrack,
    totalWeight: chosen.reduce((s, k) => s + items[k].weight, 0),
  };
}

/** Item indices sorted by value/weight ratio, descending (stable on ties). */
export function ratioOrder(items: readonly KnapsackItem[]): number[] {
  return items
    .map((_, k) => k)
    .sort((a, b) => items[b].value / items[b].weight - items[a].value / items[a].weight || a - b);
}

export interface GreedyResult {
  chosen: number[];
  value: number;
  weight: number;
}

/** Greedy by ratio: take each item (best ratio first) if it still fits. Not optimal in general. */
export function greedyByRatio(instance: KnapsackInstance): GreedyResult {
  let weight = 0;
  let value = 0;
  const chosen: number[] = [];
  for (const k of ratioOrder(instance.items)) {
    const item = instance.items[k];
    if (weight + item.weight <= instance.capacity) {
      weight += item.weight;
      value += item.value;
      chosen.push(k);
    }
  }
  chosen.sort((a, b) => a - b);
  return { chosen, value, weight };
}

export interface FractionalResult {
  /** Fraction in [0, 1] taken of each item (index-aligned with items). */
  fractions: number[];
  /** Optimal value of the LP relaxation: an upper bound on the 0/1 optimum. */
  bound: number;
  /** Index of the single fractional (split) item, if any. */
  splitItem: number | null;
}

/** Fractional knapsack (Dantzig's bound): greedy by ratio, splitting the first item that does not fit. */
export function fractionalBound(instance: KnapsackInstance): FractionalResult {
  const fractions = new Array<number>(instance.items.length).fill(0);
  let room = instance.capacity;
  let bound = 0;
  let splitItem: number | null = null;
  for (const k of ratioOrder(instance.items)) {
    if (room <= 0) break;
    const item = instance.items[k];
    if (item.weight <= room) {
      fractions[k] = 1;
      room -= item.weight;
      bound += item.value;
    } else {
      const f = room / item.weight;
      fractions[k] = f;
      bound += f * item.value;
      splitItem = k;
      room = 0;
    }
  }
  return { fractions, bound, splitItem };
}

/** Exhaustive optimum (2^n subsets); for tests and tiny instances only. */
export function bruteForceKnapsack(instance: KnapsackInstance): number {
  const n = instance.items.length;
  let best = 0;
  for (let mask = 0; mask < 1 << n; mask += 1) {
    let w = 0;
    let v = 0;
    for (let k = 0; k < n; k += 1) {
      if (mask & (1 << k)) {
        w += instance.items[k].weight;
        v += instance.items[k].value;
      }
    }
    if (w <= instance.capacity && v > best) best = v;
  }
  return best;
}

/** Seeded random instance with integer weights/values. */
export function randomKnapsack(rng: Rng, n = 6, capacity = 15): KnapsackInstance {
  const items = Array.from({ length: n }, (_, k) => ({
    name: String.fromCharCode(65 + k),
    weight: rng.int(1, Math.max(2, Math.round(capacity / 2))),
    value: rng.int(1, 30),
  }));
  return { items, capacity };
}

export interface KnapsackPreset {
  id: string;
  label: string;
  description: string;
  instance: KnapsackInstance;
}

/**
 * Toy instances. Optima are asserted against brute force in tests:
 * - classic: optimum 9 (B + C), greedy gets 8.
 * - greedy-trap: optimum 10 (B + C), greedy takes A first and gets 7.
 * - textbook-5: optimum 15.
 */
export const KNAPSACK_PRESETS: readonly KnapsackPreset[] = [
  {
    id: 'classic',
    label: 'Small (4 items, W = 7)',
    description: 'Four items where greedy by ratio misses the optimum.',
    instance: {
      capacity: 7,
      items: [
        { name: 'A', weight: 1, value: 1 },
        { name: 'B', weight: 3, value: 4 },
        { name: 'C', weight: 4, value: 5 },
        { name: 'D', weight: 5, value: 7 },
      ],
    },
  },
  {
    id: 'greedy-trap',
    label: 'Greedy trap (3 items, W = 10)',
    description: 'A small high-ratio item blocks two larger items that fill the knapsack exactly.',
    instance: {
      capacity: 10,
      items: [
        { name: 'A', weight: 6, value: 7 },
        { name: 'B', weight: 5, value: 5 },
        { name: 'C', weight: 5, value: 5 },
      ],
    },
  },
  {
    id: 'five-items',
    label: 'Five items (W = 15)',
    description: 'Five items with mixed ratios.',
    instance: {
      capacity: 15,
      items: [
        { name: 'A', weight: 12, value: 4 },
        { name: 'B', weight: 2, value: 2 },
        { name: 'C', weight: 1, value: 1 },
        { name: 'D', weight: 1, value: 2 },
        { name: 'E', weight: 4, value: 10 },
      ],
    },
  },
];
