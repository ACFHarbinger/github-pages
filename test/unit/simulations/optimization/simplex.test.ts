import { describe, expect, it } from 'vitest';
import { parseLp } from '@/src/simulations/optimization/lp/parse';
import type { LpModel } from '@/src/simulations/optimization/lp/model';
import { createLpModel, isFeasiblePoint } from '@/src/simulations/optimization/lp/model';
import { solveLp, solveSimplex } from '@/src/simulations/optimization/lp/simplex';
import type { SimplexResult } from '@/src/simulations/optimization/lp/simplex';
import { createRng } from '@/src/simulations/optimization/rng';

function lp(text: string): LpModel {
  const result = parseLp(text);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.model;
}

function expectVector(actual: readonly number[] | null, expected: number[], digits = 7) {
  expect(actual).not.toBeNull();
  expect(actual).toHaveLength(expected.length);
  expected.forEach((value, i) => expect(actual![i]).toBeCloseTo(value, digits));
}

function expectOptimal(result: SimplexResult, objective: number, x?: number[]) {
  expect(result.status).toBe('optimal');
  expect(result.objective).toBeCloseTo(objective, 7);
  if (x) expectVector(result.x, x);
}

const CANONICAL = 'max 3x + 2y\ns.t. x + y <= 4\n x + 3y <= 6\n x, y >= 0';
const WYNDOR = 'max 3x1 + 5x2\ns.t. x1 <= 4\n2x2 <= 12\n3x1 + 2x2 <= 18';
const DIET = 'min 2x + 3y\ns.t. x + y >= 4\nx + 3y >= 6';

describe('solveSimplex: known LPs', () => {
  it('solves the canonical example at (4, 0) with value 12', () => {
    const result = solveSimplex(lp(CANONICAL));
    expectOptimal(result, 12, [4, 0]);
    expectVector(result.shadowPrices, [3, 0]);
    expectVector(result.reducedCosts, [0, -1]);
    expectVector(result.slacks, [0, 2]);
    expect(result.alternativeOptima).toBe(false);
  });

  it('solves Wyndor Glass (Hillier & Lieberman) with shadow prices (0, 1.5, 1)', () => {
    const result = solveSimplex(lp(WYNDOR));
    expectOptimal(result, 36, [2, 6]);
    expectVector(result.shadowPrices, [0, 1.5, 1]);
  });

  it('solves a min problem with >= rows via two phases', () => {
    const result = solveSimplex(lp(DIET));
    expectOptimal(result, 9, [3, 1]);
    expectVector(result.shadowPrices, [1.5, 0.5]);
    expect(result.steps.some((s) => s.phase === 1)).toBe(true);
    expect(result.steps.some((s) => s.event === 'phase1-complete')).toBe(true);
    // Strong duality: b·y equals the optimal value.
    expect(4 * result.shadowPrices![0] + 6 * result.shadowPrices![1]).toBeCloseTo(9, 7);
  });

  it('detects infeasibility in phase 1', () => {
    const result = solveSimplex(lp('max x + y\ns.t. x + y <= 1\nx + y >= 3'));
    expect(result.status).toBe('infeasible');
    expect(result.x).toBeNull();
    const last = result.steps[result.steps.length - 1];
    expect(last.event).toBe('infeasible');
    expect(last.feasible).toBe(false);
    expect(last.infeasibility).toBeGreaterThan(0);
  });

  it('detects unboundedness and returns an improving feasible ray', () => {
    const model = lp('max x + y\ns.t. x - y <= 1');
    const result = solveSimplex(model);
    expect(result.status).toBe('unbounded');
    const ray = result.ray!;
    expect(ray[0] + ray[1]).toBeGreaterThan(0);
    expect(ray[0] - ray[1]).toBeLessThanOrEqual(1e-9);
    expect(Math.min(...ray)).toBeGreaterThanOrEqual(0);
    expect(result.steps[result.steps.length - 1].event).toBe('unbounded');
  });

  it('handles equality constraints', () => {
    expectOptimal(solveSimplex(lp('max x + 2y\ns.t. x + y = 3\nx <= 2')), 6, [0, 3]);
  });

  it('handles negative right-hand sides', () => {
    const result = solveSimplex(lp('max x\ns.t. -x <= -1\nx <= 3'));
    expectOptimal(result, 3, [3]);
    expectVector(result.shadowPrices, [0, 1]);
  });

  it('flips a zero-rhs >= row instead of adding an artificial', () => {
    const result = solveSimplex(lp('max x\ns.t. x - y >= 0\ny <= 2\nx - y <= 0'));
    expectOptimal(result, 2, [2, 2]);
    expect(result.steps.every((s) => s.phase === 2)).toBe(true);
  });

  it('handles free variables', () => {
    expectOptimal(solveSimplex(lp('min x\ns.t. x >= -2\nfree x')), -2, [-2]);
    expectOptimal(solveSimplex(lp('max -x - y\ns.t. x + y >= -5\nx - y = 1\nfree x, y')), 5, [-2, -3]);
  });

  it('drops a redundant equality row after phase 1', () => {
    const result = solveSimplex(lp('max x\ns.t. x + y = 2\n2x + 2y = 4'));
    expectOptimal(result, 2, [2, 0]);
    expect(result.steps.some((s) => s.event === 'drop-row' || s.event === 'drive-out')).toBe(true);
    expect(result.shadowPrices).toHaveLength(2);
  });

  it('includes the objective constant', () => {
    expectOptimal(solveSimplex(lp('max x + 5\ns.t. x <= 1')), 6, [1]);
  });

  it('treats an empty constraint set correctly', () => {
    expect(solveSimplex(lp('max x')).status).toBe('unbounded');
    expectOptimal(solveSimplex(lp('min x')), 0, [0]);
  });

  it('flags alternative optima only when the optimum is not unique', () => {
    const multiple = solveSimplex(lp('max x + y\ns.t. x + y <= 4\nx <= 3'));
    expectOptimal(multiple, 4);
    expect(multiple.alternativeOptima).toBe(true);
    expect(solveSimplex(lp(WYNDOR)).alternativeOptima).toBe(false);
  });

  it('marks degenerate vertices', () => {
    const result = solveSimplex(lp('max x + y\ns.t. x <= 1\ny <= 1\nx + y <= 2'));
    expectOptimal(result, 2, [1, 1]);
    expect(result.steps[result.steps.length - 1].degenerate).toBe(true);
  });
});

