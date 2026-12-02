import { describe, expect, it } from 'vitest';
import {
  annealingTrace,
  closedLength,
  distanceMatrix,
  nodesOf,
  orOptTrace,
  randomRoutingInstance,
  routeLoad,
  routeLength,
  solveCvrp,
  solveTsp,
  twoOptTrace,
} from '@/src/simulations/optimization/routing';
import type { RoutingInstance } from '@/src/simulations/optimization/routing';
import { createRng } from '@/src/simulations/optimization/rng';

const square: RoutingInstance = {
  depot: { x: 0, y: 0 },
  customers: [
    { x: 1, y: 1, demand: 1 },
    { x: 1, y: 0, demand: 1 },
    { x: 0, y: 1, demand: 1 },
  ],
  capacity: 10,
};

describe('tour lengths', () => {
  it('measures a unit square tour as 4 and a crossing tour as 2 + 2√2', () => {
    const dist = distanceMatrix(nodesOf(square));
    expect(routeLength(dist, [2, 1, 3])).toBeCloseTo(4);
    expect(routeLength(dist, [1, 2, 3])).toBeCloseTo(2 + 2 * Math.SQRT2);
    expect(closedLength(dist, [0, 2, 1, 3])).toBeCloseTo(4);
    expect(routeLength(dist, [2, 1, 3], true)).toBeCloseTo(3);
  });

  it('2-opt untangles the crossing square tour to length 4', () => {
    const dist = distanceMatrix(nodesOf(square));
    const steps = twoOptTrace(dist, [1, 2, 3]);
    expect(steps[steps.length - 1].length).toBeCloseTo(4);
  });

  it('every TSP pipeline visits each customer exactly once', () => {
    const inst = randomRoutingInstance(createRng(3), 12);
    for (const c of ['nearest', 'insertion'] as const) {
      for (const imp of ['none', '2opt', 'oropt', '2opt+oropt', 'anneal'] as const) {
        const { steps, error } = solveTsp(inst, c, imp, createRng(9));
        expect(error).toBeNull();
        const last = steps[steps.length - 1];
        expect(last.open).toBe(false);
        expect(last.phase).toBe('done');
        expect([...last.routes[0]].sort((a, b) => a - b)).toEqual(Array.from({ length: 12 }, (_, k) => k + 1));
      }
    }
  });
});

describe('local search never worsens a tour', () => {
  it('2-opt and Or-opt lengths are non-increasing step to step', () => {
    for (let seed = 1; seed <= 15; seed += 1) {
      const inst = randomRoutingInstance(createRng(seed), 15, seed % 2 ? 'uniform' : 'clustered');
      const dist = distanceMatrix(nodesOf(inst));
      const start = createRng(seed + 100).shuffle(Array.from({ length: 15 }, (_, k) => k + 1));
      let prev = routeLength(dist, start);
      for (const step of twoOptTrace(dist, start)) {
        expect(step.length).toBeLessThanOrEqual(prev + 1e-9);
        prev = step.length;
      }
      const after2 = twoOptTrace(dist, start).at(-1)!.routes[0];
      prev = routeLength(dist, after2);
      for (const step of orOptTrace(dist, after2)) {
        expect(step.length).toBeLessThanOrEqual(prev + 1e-9);
        prev = step.length;
      }
    }
  });

  it('simulated annealing is deterministic per seed, bounded, and ends no worse than its start', () => {
    const inst = randomRoutingInstance(createRng(7), 20);
    const dist = distanceMatrix(nodesOf(inst));
    const start = Array.from({ length: 20 }, (_, k) => k + 1);
    const a = annealingTrace(dist, start, createRng(42));
    const b = annealingTrace(dist, start, createRng(42));
    expect(a.map((s) => s.length)).toEqual(b.map((s) => s.length));
    expect(a.length).toBeLessThanOrEqual(301);
    expect(a.at(-1)!.length).toBeLessThanOrEqual(routeLength(dist, start) + 1e-9);
  });
});

describe('CVRP', () => {
  const allCustomers = (routes: number[][]) => routes.flat().sort((a, b) => a - b);

  it('savings and sweep respect capacity and serve every customer once', () => {
    for (let seed = 1; seed <= 15; seed += 1) {
      const inst = randomRoutingInstance(createRng(seed), 18, seed % 2 ? 'uniform' : 'clustered', 25);
      for (const method of ['savings', 'sweep'] as const) {
        for (const improve of [false, true]) {
          const { steps, error } = solveCvrp(inst, method, improve);
          expect(error).toBeNull();
          const last = steps.at(-1)!;
          for (const step of steps) for (const r of step.routes) expect(routeLoad(inst, r)).toBeLessThanOrEqual(inst.capacity);
          expect(allCustomers(last.routes)).toEqual(Array.from({ length: 18 }, (_, k) => k + 1));
        }
      }
    }
  });

  it('savings beats one out-and-back trip per customer, and 2-opt per route never worsens it', () => {
    const inst = randomRoutingInstance(createRng(5), 16, 'clustered', 30);
    const plain = solveCvrp(inst, 'savings', false).steps;
    const improved = solveCvrp(inst, 'savings', true).steps;
    expect(plain.at(-1)!.length).toBeLessThan(plain[0].length);
    expect(improved.at(-1)!.length).toBeLessThanOrEqual(plain.at(-1)!.length + 1e-9);
  });

  it('reports an error when a demand exceeds the capacity or the instance is too small', () => {
    const inst = { ...square, capacity: 1, customers: [...square.customers, { x: 2, y: 2, demand: 3 }] };
    const res = solveCvrp(inst, 'savings', true);
    expect(res.steps).toEqual([]);
    expect(res.error).toMatch(/more than the vehicle capacity/);
    expect(solveTsp({ ...square, customers: square.customers.slice(0, 2) }, 'nearest', 'none', createRng(1)).error).toMatch(/at least/);
  });

  it('generates identical instances for identical seeds', () => {
    expect(randomRoutingInstance(createRng('abc'), 10, 'clustered')).toEqual(randomRoutingInstance(createRng('abc'), 10, 'clustered'));
  });
});
