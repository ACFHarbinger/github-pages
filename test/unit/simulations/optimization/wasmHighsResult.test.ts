// @vitest-environment node
import { describe, expect, it } from 'vitest';
import highsLoader from 'highs';
import { parseLp } from '@/src/simulations/optimization/lp/parse';
import type { LpModel } from '@/src/simulations/optimization/lp/model';
import { toCplexLp } from '@/src/simulations/optimization/lp/cplexFormat';
import { solveLp } from '@/src/simulations/optimization/lp/simplex';
import { IP_PRESETS_2D, LP_PRESETS_2D } from '@/src/simulations/optimization/lp/presets';
import { summarizeHighsSolution } from '@/src/simulations/optimization/wasm/highsResult';
import type { HighsSolutionLike } from '@/src/simulations/optimization/wasm/highsResult';

function lp(text: string): LpModel {
  const r = parseLp(text);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.model;
}

function solveWithHighs(highs: Awaited<ReturnType<typeof highsLoader>>, model: LpModel) {
  const { text, columns } = toCplexLp(model);
  const raw = highs.solve(text) as unknown as HighsSolutionLike;
  return summarizeHighsSolution(raw, { columns, variableNames: model.variables, rowNames: model.constraints.map((c) => c.name), objectiveConstant: model.objectiveConstant });
}

describe('summarizeHighsSolution with the real HiGHS build', () => {
  it('maps Wyndor back to the visitor names, with shadow prices equal to the tableau simplex', async () => {
    const highs = await highsLoader();
    const model = lp(LP_PRESETS_2D.find((p) => p.id === 'wyndor')!.text);
    const s = solveWithHighs(highs, model);
    expect(s.optimal).toBe(true);
    expect(s.objective).toBeCloseTo(36, 9);
    expect(s.columns.map((c) => c.name)).toEqual(['x1', 'x2']);
    expect(s.columns.map((c) => c.value)).toEqual([2, 6]);
    expect(s.rows.map((r) => r.name)).toEqual(['plant1', 'plant2', 'plant3']);
    const ours = solveLp(model).shadowPrices!;
    s.rows.forEach((r, i) => expect(r.dual!).toBeCloseTo(ours[i], 9));
  });

  it('solves the integer presets to their verified optima and reports integer columns', async () => {
    const highs = await highsLoader();
    for (const preset of IP_PRESETS_2D) {
      const s = solveWithHighs(highs, lp(preset.text));
      expect(s.objective, preset.id).toBeCloseTo(preset.integerOptimum!, 9);
      expect(s.columns.every((c) => c.type === 'Integer')).toBe(true);
      expect(s.columns.every((c) => c.reducedCost === null)).toBe(true);
    }
  });

  it('handles a model with zero constraints (empty Subject To section)', async () => {
    const highs = await highsLoader();
    const bounded = solveWithHighs(highs, lp('min x + 2y + 3'));
    expect(bounded.status).toBe('Optimal');
    expect(bounded.objective).toBeCloseTo(3, 9);
    expect(bounded.rows).toEqual([]);
    const unbounded = solveWithHighs(highs, lp('max x'));
    expect(unbounded.optimal).toBe(false);
    expect(unbounded.objective).toBeNull();
    expect(unbounded.message).toMatch(/unbounded/i);
  });

  it('reports infeasible models without numbers', async () => {
    const highs = await highsLoader();
    const s = solveWithHighs(highs, lp(LP_PRESETS_2D.find((p) => p.id === 'infeasible')!.text));
    expect(s.status).toBe('Infeasible');
    expect(s.columns.every((c) => c.value === null)).toBe(true);
    expect(s.message).toMatch(/infeasible/);
  });
});

describe('summarizeHighsSolution (structural)', () => {
  it('falls back to column keys and row names, and tolerates missing fields', () => {
    const s = summarizeHighsSolution({
      Status: 'Optimal',
      ObjectiveValue: 4,
      Columns: { a: { Primal: 1, Dual: 0, Type: 'Continuous' }, b: { Primal: 3 } },
      Rows: [{ Name: 'cap', Primal: 4, Dual: 1 }, {}],
    });
    expect(s.columns.map((c) => [c.name, c.value, c.reducedCost])).toEqual([
      ['a', 1, 0],
      ['b', 3, null],
    ]);
    expect(s.rows.map((r) => r.name)).toEqual(['cap', 'r2']);
    expect(summarizeHighsSolution({ Status: 'Time limit reached', ObjectiveValue: NaN, Columns: {}, Rows: [] }).message).toMatch(/Time limit reached/);
  });
});