describe('solveSimplex: pivot rules and cycling', () => {
  // Beale (1955), the classic example on which Dantzig's rule with
  // lowest-index tie-breaking cycles; Bland's rule terminates.
  const BEALE = [
    'min -0.75x4 + 20x5 - 0.5x6 + 6x7',
    's.t. 0.25x4 - 8x5 - x6 + 9x7 <= 0',
    '0.5x4 - 12x5 - 0.5x6 + 3x7 <= 0',
    'x6 <= 1',
  ].join('\n');

  it("Bland's rule solves Beale's example despite degenerate pivots", () => {
    const result = solveSimplex(lp(BEALE), { rule: 'bland' });
    expectOptimal(result, -1.25, [1, 0, 1, 0]);
    expect(result.degeneratePivots).toBeGreaterThan(0);
  });

  it("Dantzig's rule cycles on Beale's example and the cycle is detected", () => {
    const result = solveSimplex(lp(BEALE), { rule: 'dantzig' });
    expect(result.status).toBe('cycle');
    expect(result.steps[result.steps.length - 1].event).toBe('cycle');
  });

  it("Dantzig's rule picks the most negative reduced cost", () => {
    const result = solveSimplex(lp('max 2x + 5y\ns.t. x + y <= 4\ny <= 3'), { rule: 'dantzig' });
    const first = result.steps[0];
    expect(first.columns[first.entering!].name).toBe('y');
    expectOptimal(result, 17, [1, 3]);
  });

  it('stops at the iteration limit', () => {
    const result = solveSimplex(lp(WYNDOR), { maxIterations: 1 });
    expect(result.status).toBe('iteration-limit');
    expect(result.iterations).toBe(1);
  });
});

