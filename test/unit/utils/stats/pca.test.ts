import { describe, expect, it } from 'vitest';
import {
  jacobiEigenSymmetric,
  matMul,
  pca,
  projectPca,
  standardizeColumns,
  StatsError,
  transpose,
  variableComponentCorrelations,
  zScores,
} from '@/src/utils/stats';
import { irisMatrix } from '@/src/utils/stats/datasets/iris';

// References: scikit-learn 1.7.2 `PCA().fit(iris.data)` (covariance PCA) and
// `np.linalg.eigh(np.corrcoef(iris.data.T))` (standardized PCA).
const COV_EIGENVALUES = [4.22824170603484, 0.2426707479286119, 0.07820950004290811, 0.02383509297344581];
const COV_RATIO = [0.9246187232017341, 0.05306648311706383, 0.017102609807927525, 0.00521218387327465];
const COV_ABS_COMPONENTS = [
  [0.36138659178536503, 0.08452251406457323, 0.8566706059498357, 0.3582891971515514],
  [0.6565887712868267, 0.7301614347850441, 0.17337266279585187, 0.0754810199174412],
  [0.5820298513060406, 0.5979108301000163, 0.07623607582089935, 0.5458314320201875],
  [0.31548719290405713, 0.3197231036662191, 0.4798389869946453, 0.7536574252639666],
];
const STD_EIGENVALUES = [2.918497816531996, 0.9140304714680713, 0.14675687557131506, 0.020714836428619727];
const STD_RATIO = [0.7296244541329987, 0.2285076178670177, 0.03668921889282875, 0.005178709107154929];

describe('Jacobi eigen-decomposition', () => {
  it('solves a 2×2 example exactly', () => {
    const { values, vectors } = jacobiEigenSymmetric([
      [2, 1],
      [1, 2],
    ]);
    expect(values[0]).toBeCloseTo(3, 14);
    expect(values[1]).toBeCloseTo(1, 14);
    expect(Math.abs(vectors[0][0])).toBeCloseTo(Math.SQRT1_2, 14);
    expect(Math.abs(vectors[0][1])).toBeCloseTo(Math.SQRT1_2, 14);
  });

  it('satisfies A·v = λ·v with orthonormal vectors on a 4×4 matrix', () => {
    const a = [
      [4, 1, -2, 2],
      [1, 2, 0, 1],
      [-2, 0, 3, -2],
      [2, 1, -2, -1],
    ];
    const { values, vectors } = jacobiEigenSymmetric(a);
    const trace = 4 + 2 + 3 - 1;
    expect(values.reduce((s, v) => s + v, 0)).toBeCloseTo(trace, 12);
    vectors.forEach((v, i) => {
      const av = a.map((row) => row.reduce((s, x, j) => s + x * v[j], 0));
      av.forEach((x, j) => expect(x).toBeCloseTo(values[i] * v[j], 10));
    });
    const gram = matMul(vectors, transpose(vectors));
    gram.forEach((row, i) => row.forEach((x, j) => expect(x).toBeCloseTo(i === j ? 1 : 0, 12)));
    for (let i = 1; i < values.length; i += 1) expect(values[i]).toBeLessThanOrEqual(values[i - 1]);
  });

  it('rejects non-square and non-symmetric input', () => {
    expect(() => jacobiEigenSymmetric([[1, 2]])).toThrow(StatsError);
    expect(() =>
      jacobiEigenSymmetric([
        [1, 2],
        [3, 1],
      ]),
    ).toThrow(/symmetric/);
  });
});

describe('PCA', () => {
  it('matches scikit-learn on Iris (covariance PCA)', () => {
    const result = pca(irisMatrix());
    result.eigenvalues.forEach((v, i) => expect(v).toBeCloseTo(COV_EIGENVALUES[i], 11));
    result.explainedVarianceRatio.forEach((v, i) => expect(v).toBeCloseTo(COV_RATIO[i], 12));
    result.loadings.forEach((vec, i) => vec.forEach((w, j) => expect(Math.abs(w)).toBeCloseTo(COV_ABS_COMPONENTS[i][j], 9)));
    expect(result.cumulativeVarianceRatio[3]).toBeCloseTo(1, 12);
    expect(result.scores).toHaveLength(150);
    expect(result.scores[0]).toHaveLength(4);
  });

  it('matches correlation-matrix eigenvalues when standardized', () => {
    const result = pca(irisMatrix(), { standardize: true, components: 2 });
    result.eigenvalues.forEach((v, i) => expect(v).toBeCloseTo(STD_EIGENVALUES[i], 11));
    result.explainedVarianceRatio.forEach((v, i) => expect(v).toBeCloseTo(STD_RATIO[i], 12));
    expect(result.loadings).toHaveLength(2);
    expect(result.scores[0]).toHaveLength(2);
    expect(result.standardized).toBe(true);
  });

  it('produces scores whose variances are the eigenvalues and which are uncorrelated', () => {
    const result = pca(irisMatrix());
    const n = result.sampleCount;
    for (let c = 0; c < 4; c += 1) {
      const col = result.scores.map((r) => r[c]);
      const m = col.reduce((s, v) => s + v, 0) / n;
      expect(m).toBeCloseTo(0, 12);
      const v = col.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1);
      expect(v).toBeCloseTo(result.eigenvalues[c], 10);
    }
    const c01 = result.scores.reduce((s, r) => s + r[0] * r[1], 0) / (n - 1);
    expect(c01).toBeCloseTo(0, 10);
  });

  it('uses a deterministic sign convention and projects new rows consistently', () => {
    const result = pca(irisMatrix());
    result.loadings.forEach((vec) => {
      const maxAbs = vec.reduce((m, w) => (Math.abs(w) > Math.abs(m) ? w : m), 0);
      expect(maxAbs).toBeGreaterThan(0);
    });
    const projected = projectPca(result, irisMatrix().slice(0, 3));
    projected.forEach((row, i) => row.forEach((v, c) => expect(v).toBeCloseTo(result.scores[i][c], 12)));
  });

  it('reports variable–component correlations within [−1, 1]', () => {
    const result = pca(irisMatrix(), { standardize: true });
    const corr = variableComponentCorrelations(result);
    corr.flat().forEach((v) => expect(Math.abs(v)).toBeLessThanOrEqual(1 + 1e-12));
    // Each variable's squared correlations over all components sum to 1.
    for (let j = 0; j < 4; j += 1) expect(corr.reduce((s, row) => s + row[j] ** 2, 0)).toBeCloseTo(1, 10);
  });

  it('handles constant columns and rejects bad input', () => {
    const rows = [
      [1, 5, 2],
      [2, 5, 4],
      [3, 5, 7],
    ];
    const result = pca(rows, { standardize: true });
    expect(result.constantColumns).toEqual([1]);
    expect(result.eigenvalues.every((v) => v >= 0)).toBe(true);
    expect(() => pca([[1, 2]])).toThrow(/two observations/);
    expect(() =>
      pca([
        [1, NaN],
        [2, 3],
      ]),
    ).toThrow(StatsError);
  });
});

describe('standardization', () => {
  it('computes z-scores and column scaling', () => {
    const z = zScores([2, 4, 6]);
    expect(z).toEqual([-1, 0, 1]);
    expect(zScores([3, 3, 3])).toEqual([0, 0, 0]);
    const s = standardizeColumns([
      [1, 10],
      [3, 10],
    ]);
    expect(s.means).toEqual([2, 10]);
    expect(s.constantColumns).toEqual([1]);
    expect(s.data[0][0]).toBeCloseTo(-Math.SQRT1_2, 12);
    expect(s.data[0][1]).toBe(0);
  });
});
