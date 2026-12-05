import { finiteValues, mean, quantileSorted, sortAscending } from './descriptive';
import type { MaybeNumber } from './errors';

export interface BoxPlotStats {
  n: number;
  missing: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  iqr: number;
  mean: number;
  /** Most extreme observation ≥ q1 − k·IQR. */
  lowerWhisker: number;
  /** Most extreme observation ≤ q3 + k·IQR. */
  upperWhisker: number;
  /** Observations beyond the whiskers, ascending. */
  outliers: number[];
}

/**
 * Tukey box-plot statistics with type-7 quartiles (NumPy/pandas/R `quantile`
 * default; R's `boxplot.stats` uses Tukey hinges, which can differ slightly).
 * `whisker` is the IQR multiplier k (default 1.5).
 */
export function boxPlotStats(values: ReadonlyArray<MaybeNumber>, whisker = 1.5): BoxPlotStats {
  const clean = finiteValues(values);
  const sorted = sortAscending(clean);
  const n = sorted.length;
  if (n === 0) {
    return {
      n: 0,
      missing: values.length,
      min: NaN,
      q1: NaN,
      median: NaN,
      q3: NaN,
      max: NaN,
      iqr: NaN,
      mean: NaN,
      lowerWhisker: NaN,
      upperWhisker: NaN,
      outliers: [],
    };
  }
  const q1 = quantileSorted(sorted, 0.25);
  const q3 = quantileSorted(sorted, 0.75);
  const iqr = q3 - q1;
  const lowFence = q1 - whisker * iqr;
  const highFence = q3 + whisker * iqr;
  let lowerWhisker = sorted[0];
  let upperWhisker = sorted[n - 1];
  for (const v of sorted) {
    if (v >= lowFence) {
      lowerWhisker = v;
      break;
    }
  }
  for (let i = n - 1; i >= 0; i -= 1) {
    if (sorted[i] <= highFence) {
      upperWhisker = sorted[i];
      break;
    }
  }
  return {
    n,
    missing: values.length - n,
    min: sorted[0],
    q1,
    median: quantileSorted(sorted, 0.5),
    q3,
    max: sorted[n - 1],
    iqr,
    mean: mean(sorted),
    lowerWhisker,
    upperWhisker,
    outliers: sorted.filter((v) => v < lowFence || v > highFence),
  };
}
