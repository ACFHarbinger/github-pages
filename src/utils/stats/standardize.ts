import { mean, standardDeviation } from './descriptive';
import { StatsError } from './errors';
import { shape } from './linalg';
import type { ReadonlyMatrix } from './linalg';

/** z-scores (x − mean) / sd with sample sd (ddof = 1 by default). Constant input gives all zeros. */
export function zScores(values: ReadonlyArray<number>, ddof = 1): number[] {
  const m = mean(values);
  const s = standardDeviation(values, ddof);
  const scale = s > 0 ? s : 1;
  return values.map((v) => (v - m) / scale);
}

/** Rescales to [0, 1]; constant input maps to 0. */
export function minMaxScale(values: ReadonlyArray<number>): number[] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const range = hi - lo;
  return values.map((v) => (range > 0 ? (v - lo) / range : 0));
}

export interface ColumnScaling {
  means: number[];
  /** Divisors used per column (1 where scaling is off or the column is constant). */
  scales: number[];
  /** Indices of zero-variance columns (left centered but unscaled). */
  constantColumns: number[];
}

export interface StandardizedMatrix extends ColumnScaling {
  data: number[][];
}

export interface StandardizeOptions {
  center?: boolean;
  scale?: boolean;
  /** Degrees of freedom for the sd (default 1, like R `scale()`; sklearn's StandardScaler uses 0). */
  ddof?: number;
}

/** Column-wise centering and scaling of an n×p matrix (rows = observations). */
export function standardizeColumns(rows: ReadonlyMatrix, options: StandardizeOptions = {}): StandardizedMatrix {
  const { center = true, scale = true, ddof = 1 } = options;
  const [n, p] = shape(rows);
  if (n === 0) throw new StatsError('No rows to standardize.');
  const means: number[] = [];
  const scales: number[] = [];
  const constantColumns: number[] = [];
  for (let j = 0; j < p; j += 1) {
    const col = rows.map((r) => r[j]);
    means.push(center ? mean(col) : 0);
    const sd = scale ? standardDeviation(col, ddof) : 1;
    if (scale && !(sd > 0)) constantColumns.push(j);
    scales.push(scale && sd > 0 ? sd : 1);
  }
  const data = rows.map((r) => r.map((v, j) => (v - means[j]) / scales[j]));
  return { data, means, scales, constantColumns };
}

/** Applies a previously fitted scaling to new rows. */
export function applyScaling(rows: ReadonlyMatrix, scaling: ColumnScaling): number[][] {
  return rows.map((r) => r.map((v, j) => (v - scaling.means[j]) / scaling.scales[j]));
}
