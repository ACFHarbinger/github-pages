/**
 * Filled contour bands for a 2D test function, in unit-square coordinates
 * ([0, 1] x [0, 1], y down), so the plot can scale them to any size. Pure
 * (d3-contour + d3-geo, no DOM).
 */
import { contours as d3Contours, geoPath, geoTransform } from 'd3';
import type { TestFunction } from '@/src/simulations/ml/optimizer-playground';
import { sampleField } from '../shared/plot/drawGrid';

export interface ContourBand {
  /** Index of the level, 0 = lowest. */
  level: number;
  /** Threshold on the transformed field. */
  threshold: number;
  /** SVG path data in unit-square coordinates. */
  d: string;
}

/**
 * Value shown by the contours. Functions with a known minimum use
 * log(1 + f − f*) so steep valleys (Rosenbrock, Beale) still show structure;
 * the saddle, unbounded below, uses f itself.
 */
export function contourValue(fn: TestFunction, x: number, y: number): number {
  const v = fn.f(x, y);
  return fn.fMin === null ? v : Math.log1p(Math.max(0, v - fn.fMin));
}

export function buildContours(fn: TestFunction, resolution = 64, levels = 12): ContourBand[] {
  const n = Math.max(8, Math.floor(resolution));
  const grid = sampleField((x, y) => contourValue(fn, x, y), fn.xDomain, fn.yDomain, n);
  const flat = grid.flat();
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of flat) {
    if (!Number.isFinite(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!(hi > lo)) return [];
  const thresholds = Array.from({ length: levels }, (_, i) => lo + ((i + 0.5) / levels) * (hi - lo));
  const generator = d3Contours().size([n, n]).thresholds(thresholds);
  const toUnit = geoTransform({
    point(px: number, py: number) {
      this.stream.point(px / n, py / n);
    },
  });
  const path = geoPath(toUnit);
  return generator(flat.map((v) => (Number.isFinite(v) ? v : hi))).map((geometry, level) => ({
    level,
    threshold: geometry.value,
    d: path(geometry) ?? '',
  }));
}
