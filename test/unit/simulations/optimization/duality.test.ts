import { describe, expect, it } from 'vitest';
import { parseLp } from '@/src/simulations/optimization/lp/parse';
import type { LpModel } from '@/src/simulations/optimization/lp/model';
import { LP_PRESETS_2D } from '@/src/simulations/optimization/lp/presets';
import { solveLp } from '@/src/simulations/optimization/lp/simplex';
import { analyzeDuality, buildDual } from '@/src/simulations/optimization/duality/lpDual';
import { CONVEX_PRESETS, dualFunction, lagrangian, lagrangianState, sampleDualFunction } from '@/src/simulations/optimization/duality/lagrangian';

function lp(text: string): LpModel {
  const r = parseLp(text);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.model;
}

describe('buildDual / analyzeDuality', () => {
  it('Wyndor: the dual has the same optimal value (36) and y = shadow prices (0, 1.5, 1)', () => {
    const report = analyzeDuality(lp(LP_PRESETS_2D.find((p) => p.id === 'wyndor')!.text));
    expect(report.dual!.sense).toBe('min');
    expect(report.dual!.objective).toEqual([4, 12, 18]);
    expect(report.dual!.signs).toEqual(['>= 0', '>= 0', '>= 0']);
    expect(report.dual!.constraints.map((c) => c.op)).toEqual(['>=', '>=']);
    expect(report.primal.objective).toBeCloseTo(36, 9);
    expect(report.dualResult!.objective).toBeCloseTo(36, 9);
    expect(report.strongDuality).toBe(true);
    expect(report.gap).toBeCloseTo(0, 9);
    report.y!.forEach((v, i) => expect(v).toBeCloseTo([0, 1.5, 1][i], 9));
    expect(report.shadowPricesMatch).toBe(true);
    expect(report.rowSlackness.every((r) => r.holds)).toBe(true);
    expect(report.variableSlackness.every((r) => r.holds)).toBe(true);
    // plant1 has slack 2 and price 0.
    expect(report.rowSlackness[0].primal).toBeCloseTo(2, 9);
    expect(report.rowSlackness[0].dual).toBeCloseTo(0, 9);
  });

  it('strong duality holds for every optimal 2D preset', () => {
    for (const preset of LP_PRESETS_2D.filter((p) => p.outcome === 'optimal')) {
      const report = analyzeDuality(lp(preset.text));
      expect(report.strongDuality, preset.id).toBe(true);
      expect(report.dualResult!.objective).toBeCloseTo(preset.optimum!, 7);
      expect(report.shadowPricesMatch, preset.id).toBe(true);
    }
  });

  it('min with >= rows gives a max dual with y >= 0; <= rows in a min give y <= 0', () => {
    const dual = buildDual(lp('min 2x + 3y\ns.t. x + y >= 4\n x - y <= 1'))!;
    expect(dual.sense).toBe('max');
    expect(dual.signs).toEqual(['>= 0', '<= 0']);
    expect(dual.constraints.map((c) => c.op)).toEqual(['<=', '<=']);
    // y2 <= 0 is solved as a free variable plus a sign row.
    expect(dual.model.signs).toEqual(['nonneg', 'free']);
    expect(dual.model.constraints).toHaveLength(3);
    const report = analyzeDuality(lp('min 2x + 3y\ns.t. x + y >= 4\n x - y <= 1'));
    expect(report.strongDuality).toBe(true);
    expect(report.dualResult!.objective).toBeCloseTo(solveLp(lp('min 2x + 3y\ns.t. x + y >= 4\n x - y <= 1')).objective!, 9);
  });

  it('equality rows and free variables map to free duals and equality dual rows', () => {
    const model = lp('max x + 2y\ns.t. x + y = 3\n x - y >= -1\nfree x');
    const dual = buildDual(model)!;
    expect(dual.signs).toEqual(['free', '<= 0']);
    expect(dual.constraints.map((c) => c.op)).toEqual(['=', '>=']);
    const report = analyzeDuality(model);
    expect(report.strongDuality).toBe(true);
    expect(report.primal.objective).toBeCloseTo(5, 9);
  });

  it('keeps the objective constant on both sides', () => {
    const report = analyzeDuality(lp('max 3x + 2y + 5\ns.t. x + y <= 4\n x + 3y <= 6'));
    expect(report.primal.objective).toBeCloseTo(17, 9);
    expect(report.dualResult!.objective).toBeCloseTo(17, 9);
  });

  it('unbounded primal -> infeasible dual; infeasible primal -> unbounded dual', () => {
    const unbounded = analyzeDuality(lp(LP_PRESETS_2D.find((p) => p.id === 'unbounded')!.text));
    expect(unbounded.primal.status).toBe('unbounded');
    expect(unbounded.dualResult!.status).toBe('infeasible');
    expect(unbounded.strongDuality).toBe(false);
    expect(unbounded.rowSlackness).toEqual([]);
    const infeasible = analyzeDuality(lp(LP_PRESETS_2D.find((p) => p.id === 'infeasible')!.text));
    expect(infeasible.primal.status).toBe('infeasible');
    expect(infeasible.dualResult!.status).toBe('unbounded');
  });

  it('returns no dual for a model without constraints', () => {
    const report = analyzeDuality(lp('min x + y\nx, y >= 0'));
    expect(buildDual(lp('min x + y'))).toBeNull();
    expect(report.dual).toBeNull();
    expect(report.message).toMatch(/no constraints/);
  });
});

