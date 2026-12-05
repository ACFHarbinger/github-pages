import { describe, expect, it } from 'vitest';
import { parseLp } from '@/src/simulations/optimization/lp/parse';
import type { LpModel } from '@/src/simulations/optimization/lp/model';
import {
  basicSolutions,
  boundaryLines,
  clipLine,
  clipPolygon,
  feasibleRegion,
  feasibleVertices,
  intersectLines,
  isFeasible2,
  isRegionBounded,
  modelHalfPlanes,
  objectiveContour,
  polygonArea,
  polygonCentroid,
  suggestBounds,
  unboundedDirections,
} from '@/src/simulations/optimization/lp/geometry2d';
import type { Point2 } from '@/src/simulations/optimization/lp/geometry2d';
import { solveLp } from '@/src/simulations/optimization/lp/simplex';

function lp(text: string): LpModel {
  const result = parseLp(text);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.model;
}

const sortPts = (pts: Point2[]) =>
  pts.map((p) => [Number(p.x.toFixed(6)) + 0, Number(p.y.toFixed(6)) + 0]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);

const CANONICAL = lp('max 3x + 2y\ns.t. x + y <= 4\n x + 3y <= 6\n x, y >= 0');
const BIG = { xMin: -1, xMax: 10, yMin: -1, yMax: 10 };

describe('2D half-planes and lines', () => {
  it('builds one boundary line per constraint plus the sign axes', () => {
    const lines = boundaryLines(CANONICAL);
    expect(lines).toHaveLength(4);
    expect(lines[0]).toMatchObject({ a: 1, b: 1, c: 4, label: 'x + y ≤ 4', source: { kind: 'constraint', index: 0 } });
    expect(lines[2].label).toBe('x ≥ 0');
    expect(lines[3].source).toEqual({ kind: 'sign', variable: 1 });
  });

  it('turns >= and = rows into <= half-planes (equalities twice)', () => {
    const planes = modelHalfPlanes(lp('min x\ns.t. x + y >= 2\nx - y = 0\nfree x, y'));
    expect(planes).toHaveLength(3);
    expect(planes[0]).toMatchObject({ a: -1, b: -1, c: -2, equality: false });
    expect(planes.filter((p) => p.equality)).toHaveLength(2);
  });

  it('rejects models that are not two-dimensional', () => {
    expect(() => boundaryLines(lp('max x + y + z\ns.t. x <= 1'))).toThrow(/exactly two variables/);
  });

  it('tests point feasibility', () => {
    expect(isFeasible2(CANONICAL, { x: 3, y: 1 })).toBe(true);
    expect(isFeasible2(CANONICAL, { x: 3, y: 2 })).toBe(false);
    expect(isFeasible2(CANONICAL, { x: -0.1, y: 0 })).toBe(false);
  });

  it('intersects lines and reports parallel ones', () => {
    expect(intersectLines({ a: 1, b: 1, c: 4 }, { a: 1, b: 3, c: 6 })).toEqual({ x: 3, y: 1 });
    expect(intersectLines({ a: 1, b: 1, c: 4 }, { a: 2, b: 2, c: 1 })).toBeNull();
  });
});

