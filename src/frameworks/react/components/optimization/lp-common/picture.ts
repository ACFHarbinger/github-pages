import type { LpModel } from '@/src/simulations/optimization/lp/model';
import { basicSolutions, boundaryLines, feasibleRegion, suggestBounds } from '@/src/simulations/optimization/lp/geometry2d';
import type { BasicSolution2, BoundaryLine2, Bounds2, FeasibleRegion2 } from '@/src/simulations/optimization/lp/geometry2d';

/** Everything needed to draw a 2-variable LP (pure; memoize on the model). */
export interface LpPicture {
  bounds: Bounds2;
  region: FeasibleRegion2;
  lines: BoundaryLine2[];
  basics: BasicSolution2[];
}

/** `extraPoints` (e.g. every point a simplex trace visits) are kept inside the view. */
export function lpPicture(model: LpModel, extraPoints: ReadonlyArray<{ x: number; y: number }> = []): LpPicture | null {
  if (model.variables.length !== 2) return null;
  const bounds = includePoints(suggestBounds(model), extraPoints);
  return { bounds, region: feasibleRegion(model, bounds), lines: boundaryLines(model), basics: basicSolutions(model) };
}

/** Expand bounds to include extra points (e.g. a simplex path through infeasible basic solutions). */
export function includePoints(bounds: Bounds2, points: ReadonlyArray<{ x: number; y: number }>, pad = 0.08): Bounds2 {
  let { xMin, xMax, yMin, yMax } = bounds;
  points.forEach((p) => {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    xMin = Math.min(xMin, p.x);
    xMax = Math.max(xMax, p.x);
    yMin = Math.min(yMin, p.y);
    yMax = Math.max(yMax, p.y);
  });
  if (xMin === bounds.xMin && xMax === bounds.xMax && yMin === bounds.yMin && yMax === bounds.yMax) return bounds;
  const sx = (xMax - xMin) * pad;
  const sy = (yMax - yMin) * pad;
  return {
    xMin: xMin < bounds.xMin ? xMin - sx : xMin,
    xMax: xMax > bounds.xMax ? xMax + sx : xMax,
    yMin: yMin < bounds.yMin ? yMin - sy : yMin,
    yMax: yMax > bounds.yMax ? yMax + sy : yMax,
  };
}

/** `(3, 1.5)` with short numbers. */
export function formatPoint(values: readonly number[], format: (v: number) => string): string {
  return `(${values.map(format).join(', ')})`;
}
