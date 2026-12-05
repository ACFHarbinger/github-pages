import { describe, expect, it } from 'vitest';
import { parseLp } from '@/src/simulations/optimization/lp/parse';
import { evaluateObjective, isFeasiblePoint } from '@/src/simulations/optimization/lp/model';
import { solveLp } from '@/src/simulations/optimization/lp/simplex';
import { IP_PRESETS_2D, LP_PRESETS_2D, findPreset } from '@/src/simulations/optimization/lp/presets';

describe('LP presets', () => {
  const all = [...LP_PRESETS_2D, ...IP_PRESETS_2D];

  it('have unique ids and parse into two-variable models', () => {
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length);
    all.forEach((preset) => {
      const result = parseLp(preset.text);
      expect(result.ok, preset.id).toBe(true);
      if (result.ok) expect(result.model.variables).toHaveLength(2);
    });
  });

  it('have the stated LP-relaxation outcome and optimum', () => {
    all.forEach((preset) => {
      const result = parseLp(preset.text);
      if (!result.ok) throw new Error(preset.id);
      const solved = solveLp(result.model);
      expect(solved.status, preset.id).toBe(preset.outcome);
      if (preset.optimum !== undefined) expect(solved.objective, preset.id).toBeCloseTo(preset.optimum, 7);
    });
  });

  it('IP presets: brute-force integer optimum matches and the relaxation is fractional', () => {
    IP_PRESETS_2D.forEach((preset) => {
      const result = parseLp(preset.text);
      if (!result.ok) throw new Error(preset.id);
      const model = result.model;
      expect(model.integer.every(Boolean), preset.id).toBe(true);
      let best = -Infinity;
      for (let x = 0; x <= 30; x += 1) {
        for (let y = 0; y <= 30; y += 1) {
          if (isFeasiblePoint(model, [x, y])) best = Math.max(best, evaluateObjective(model, [x, y]));
        }
      }
      expect(best, preset.id).toBeCloseTo(preset.integerOptimum!, 9);
      const relaxed = solveLp(model);
      expect(relaxed.x!.some((v) => Math.abs(v - Math.round(v)) > 1e-6), preset.id).toBe(true);
    });
  });

  it('findPreset', () => {
    expect(findPreset(LP_PRESETS_2D, 'wyndor')?.label).toBe('Wyndor Glass');
    expect(findPreset(LP_PRESETS_2D, 'nope')).toBeUndefined();
    expect(findPreset(LP_PRESETS_2D, undefined)).toBeUndefined();
  });
});
