import type { MaybeNumber } from './errors';

/**
 * Descriptive statistics. Every function takes plain arrays and never mutates
 * them. Functions that need at least `k` observations return `NaN` below that,
 * so callers can render "—" without try/catch. Use {@link finiteValues} first
 * when the input can contain missing cells.
 */

/** Keeps only finite numbers (drops `null`, `undefined`, `NaN`, `±Infinity`). */
export function finiteValues(values: ReadonlyArray<MaybeNumber>): number[] {
  const out: number[] = [];
  for (const v of values) {
    if (typeof v === 'number' && Number.isFinite(v)) out.push(v);
  }
  return out;
}

/** Neumaier-compensated sum (accurate for long arrays of mixed magnitude). */
export function sum(values: ReadonlyArray<number>): number {
  let total = 0;
  let compensation = 0;
  for (const v of values) {
    const t = total + v;
    if (Math.abs(total) >= Math.abs(v)) compensation += total - t + v;
    else compensation += v - t + total;
    total = t;
  }
  return total + compensation;
}

/** Arithmetic mean; `NaN` for an empty array. */
export function mean(values: ReadonlyArray<number>): number {
  return values.length === 0 ? NaN : sum(values) / values.length;
}

/**
 * Variance with `ddof` delta degrees of freedom (default 1 = sample variance,
 * like R `var` and pandas; pass 0 for the population variance like NumPy's
 * default). Two-pass algorithm. `NaN` when `n - ddof <= 0`.
 */
export function variance(values: ReadonlyArray<number>, ddof = 1): number {
  const n = values.length;
  if (n - ddof <= 0) return NaN;
  const m = mean(values);
  let ss = 0;
  let correction = 0;
  for (const v of values) {
    const d = v - m;
    ss += d * d;
    correction += d;
  }
  // Correction term removes rounding error left in the mean (Chan et al.).
  return (ss - (correction * correction) / n) / (n - ddof);
}

/** Square root of {@link variance}. */
export function standardDeviation(values: ReadonlyArray<number>, ddof = 1): number {
  return Math.sqrt(variance(values, ddof));
}

/** `[min, max]`, or `[NaN, NaN]` for an empty array. Does not spread (safe for huge arrays). */
export function extent(values: ReadonlyArray<number>): [number, number] {
  if (values.length === 0) return [NaN, NaN];
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return [lo, hi];
}

/** A sorted ascending copy. */
export function sortAscending(values: ReadonlyArray<number>): number[] {
  // Typed-array sort is numeric (not lexicographic) and fast.
  return Array.from(Float64Array.from(values).sort());
}

/**
 * Quantile of an ALREADY SORTED array using linear interpolation between
 * order statistics: Hyndman & Fan type 7, the default in R `quantile`,
 * NumPy `percentile` and pandas. `p` in [0, 1].
 */
export function quantileSorted(sorted: ReadonlyArray<number>, p: number): number {
  const n = sorted.length;
  if (n === 0 || !(p >= 0 && p <= 1)) return NaN;
  if (n === 1) return sorted[0];
  const h = (n - 1) * p;
  const lo = Math.floor(h);
  const hi = Math.min(lo + 1, n - 1);
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}

/** Type-7 quantile of an unsorted array (sorts a copy). */
export function quantile(values: ReadonlyArray<number>, p: number): number {
  return quantileSorted(sortAscending(values), p);
}

/** Median (type-7 quantile at 0.5). */
export function median(values: ReadonlyArray<number>): number {
  return quantile(values, 0.5);
}

/** Interquartile range Q3 − Q1 (type-7 quartiles). */
export function interquartileRange(values: ReadonlyArray<number>): number {
  const sorted = sortAscending(values);
  return quantileSorted(sorted, 0.75) - quantileSorted(sorted, 0.25);
}

function centralMoments(values: ReadonlyArray<number>): { n: number; m2: number; m3: number; m4: number } {
  const n = values.length;
  const m = mean(values);
  let s2 = 0;
  let s3 = 0;
  let s4 = 0;
  for (const v of values) {
    const d = v - m;
    const d2 = d * d;
    s2 += d2;
    s3 += d2 * d;
    s4 += d2 * d2;
  }
  return { n, m2: s2 / n, m3: s3 / n, m4: s4 / n };
}

export interface MomentOptions {
  /**
   * `false` (default) returns the bias-adjusted estimator, matching pandas
   * `Series.skew()` / `kurt()` and `scipy.stats.skew(..., bias=False)`.
   * `true` returns the plain moment ratio (SciPy's default).
   */
  bias?: boolean;
}

/**
 * Skewness. Default: adjusted Fisher–Pearson coefficient
 * G1 = g1·√(n(n−1))/(n−2), with g1 = m3 / m2^{3/2}. `NaN` for n < 3
 * (or n < 2 with `bias: true`) and for constant data.
 */
export function skewness(values: ReadonlyArray<number>, options: MomentOptions = {}): number {
  const { n, m2, m3 } = centralMoments(values);
  const bias = options.bias ?? false;
  if (n < (bias ? 2 : 3) || !(m2 > 0)) return NaN;
  const g1 = m3 / Math.pow(m2, 1.5);
  return bias ? g1 : (g1 * Math.sqrt(n * (n - 1))) / (n - 2);
}

/**
 * Excess kurtosis (normal = 0). Default: bias-adjusted G2, matching pandas
 * `kurt()`; `bias: true` gives g2 = m4/m2² − 3. `NaN` for n < 4 or constant data.
 */
export function kurtosis(values: ReadonlyArray<number>, options: MomentOptions = {}): number {
  const { n, m2, m4 } = centralMoments(values);
  const bias = options.bias ?? false;
  if (n < (bias ? 2 : 4) || !(m2 > 0)) return NaN;
  const g2 = m4 / (m2 * m2) - 3;
  return bias ? g2 : (((n + 1) * g2 + 6) * (n - 1)) / ((n - 2) * (n - 3));
}

export interface Description {
  /** Finite observations used. */
  count: number;
  /** Entries dropped because they were missing or non-finite. */
  missing: number;
  mean: number;
  /** Sample standard deviation (ddof = 1). */
  std: number;
  variance: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  iqr: number;
  /** Bias-adjusted (pandas-style) skewness. */
  skewness: number;
  /** Bias-adjusted excess kurtosis. */
  kurtosis: number;
}

/** One-call summary of a column, like pandas `describe()` plus shape statistics. */
export function describe(values: ReadonlyArray<MaybeNumber>): Description {
  const clean = finiteValues(values);
  const sorted = sortAscending(clean);
  const q1 = quantileSorted(sorted, 0.25);
  const q3 = quantileSorted(sorted, 0.75);
  const v = variance(clean);
  return {
    count: clean.length,
    missing: values.length - clean.length,
    mean: mean(clean),
    std: Math.sqrt(v),
    variance: v,
    min: sorted.length ? sorted[0] : NaN,
    q1,
    median: quantileSorted(sorted, 0.5),
    q3,
    max: sorted.length ? sorted[sorted.length - 1] : NaN,
    iqr: q3 - q1,
    skewness: skewness(clean),
    kurtosis: kurtosis(clean),
  };
}
