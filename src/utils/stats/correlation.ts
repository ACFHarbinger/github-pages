import { mean } from './descriptive';
import { studentTTwoSidedPValue } from './distributions';
import type { MaybeNumber } from './errors';
import { StatsError } from './errors';

export type CorrelationMethod = 'pearson' | 'spearman';

/** Drops every index where either value is missing/non-finite (pairwise-complete observations). */
export function pairwiseComplete(
  x: ReadonlyArray<MaybeNumber>,
  y: ReadonlyArray<MaybeNumber>,
): { x: number[]; y: number[] } {
  if (x.length !== y.length) throw new StatsError(`Arrays differ in length (${x.length} vs ${y.length}).`);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < x.length; i += 1) {
    const a = x[i];
    const b = y[i];
    if (typeof a === 'number' && typeof b === 'number' && Number.isFinite(a) && Number.isFinite(b)) {
      xs.push(a);
      ys.push(b);
    }
  }
  return { x: xs, y: ys };
}

/** Sample covariance (ddof = 1 by default). `NaN` when n − ddof ≤ 0. */
export function covariance(x: ReadonlyArray<number>, y: ReadonlyArray<number>, ddof = 1): number {
  if (x.length !== y.length) throw new StatsError(`Arrays differ in length (${x.length} vs ${y.length}).`);
  const n = x.length;
  if (n - ddof <= 0) return NaN;
  const mx = mean(x);
  const my = mean(y);
  let s = 0;
  for (let i = 0; i < n; i += 1) s += (x[i] - mx) * (y[i] - my);
  return s / (n - ddof);
}

/** Pearson product-moment correlation. `NaN` for n < 2 or a constant input. */
export function pearson(x: ReadonlyArray<number>, y: ReadonlyArray<number>): number {
  if (x.length !== y.length) throw new StatsError(`Arrays differ in length (${x.length} vs ${y.length}).`);
  const n = x.length;
  if (n < 2) return NaN;
  const mx = mean(x);
  const my = mean(y);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = x[i] - mx;
    const dy = y[i] - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  if (!(sxx > 0) || !(syy > 0)) return NaN;
  const r = sxy / Math.sqrt(sxx * syy);
  return Math.max(-1, Math.min(1, r));
}

/** 1-based ranks; ties get the average of the ranks they span ("fractional ranking"). */
export function rank(values: ReadonlyArray<number>): number[] {
  const order = values.map((v, i) => i).sort((a, b) => values[a] - values[b]);
  const ranks = new Array<number>(values.length);
  let i = 0;
  while (i < order.length) {
    let j = i;
    while (j + 1 < order.length && values[order[j + 1]] === values[order[i]]) j += 1;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k += 1) ranks[order[k]] = avg;
    i = j + 1;
  }
  return ranks;
}

/** Spearman rank correlation: Pearson correlation of the (tie-averaged) ranks. */
export function spearman(x: ReadonlyArray<number>, y: ReadonlyArray<number>): number {
  if (x.length !== y.length) throw new StatsError(`Arrays differ in length (${x.length} vs ${y.length}).`);
  return pearson(rank(x), rank(y));
}

/** Correlation by method name. */
export function correlation(x: ReadonlyArray<number>, y: ReadonlyArray<number>, method: CorrelationMethod = 'pearson'): number {
  return method === 'spearman' ? spearman(x, y) : pearson(x, y);
}

export interface CorrelationTest {
  r: number;
  n: number;
  /** t = r·√((n−2)/(1−r²)). */
  t: number;
  df: number;
  /** Two-sided p-value for H0: ρ = 0 (exact for Pearson under normality; approximate for Spearman). */
  pValue: number;
}

/** t-test of a correlation coefficient. */
export function correlationTest(r: number, n: number): CorrelationTest {
  const df = n - 2;
  if (!(df > 0) || !Number.isFinite(r)) return { r, n, t: NaN, df, pValue: NaN };
  if (Math.abs(r) >= 1) return { r, n, t: r > 0 ? Infinity : -Infinity, df, pValue: 0 };
  const t = r * Math.sqrt(df / (1 - r * r));
  return { r, n, t, df, pValue: studentTTwoSidedPValue(t, df) };
}

export interface CorrelationMatrix {
  method: CorrelationMethod;
  /** Square, symmetric; diagonal is 1 unless a column is constant/empty (then NaN). */
  r: number[][];
  /** Pairwise-complete observation counts used for each entry. */
  n: number[][];
}

/** Correlation matrix over columns, using pairwise-complete observations for each pair. */
export function correlationMatrix(
  columns: ReadonlyArray<ReadonlyArray<MaybeNumber>>,
  method: CorrelationMethod = 'pearson',
): CorrelationMatrix {
  const k = columns.length;
  const r = Array.from({ length: k }, () => new Array<number>(k).fill(NaN));
  const n = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (let i = 0; i < k; i += 1) {
    for (let j = i; j < k; j += 1) {
      const pair = pairwiseComplete(columns[i], columns[j]);
      const value = correlation(pair.x, pair.y, method);
      r[i][j] = value;
      r[j][i] = value;
      n[i][j] = pair.x.length;
      n[j][i] = pair.x.length;
    }
  }
  return { method, r, n };
}
