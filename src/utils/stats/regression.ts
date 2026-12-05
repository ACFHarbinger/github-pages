import { mean } from './descriptive';
import { fSurvival, studentTTwoSidedPValue } from './distributions';
import { StatsError } from './errors';
import { invertUpperTriangular, qrLeastSquares, shape } from './linalg';
import type { ReadonlyMatrix } from './linalg';

export interface OlsOptions {
  /** Prepend a column of ones (default true). */
  intercept?: boolean;
  /** Names for the predictor columns (without the intercept). Defaults to `x1, x2, …`. */
  names?: ReadonlyArray<string>;
}

export interface OlsCoefficient {
  /** `(Intercept)` or the predictor name. */
  name: string;
  estimate: number;
  standardError: number;
  tStatistic: number;
  /** Two-sided p-value for H0: coefficient = 0. */
  pValue: number;
}

/**
 * Ordinary least squares fit. Plain data only (serializable), so it can cross
 * a worker boundary. Matches R's `summary(lm(...))` conventions.
 */
export interface OlsResult {
  /** Intercept first (when fitted), then predictors in input order. */
  coefficients: OlsCoefficient[];
  intercept: boolean;
  n: number;
  /** Number of estimated parameters (including the intercept). */
  parameters: number;
  fitted: number[];
  residuals: number[];
  /** Residual sum of squares. */
  rss: number;
  /** Total sum of squares (centered with an intercept, uncentered without, as in R). */
  tss: number;
  rSquared: number;
  adjustedRSquared: number;
  /** √(RSS / dfResidual): "residual standard error" in R. */
  residualStandardError: number;
  dfResidual: number;
  dfModel: number;
  fStatistic: number;
  fPValue: number;
}

function buildDesign(x: ReadonlyMatrix, intercept: boolean): number[][] {
  return x.map((row) => (intercept ? [1, ...row] : row.slice()));
}

/**
 * Multiple linear regression y = Xβ + ε by Householder QR.
 * `x` is n×k (one row per observation, one column per predictor).
 * Throws `StatsError` on mismatched sizes, non-finite values, too few rows,
 * or collinear predictors.
 */
export function ols(x: ReadonlyMatrix, y: ReadonlyArray<number>, options: OlsOptions = {}): OlsResult {
  const intercept = options.intercept ?? true;
  const [n, k] = shape(x);
  if (y.length !== n) throw new StatsError(`y has ${y.length} values; X has ${n} rows.`);
  for (let i = 0; i < n; i += 1) {
    if (!Number.isFinite(y[i]) || x[i].some((v) => !Number.isFinite(v))) {
      throw new StatsError(`Row ${i + 1} has a missing or non-finite value; drop incomplete rows first.`);
    }
  }
  const p = k + (intercept ? 1 : 0);
  if (p === 0) throw new StatsError('The model has no parameters.');
  if (n <= p) throw new StatsError(`Need more observations (${n}) than parameters (${p}).`);
  const names = options.names ?? Array.from({ length: k }, (_, i) => `x${i + 1}`);
  if (names.length !== k) throw new StatsError(`Got ${names.length} names for ${k} predictors.`);

  const design = buildDesign(x, intercept);
  const { beta, r, rss } = qrLeastSquares(design, y);
  const fitted = design.map((row) => row.reduce((s, v, j) => s + v * beta[j], 0));
  const residuals = y.map((v, i) => v - fitted[i]);

  const dfResidual = n - p;
  const dfModel = p - (intercept ? 1 : 0);
  const yMean = mean(y);
  const tss = intercept ? y.reduce((s, v) => s + (v - yMean) ** 2, 0) : y.reduce((s, v) => s + v * v, 0);
  const sigma2 = rss / dfResidual;
  const rInv = invertUpperTriangular(r);
  // diag((XᵀX)⁻¹) = row sums of squares of R⁻¹.
  const coefficients = beta.map((estimate, j) => {
    let d = 0;
    for (let c = j; c < p; c += 1) d += rInv[j][c] * rInv[j][c];
    const standardError = Math.sqrt(sigma2 * d);
    const tStatistic = estimate / standardError;
    return {
      name: intercept ? (j === 0 ? '(Intercept)' : names[j - 1]) : names[j],
      estimate,
      standardError,
      tStatistic,
      pValue: studentTTwoSidedPValue(tStatistic, dfResidual),
    };
  });

  const rSquared = tss > 0 ? 1 - rss / tss : NaN;
  const dfTotal = n - (intercept ? 1 : 0);
  const adjustedRSquared = tss > 0 ? 1 - (1 - rSquared) * (dfTotal / dfResidual) : NaN;
  const fStatistic = dfModel > 0 ? (tss - rss) / dfModel / sigma2 : NaN;

  return {
    coefficients,
    intercept,
    n,
    parameters: p,
    fitted,
    residuals,
    rss,
    tss,
    rSquared,
    adjustedRSquared,
    residualStandardError: Math.sqrt(sigma2),
    dfResidual,
    dfModel,
    fStatistic,
    fPValue: dfModel > 0 ? fSurvival(fStatistic, dfModel, dfResidual) : NaN,
  };
}

/** y = a + b·x convenience wrapper; coefficient names are `(Intercept)` and `xName`. */
export function simpleLinearRegression(x: ReadonlyArray<number>, y: ReadonlyArray<number>, xName = 'x'): OlsResult {
  return ols(
    x.map((v) => [v]),
    y,
    { names: [xName] },
  );
}

/** Prediction for one row of predictor values (without the intercept column). */
export function predictOls(result: OlsResult, row: ReadonlyArray<number>): number {
  const betas = result.coefficients.map((c) => c.estimate);
  const offset = result.intercept ? 1 : 0;
  if (row.length !== betas.length - offset) {
    throw new StatsError(`Expected ${betas.length - offset} predictor values, got ${row.length}.`);
  }
  let y = result.intercept ? betas[0] : 0;
  for (let j = 0; j < row.length; j += 1) y += betas[j + offset] * row[j];
  return y;
}
