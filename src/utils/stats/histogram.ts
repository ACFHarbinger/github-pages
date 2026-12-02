import { extent, finiteValues, quantileSorted, sortAscending, standardDeviation } from './descriptive';
import type { MaybeNumber } from './errors';

/**
 * Histogram binning with the same edge rules as NumPy's
 * `np.histogram_bin_edges(values, bins=<method>)`: a rule picks a target bin
 * width h, the bin count is ⌈range / h⌉, and the range is split into that many
 * EQUAL bins. Bins are half-open [x0, x1) except the last, which includes max.
 */

export type BinningMethod = 'freedman-diaconis' | 'sturges' | 'scott' | 'sqrt';

export interface HistogramBin {
  x0: number;
  x1: number;
  count: number;
  /** count / n (sums to 1). */
  fraction: number;
  /** count / (n · width) (integrates to 1). */
  density: number;
}

export interface HistogramResult {
  bins: HistogramBin[];
  /** Width shared by every bin. */
  binWidth: number;
  /** Rule actually used (Freedman–Diaconis falls back to Sturges when IQR = 0). */
  method: BinningMethod | 'fixed-count' | 'fixed-width';
  /** Finite observations binned. */
  n: number;
  /** Entries dropped as missing/non-finite. */
  missing: number;
  domain: [number, number];
}

export interface HistogramOptions {
  method?: BinningMethod;
  /** Exact number of bins (overrides `method`). */
  binCount?: number;
  /** Exact bin width (overrides `method`; ignored if `binCount` is set). */
  binWidth?: number;
  /** Range to bin; values outside are ignored. Defaults to the data extent. */
  domain?: [number, number];
  /** Safety cap on the number of bins (default 200). */
  maxBins?: number;
}

/** Freedman–Diaconis width 2·IQR·n^(−1/3) (type-7 quartiles). `NaN` for n < 2. */
export function freedmanDiaconisBinWidth(values: ReadonlyArray<number>): number {
  const n = values.length;
  if (n < 2) return NaN;
  const sorted = sortAscending(values);
  const iqr = quantileSorted(sorted, 0.75) - quantileSorted(sorted, 0.25);
  return 2 * iqr * Math.pow(n, -1 / 3);
}

/** Scott's normal-reference width 3.49·σ·n^(−1/3) (NumPy uses (24√π)^{1/3} ≈ 3.4908). */
export function scottBinWidth(values: ReadonlyArray<number>): number {
  const n = values.length;
  if (n < 2) return NaN;
  return Math.cbrt((24 * Math.sqrt(Math.PI)) / n) * standardDeviation(values, 0);
}

/** Sturges' rule: ⌈log2 n⌉ + 1 bins. */
export function sturgesBinCount(n: number): number {
  return n <= 1 ? 1 : Math.ceil(Math.log2(n) + 1);
}

function countForMethod(method: BinningMethod, values: number[], range: number): { count: number; used: BinningMethod } {
  const n = values.length;
  const fromWidth = (w: number) => (w > 0 && Number.isFinite(w) ? Math.ceil(range / w) : NaN);
  switch (method) {
    case 'sturges':
      return { count: Math.ceil(range / (range / (Math.log2(n) + 1))), used: 'sturges' };
    case 'sqrt':
      return { count: Math.ceil(range / (range / Math.sqrt(n))), used: 'sqrt' };
    case 'scott': {
      const c = fromWidth(scottBinWidth(values));
      return Number.isFinite(c) ? { count: c, used: 'scott' } : { count: sturgesBinCount(n), used: 'sturges' };
    }
    case 'freedman-diaconis':
    default: {
      const c = fromWidth(freedmanDiaconisBinWidth(values));
      return Number.isFinite(c) ? { count: c, used: 'freedman-diaconis' } : { count: sturgesBinCount(n), used: 'sturges' };
    }
  }
}

/** Equal-width bin edges (`count + 1` values) over `[lo, hi]`, like `np.linspace`. */
export function binEdges(lo: number, hi: number, count: number): number[] {
  const edges = new Array<number>(count + 1);
  const step = (hi - lo) / count;
  for (let i = 0; i <= count; i += 1) edges[i] = lo + i * step;
  edges[count] = hi;
  return edges;
}

/** Bins finite values; missing entries are counted in `missing`, not binned. */
export function histogram(values: ReadonlyArray<MaybeNumber>, options: HistogramOptions = {}): HistogramResult {
  const clean = finiteValues(values);
  const missing = values.length - clean.length;
  const maxBins = Math.max(1, options.maxBins ?? 200);
  const [dataLo, dataHi] = extent(clean);
  let [lo, hi] = options.domain ?? [dataLo, dataHi];
  const inRange = options.domain ? clean.filter((v) => v >= lo && v <= hi) : clean;
  const n = inRange.length;

  if (n === 0 || !Number.isFinite(lo) || !Number.isFinite(hi)) {
    return { bins: [], binWidth: NaN, method: options.method ?? 'freedman-diaconis', n: 0, missing, domain: [NaN, NaN] };
  }
  if (hi === lo) {
    // Same convention as NumPy for a degenerate range.
    lo -= 0.5;
    hi += 0.5;
  }
  const range = hi - lo;

  let count: number;
  let method: HistogramResult['method'];
  if (options.binCount !== undefined) {
    count = Math.max(1, Math.round(options.binCount));
    method = 'fixed-count';
  } else if (options.binWidth !== undefined && options.binWidth > 0) {
    count = Math.max(1, Math.ceil(range / options.binWidth));
    method = 'fixed-width';
  } else {
    const chosen = countForMethod(options.method ?? 'freedman-diaconis', inRange, range);
    count = Math.max(1, chosen.count);
    method = chosen.used;
  }
  count = Math.min(count, maxBins);

  const edges = binEdges(lo, hi, count);
  const width = range / count;
  const counts = new Array<number>(count).fill(0);
  for (const v of inRange) {
    let idx = Math.floor((v - lo) / width);
    if (idx >= count) idx = count - 1; // right edge belongs to the last bin
    if (idx < 0) idx = 0;
    // Guard against floating-point edge placement.
    while (idx > 0 && v < edges[idx]) idx -= 1;
    while (idx < count - 1 && v >= edges[idx + 1]) idx += 1;
    counts[idx] += 1;
  }

  const bins = counts.map((c, i) => ({
    x0: edges[i],
    x1: edges[i + 1],
    count: c,
    fraction: c / n,
    density: c / (n * width),
  }));
  return { bins, binWidth: width, method, n, missing, domain: [lo, hi] };
}
