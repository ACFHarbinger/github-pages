import { StatsError } from './errors';
import { jacobiEigenSymmetric, shape } from './linalg';
import type { ReadonlyMatrix } from './linalg';
import { applyScaling, standardizeColumns } from './standardize';

export interface PcaOptions {
  /**
   * Divide each column by its sample sd before the decomposition
   * (correlation-matrix PCA). Recommended when variables have different units.
   * Default false (covariance PCA, like scikit-learn's `PCA`).
   */
  standardize?: boolean;
  /** Number of components to keep in `scores`/`loadings` (default: all). */
  components?: number;
}

/** Serializable PCA result. Component i is a direction in variable space. */
export interface PcaResult {
  sampleCount: number;
  variableCount: number;
  standardized: boolean;
  /** Variance along each component (eigenvalues of the ddof=1 covariance), descending, ALL components. */
  eigenvalues: number[];
  /** eigenvalue / total variance, ALL components (sums to 1). */
  explainedVarianceRatio: number[];
  /** Running sum of `explainedVarianceRatio`. */
  cumulativeVarianceRatio: number[];
  /**
   * Unit eigenvectors, `loadings[component][variable]` (= sklearn `components_`).
   * Sign convention: the largest-magnitude entry of each vector is positive.
   */
  loadings: number[][];
  /** Projected observations, `scores[row][component]`. */
  scores: number[][];
  /** Column means and divisors used before projection. */
  means: number[];
  scales: number[];
  /** Zero-variance columns (when standardizing they are centered but not scaled). */
  constantColumns: number[];
  /** Variance of each (centered, possibly scaled) column: the covariance diagonal. */
  columnVariances: number[];
}

/**
 * Principal component analysis via the covariance (or correlation) matrix and
 * a Jacobi eigen-decomposition. `rows` is n×p with n ≥ 2, p ≥ 1, all finite.
 */
export function pca(rows: ReadonlyMatrix, options: PcaOptions = {}): PcaResult {
  const [n, p] = shape(rows);
  if (n < 2) throw new StatsError('PCA needs at least two observations.');
  if (p < 1) throw new StatsError('PCA needs at least one variable.');
  rows.forEach((row, i) => {
    if (row.some((v) => !Number.isFinite(v))) throw new StatsError(`Row ${i + 1} has a missing or non-finite value.`);
  });
  const standardized = options.standardize ?? false;
  const keep = Math.max(1, Math.min(p, options.components ?? p));
  const scaled = standardizeColumns(rows, { center: true, scale: standardized, ddof: 1 });
  const x = scaled.data;

  const cov: number[][] = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  for (let i = 0; i < n; i += 1) {
    const r = x[i];
    for (let a = 0; a < p; a += 1) {
      const ra = r[a];
      for (let b = a; b < p; b += 1) cov[a][b] += ra * r[b];
    }
  }
  for (let a = 0; a < p; a += 1) {
    for (let b = a; b < p; b += 1) {
      cov[a][b] /= n - 1;
      cov[b][a] = cov[a][b];
    }
  }

  const eig = jacobiEigenSymmetric(cov);
  // Clamp tiny negative eigenvalues produced by rounding on rank-deficient data.
  const eigenvalues = eig.values.map((v) => (v < 0 && v > -1e-12 * Math.max(1, Math.abs(eig.values[0])) ? 0 : v));
  const total = eigenvalues.reduce((s, v) => s + v, 0);
  const explainedVarianceRatio = eigenvalues.map((v) => (total > 0 ? v / total : 0));
  let running = 0;
  const cumulativeVarianceRatio = explainedVarianceRatio.map((v) => (running += v));
  const loadings = eig.vectors.slice(0, keep);
  const scores = x.map((row) => loadings.map((vec) => vec.reduce((s, w, j) => s + w * row[j], 0)));

  return {
    sampleCount: n,
    variableCount: p,
    standardized,
    eigenvalues,
    explainedVarianceRatio,
    cumulativeVarianceRatio,
    loadings,
    scores,
    means: scaled.means,
    scales: scaled.scales,
    constantColumns: scaled.constantColumns,
    columnVariances: cov.map((row, j) => row[j]),
  };
}

/** Projects new observations with a fitted PCA (same column order as the fit). */
export function projectPca(result: PcaResult, rows: ReadonlyMatrix): number[][] {
  const x = applyScaling(rows, { means: result.means, scales: result.scales, constantColumns: result.constantColumns });
  return x.map((row) => result.loadings.map((vec) => vec.reduce((s, w, j) => s + w * row[j], 0)));
}

/**
 * Correlation between each variable and each component score ("structure"
 * loadings, the usual biplot arrow / correlation-circle coordinates):
 * `w · √λ / sd(variable)`. Shape: `[component][variable]`.
 */
export function variableComponentCorrelations(result: PcaResult): number[][] {
  return result.loadings.map((vec, c) =>
    vec.map((w, j) => {
      const sd = Math.sqrt(result.columnVariances[j]);
      return sd > 0 ? (w * Math.sqrt(Math.max(0, result.eigenvalues[c]))) / sd : 0;
    }),
  );
}