describe('solveSimplex: step recorder', () => {
  it('records the canonical pivot sequence', () => {
    const result = solveSimplex(lp(CANONICAL));
    expect(result.steps.map((s) => s.event)).toEqual(['pivot', 'optimal']);
    const [first, last] = result.steps;
    expect(first.phase).toBe(2);
    expect(first.columns.map((c) => c.name)).toEqual(['x', 'y', 's1', 's2']);
    expect(first.columns[first.entering!].name).toBe('x');
    expect(first.leavingRow).toBe(0);
    expect(first.ratios).toEqual([4, 6]);
    expect(first.pivotValue).toBe(1);
    expect(first.point).toEqual([0, 0]);
    expect(first.objective).toBe(0);
    expect(first.basis.map((k) => first.columns[k].name)).toEqual(['s1', 's2']);
    expect(first.tableau).toHaveLength(3);
    expect(first.tableau[2]).toEqual([-3, -2, 0, 0, 0]);
    expect(last.point).toEqual([4, 0]);
    expect(last.objective).toBe(12);
    expect(last.tableau[2][4]).toBe(12);
    expect(last.message).toMatch(/Optimal/);
    expect(first.message).toMatch(/x enters/);
  });

  it('snapshots are independent copies', () => {
    const result = solveSimplex(lp(WYNDOR));
    const before = result.steps[0].tableau.map((row) => row.slice());
    expect(result.steps[0].tableau).toEqual(before);
    expect(result.steps[0].tableau).not.toBe(result.steps[1].tableau);
    expect(result.steps[0].tableau[0]).not.toBe(result.steps[1].tableau[0]);
  });

  it('phase-1 steps report decreasing infeasibility and points become feasible', () => {
    const result = solveSimplex(lp(DIET));
    const phase1 = result.steps.filter((s) => s.phase === 1);
    const values = phase1.map((s) => s.infeasibility as number);
    for (let i = 1; i < values.length; i += 1) expect(values[i]).toBeLessThanOrEqual(values[i - 1] + 1e-12);
    expect(values[values.length - 1]).toBeCloseTo(0, 9);
    expect(phase1[0].columns.some((c) => c.kind === 'artificial')).toBe(true);
    const phase2 = result.steps.filter((s) => s.phase === 2);
    expect(phase2.every((s) => s.feasible)).toBe(true);
    expect(phase2[0].columns.some((c) => c.kind === 'artificial')).toBe(false);
  });

  it('the objective never decreases along phase-2 pivots of a max problem', () => {
    const result = solveSimplex(lp(WYNDOR));
    const objectives = result.steps.map((s) => s.objective);
    for (let i = 1; i < objectives.length; i += 1) expect(objectives[i]).toBeGreaterThanOrEqual(objectives[i - 1] - 1e-9);
  });

  it('solveLp keeps only the terminal step', () => {
    const result = solveLp(lp(WYNDOR));
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0].event).toBe('optimal');
    expectOptimal(result, 36);
  });
});

describe('solveSimplex: properties on random LPs', () => {
  function randomModel(seed: number): LpModel {
    const rng = createRng(seed);
    const n = rng.int(2, 4);
    const m = rng.int(1, 5);
    const ops = ['<=', '<=', '>=', '='] as const;
    return createLpModel({
      sense: rng.bool() ? 'max' : 'min',
      variables: Array.from({ length: n }, (_, j) => `x${j + 1}`),
      objective: Array.from({ length: n }, () => rng.int(-5, 5)),
      constraints: Array.from({ length: m }, () => ({
        coefficients: Array.from({ length: n }, () => rng.int(-4, 6)),
        op: rng.pick(ops),
        rhs: rng.int(-3, 12),
      })),
    });
  }

  it('optimal solutions are feasible, satisfy strong duality and match finite differences', () => {
    let optimal = 0;
    for (let seed = 1; seed <= 150; seed += 1) {
      const model = randomModel(seed);
      const result = solveLp(model);
      if (result.status !== 'optimal') continue;
      optimal += 1;
      expect(isFeasiblePoint(model, result.x!, 1e-6)).toBe(true);
      // Strong duality: c·x = b·y (no constant here).
      const dualValue = model.constraints.reduce((sum, c, i) => sum + c.rhs * result.shadowPrices![i], 0);
      expect(dualValue).toBeCloseTo(result.objective!, 6);
      // Shadow prices are one-sided derivatives when the optimum is nondegenerate.
      const delta = 1e-4;
      model.constraints.forEach((c, i) => {
        const shifted = (d: number) =>
          solveLp(createLpModel({ ...model, constraints: model.constraints.map((k, idx) => (idx === i ? { ...k, rhs: k.rhs + d } : k)) }));
        const up = shifted(delta);
        const down = shifted(-delta);
        if (up.status !== 'optimal' || down.status !== 'optimal') return;
        const right = (up.objective! - result.objective!) / delta;
        const left = (result.objective! - down.objective!) / delta;
        if (Math.abs(right - left) > 1e-6) return; // kink: degenerate, dual not unique
        expect(result.shadowPrices![i]).toBeCloseTo(right, 4);
      });
    }
    expect(optimal).toBeGreaterThan(20);
  });

  it('Bland and Dantzig agree on status and value', () => {
    for (let seed = 200; seed < 300; seed += 1) {
      const model = randomModel(seed);
      const bland = solveLp(model, { rule: 'bland' });
      const dantzig = solveLp(model, { rule: 'dantzig' });
      if (dantzig.status === 'cycle') continue;
      expect(dantzig.status).toBe(bland.status);
      if (bland.status === 'optimal') expect(dantzig.objective).toBeCloseTo(bland.objective!, 6);
    }
  });
});
