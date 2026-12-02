import { describe, expect, it } from 'vitest';
import { parseLp } from '@/src/simulations/optimization/lp/parse';
import type { LpModel } from '@/src/simulations/optimization/lp/model';
import { IP_PRESETS_2D } from '@/src/simulations/optimization/lp/presets';
import { BNB_STRATEGIES, latticePoints, mostFractionalVariable, nodeStateAt, solveBranchAndBound } from '@/src/simulations/optimization/bnb/branchAndBound';
import { isFeasiblePoint, evaluateObjective } from '@/src/simulations/optimization/lp/model';

function lp(text: string): LpModel {
  const r = parseLp(text);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.model;
}

/** Brute-force integer optimum over a box (independent check). */
function bruteForce(model: LpModel, max = 20): number | null {
  let best: number | null = null;
  for (let x = 0; x <= max; x += 1)
    for (let y = 0; y <= max; y += 1) {
      if (!isFeasiblePoint(model, [x, y])) continue;
      const v = evaluateObjective(model, [x, y]);
      if (best === null || (model.sense === 'max' ? v > best : v < best)) best = v;
    }
  return best;
}

describe('solveBranchAndBound', () => {
  for (const preset of IP_PRESETS_2D) {
    for (const { id } of BNB_STRATEGIES) {
      it(`finds the known optimum of ${preset.id} with ${id}`, () => {
        const model = lp(preset.text);
        const result = solveBranchAndBound(model, { strategy: id });
        expect(result.status).toBe('optimal');
        expect(result.incumbent!.objective).toBeCloseTo(preset.integerOptimum!, 9);
        expect(result.incumbent!.objective).toBeCloseTo(bruteForce(model)!, 9);
        expect(result.incumbent!.x.every(Number.isInteger)).toBe(true);
        expect(isFeasiblePoint(model, result.incumbent!.x)).toBe(true);
        expect(result.rootBound).toBeCloseTo(preset.optimum!, 9);
      });
    }
  }

  it('records the ip-basic tree: root branches on y, then prunes by bound', () => {
    const result = solveBranchAndBound(lp(IP_PRESETS_2D[0].text), { strategy: 'dfs' });
    const root = result.nodes[0];
    expect(root.outcome).toBe('branched');
    expect(root.lpX![0]).toBeCloseTo(3, 9);
    expect(root.lpX![1]).toBeCloseTo(1.5, 9);
    expect(result.nodes[root.children[0]].branch!.label).toBe('y ≤ 1');
    expect(result.nodes[root.children[1]].branch!.label).toBe('y ≥ 2');
    const outcomes = result.nodes.map((n) => n.outcome);
    expect(outcomes).toContain('integral');
    expect(outcomes).toContain('pruned-bound');
    expect(result.steps).toHaveLength(result.nodes.filter((n) => n.processedAt !== null).length + 1);
    // Incumbents only improve.
    const values = result.steps.map((s) => s.incumbent?.objective).filter((v): v is number => v !== undefined);
    for (let i = 1; i < values.length; i += 1) expect(values[i]).toBeGreaterThanOrEqual(values[i - 1]);
    // Bound never below the incumbent for a max problem.
    result.steps.forEach((s) => {
      if (s.incumbent && s.bestBound !== null) expect(s.bestBound).toBeGreaterThanOrEqual(s.incumbent.objective - 1e-9);
    });
  });

  it('prunes infeasible nodes and handles minimization', () => {
    const model = lp('min x + y\ns.t. 2x + 2y >= 3\n x <= 4\n y <= 4\nint x, y');
    const result = solveBranchAndBound(model, { strategy: 'best-bound' });
    expect(result.status).toBe('optimal');
    expect(result.incumbent!.objective).toBe(2);
    expect(bruteForce(model)).toBe(2);
  });

  it('reports infeasible integer programs', () => {
    // 0.2 <= x <= 0.8 has no integer point.
    const result = solveBranchAndBound(lp('max x + y\ns.t. x >= 0.2\n x <= 0.8\n y <= 2\nint x'));
    expect(result.status).toBe('infeasible');
    expect(result.incumbent).toBeNull();
    expect(result.nodes.some((n) => n.outcome === 'pruned-infeasible')).toBe(true);
  });

  it('stops on an unbounded relaxation', () => {
    const result = solveBranchAndBound(lp('max x + y\ns.t. x - y <= 1\nint x, y'));
    expect(result.status).toBe('unbounded');
  });

  it('respects the node limit', () => {
    const result = solveBranchAndBound(lp(IP_PRESETS_2D[1].text), { maxNodes: 2 });
    expect(result.status).toBe('node-limit');
  });

  it('is deterministic', () => {
    const a = solveBranchAndBound(lp(IP_PRESETS_2D[2].text), { strategy: 'bfs' });
    const b = solveBranchAndBound(lp(IP_PRESETS_2D[2].text), { strategy: 'bfs' });
    expect(a).toEqual(b);
  });
});

describe('helpers', () => {
  it('mostFractionalVariable picks the fraction nearest 1/2 among integer variables', () => {
    const model = lp('max x + y + z\ns.t. x + y + z <= 3\nint x, y');
    expect(mostFractionalVariable(model, [1.2, 2.45, 0.5])).toBe(1);
    expect(mostFractionalVariable(model, [1, 2, 0.5])).toBe(-1);
  });

  it('nodeStateAt reveals nodes as the trace advances', () => {
    const result = solveBranchAndBound(lp(IP_PRESETS_2D[0].text));
    const child = result.nodes[1];
    expect(nodeStateAt(child, 0)).toBe('hidden');
    expect(nodeStateAt(child, 1)).toBe('open');
    expect(nodeStateAt(child, child.processedAt!)).toBe(child.outcome);
    expect(nodeStateAt(result.nodes[0], 0)).toBe('open');
  });

  it('latticePoints enumerates integer points in a box', () => {
    expect(latticePoints(-0.5, 1.5, 0, 1)).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
    ]);
    expect(latticePoints(0, 100, 0, 100, 10)).toHaveLength(10);
  });
});
