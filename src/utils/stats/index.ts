/**
 * Framework-neutral statistics for the dataviz lane: pure functions on plain
 * arrays, no DOM, no React, no randomness except the seeded `random` helpers.
 * Every result is plain serializable data so it can cross a worker boundary.
 *
 * Datasets live in `./datasets/*` and are NOT re-exported here, so importing
 * the stats functions never pulls sample data into a bundle.
 */
export { StatsError } from './errors';
export type { MaybeNumber } from './errors';

export {
  describe,
  extent,
  finiteValues,
  interquartileRange,
  kurtosis,
  mean,
  median,
  quantile,
  quantileSorted,
  skewness,
  sortAscending,
  standardDeviation,
  sum,
  variance,
} from './descriptive';
export type { Description, MomentOptions } from './descriptive';

export { binEdges, freedmanDiaconisBinWidth, histogram, scottBinWidth, sturgesBinCount } from './histogram';
export type { BinningMethod, HistogramBin, HistogramOptions, HistogramResult } from './histogram';

export {
  correlation,
  correlationMatrix,
  correlationTest,
  covariance,
  pairwiseComplete,
  pearson,
  rank,
  spearman,
} from './correlation';
export type { CorrelationMatrix, CorrelationMethod, CorrelationTest } from './correlation';

export {
  erf,
  fSurvival,
  logGamma,
  normalCdf,
  normalPdf,
  normalQuantile,
  regularizedGammaP,
  regularizedGammaQ,
  regularizedIncompleteBeta,
  studentTCdf,
  studentTTwoSidedPValue,
} from './distributions';

export {
  dot,
  identity,
  invertUpperTriangular,
  jacobiEigenSymmetric,
  matMul,
  matVec,
  qrLeastSquares,
  shape,
  solveUpperTriangular,
  transpose,
  zeros,
} from './linalg';
export type { EigenDecomposition, Matrix, QrLeastSquares, ReadonlyMatrix } from './linalg';

export { ols, predictOls, simpleLinearRegression } from './regression';
export type { OlsCoefficient, OlsOptions, OlsResult } from './regression';

export { applyScaling, minMaxScale, standardizeColumns, zScores } from './standardize';
export type { ColumnScaling, StandardizeOptions, StandardizedMatrix } from './standardize';

export { pca, projectPca, variableComponentCorrelations } from './pca';
export type { PcaOptions, PcaResult } from './pca';

export { boxPlotStats } from './boxplot';
export type { BoxPlotStats } from './boxplot';

export { mulberry32, normalSample, normalSamples, sampleIndices, shuffled, uniform } from './random';
export type { Rng } from './random';