describe('feasible polygon', () => {
  it('finds the canonical quadrilateral, counter-clockwise', () => {
    const region = feasibleRegion(CANONICAL, BIG);
    expect(sortPts(region.vertices)).toEqual([
      [0, 0],
      [0, 2],
      [3, 1],
      [4, 0],
    ]);
    expect(polygonArea(region.vertices)).toBeCloseTo(5, 9); // shoelace over (0,0),(4,0),(3,1),(0,2)
    expect(polygonArea(region.vertices)).toBeGreaterThan(0);
    expect(region.degenerate).toBe(false);
    expect(region.clippedByView).toBe(false);
  });

  it('matches the feasible basic solutions', () => {
    expect(sortPts(feasibleVertices(CANONICAL))).toEqual(sortPts(feasibleRegion(CANONICAL, BIG).vertices));
    const all = basicSolutions(CANONICAL);
    expect(all.filter((s) => !s.feasible).length).toBeGreaterThan(0); // e.g. (6, 0), (0, 4)
  });

  it('is empty when infeasible', () => {
    const region = feasibleRegion(lp('max x\ns.t. x + y <= 1\nx + y >= 3'), BIG);
    expect(region.vertices).toEqual([]);
    expect(feasibleVertices(lp('max x\ns.t. x + y <= 1\nx + y >= 3'))).toEqual([]);
  });

  it('marks unbounded regions as clipped by the view', () => {
    const model = lp('max x + y\ns.t. x - y <= 1\n-x + y <= 2');
    const region = feasibleRegion(model, BIG);
    expect(region.vertices.length).toBeGreaterThanOrEqual(3);
    expect(region.clippedByView).toBe(true);
    expect(isRegionBounded(model)).toBe(false);
    expect(unboundedDirections(model)).toEqual({ xMin: false, xMax: true, yMin: false, yMax: true });
  });

  it('collapses to a segment for an equality constraint', () => {
    const region = feasibleRegion(lp('max x\ns.t. x + y = 2'), BIG);
    expect(region.degenerate).toBe(true);
    expect(region.vertices.length).toBeGreaterThanOrEqual(2);
  });

  it('merges coincident basic solutions at a degenerate vertex', () => {
    const model = lp('max x + y\ns.t. x <= 1\ny <= 1\nx + y <= 2');
    const at11 = basicSolutions(model).filter((s) => Math.abs(s.point.x - 1) < 1e-9 && Math.abs(s.point.y - 1) < 1e-9);
    expect(at11).toHaveLength(1);
  });

  it('the simplex optimum is a vertex of the polygon (random 2D LPs)', () => {
    let checked = 0;
    for (let k = 1; k <= 40; k += 1) {
      const a = (k * 7) % 5 + 1;
      const b = (k * 3) % 4 + 1;
      const model = lp(`max ${k % 3 + 1}x + ${k % 4 + 1}y\ns.t. ${a}x + ${b}y <= ${10 + (k % 7)}\nx + ${(k % 3) + 1}y <= ${6 + (k % 5)}\nx <= ${3 + (k % 4)}`);
      const result = solveLp(model);
      expect(result.status).toBe('optimal');
      const verts = feasibleVertices(model);
      const best = Math.max(...verts.map((v) => model.objective[0] * v.x + model.objective[1] * v.y));
      expect(result.objective).toBeCloseTo(best, 7);
      checked += 1;
    }
    expect(checked).toBe(40);
  });
});

describe('polygon helpers', () => {
  it('clips a square by a half-plane', () => {
    const square = [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 2 },
      { x: 0, y: 2 },
    ];
    const half = clipPolygon(square, { a: 1, b: 0, c: 1 });
    expect(polygonArea(half)).toBeCloseTo(2, 9);
    expect(clipPolygon(square, { a: 1, b: 0, c: -1 })).toEqual([]);
    expect(polygonCentroid(square)).toEqual({ x: 1, y: 1 });
    expect(polygonCentroid([])).toBeNull();
  });

  it('clips lines and objective contours to the view', () => {
    const seg = clipLine({ a: 1, b: 1, c: 4 }, { xMin: 0, xMax: 10, yMin: 0, yMax: 10 });
    expect(sortPts(seg!)).toEqual([
      [0, 4],
      [4, 0],
    ]);
    expect(clipLine({ a: 1, b: 0, c: 20 }, { xMin: 0, xMax: 10, yMin: 0, yMax: 10 })).toBeNull();
    expect(objectiveContour([3, 2], 12, { xMin: 0, xMax: 10, yMin: 0, yMax: 10 })).not.toBeNull();
  });
});

describe('suggestBounds', () => {
  it('covers the origin and every feasible vertex with padding', () => {
    const b = suggestBounds(CANONICAL);
    expect(b.xMin).toBeLessThan(0);
    expect(b.yMin).toBeLessThan(0);
    expect(b.xMax).toBeGreaterThan(4);
    expect(b.yMax).toBeGreaterThan(2);
  });

  it('extends the view where the region is unbounded and stays finite when infeasible', () => {
    const open = suggestBounds(lp('max x + y\ns.t. x - y <= 1\n-x + y <= 2'));
    expect(open.xMax).toBeGreaterThan(2); // last vertex is at x = 1; the view continues past it
    expect(open.yMax).toBeGreaterThan(3); // last vertex is at y = 2
    const empty = suggestBounds(lp('max x\ns.t. x + y <= 1\nx + y >= 3'));
    Object.values(empty).forEach((v) => expect(Number.isFinite(v)).toBe(true));
    expect(empty.xMax).toBeGreaterThanOrEqual(3);
  });
});