/** Numeric argmin of a convex function by golden-section search (independent of the closed forms). */
function numericMin(fn: (x: number) => number, lo: number, hi: number): number {
  const phi = (Math.sqrt(5) - 1) / 2;
  let a = lo;
  let b = hi;
  for (let i = 0; i < 200; i += 1) {
    const c = b - phi * (b - a);
    const d = a + phi * (b - a);
    if (fn(c) < fn(d)) b = d;
    else a = c;
  }
  return (a + b) / 2;
}

describe('Lagrangian presets', () => {
  for (const p of CONVEX_PRESETS) {
    it(`${p.id}: closed forms match numeric minimization and weak duality holds`, () => {
      for (const lambda of [0.3, 1, p.lambdaMax / 2, p.lambdaMax]) {
        const x = p.minimizer(lambda);
        expect(x).not.toBeNull();
        const xn = numericMin((t) => lagrangian(p, t, lambda), -50, 50);
        expect(x!).toBeCloseTo(xn, 4);
        expect(dualFunction(p, lambda)).toBeLessThanOrEqual(p.pStar + 1e-9);
      }
      // p* is f at a feasible x*.
      expect(p.g(p.xStar)).toBeLessThanOrEqual(1e-12);
      expect(p.f(p.xStar)).toBeCloseTo(p.pStar, 12);
      sampleDualFunction(p).forEach((s) => expect(s.q).toBeLessThanOrEqual(p.pStar + 1e-9));
    });
  }

  it('strong duality at λ* and all KKT conditions hold when Slater holds', () => {
    for (const p of CONVEX_PRESETS.filter((c) => c.slaterPoint !== null)) {
      expect(p.g(p.slaterPoint!)).toBeLessThan(0);
      const state = lagrangianState(p, p.lambdaStar!);
      expect(state.q).toBeCloseTo(p.pStar, 9);
      expect(state.x).toBeCloseTo(p.xStar, 9);
      expect(state.kktSatisfied).toBe(true);
    }
  });

  it('active preset: q(λ) = 2λ − λ²/4 and KKT fails away from λ* = 4', () => {
    const p = CONVEX_PRESETS.find((c) => c.id === 'active')!;
    expect(dualFunction(p, 2)).toBeCloseTo(3, 12);
    const s = lagrangianState(p, 2);
    expect(s.gap).toBeCloseTo(1, 12);
    expect(s.kkt.find((k) => k.id === 'primal-feasibility')!.holds).toBe(false);
    expect(s.kktSatisfied).toBe(false);
  });

  it('no-slater preset: q(0) = −∞, the gap shrinks but no λ satisfies KKT', () => {
    const p = CONVEX_PRESETS.find((c) => c.id === 'no-slater')!;
    expect(dualFunction(p, 0)).toBe(-Infinity);
    expect(lagrangianState(p, 0).kktSatisfied).toBe(false);
    expect(p.lambdaStar).toBeNull();
    const gaps = [1, 10, 100, 1000].map((l) => lagrangianState(p, l).gap);
    for (let i = 1; i < gaps.length; i += 1) expect(gaps[i]).toBeLessThan(gaps[i - 1]);
    expect(gaps.every((g) => g > 0)).toBe(true);
    [0.5, 5, 50].forEach((l) => expect(lagrangianState(p, l).kktSatisfied).toBe(false));
  });
});
