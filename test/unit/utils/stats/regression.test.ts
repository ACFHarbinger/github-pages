import { describe, expect, it } from 'vitest';
import { ols, predictOls, simpleLinearRegression, StatsError } from '@/src/utils/stats';
import { ANSCOMBE } from '@/src/utils/stats/datasets/anscombe';
import { IRIS } from '@/src/utils/stats/datasets/iris';

// References: statsmodels 0.14.6 `sm.OLS(y, sm.add_constant(X)).fit()`; the
// Anscombe I values also match R's `summary(lm(y1 ~ x1, anscombe))`.
describe('ordinary least squares', () => {
  it('reproduces the classic Anscombe I fit (y ≈ 3.00 + 0.500x)', () => {
    const [set] = ANSCOMBE;
    const fit = simpleLinearRegression(set.x, set.y);
    const [b0, b1] = fit.coefficients;
    expect(b0.name).toBe('(Intercept)');
    expect(b1.name).toBe('x');
    expect(b0.estimate).toBeCloseTo(3.0000909090909076, 10);
    expect(b1.estimate).toBeCloseTo(0.5000909090909093, 10);
    expect(b0.standardError).toBeCloseTo(1.1247467908086437, 10);
    expect(b1.standardError).toBeCloseTo(0.1179055005956341, 10);
    expect(b0.tStatistic).toBeCloseTo(2.667347827624361, 9);
    expect(b1.tStatistic).toBeCloseTo(4.2414552888928325, 9);
    expect(b0.pValue).toBeCloseTo(0.02573405139916249, 10);
    expect(b1.pValue).toBeCloseTo(0.002169628873078792, 10);
    expect(fit.rSquared).toBeCloseTo(0.666542459508775, 10);
    expect(fit.adjustedRSquared).toBeCloseTo(0.6294916216764166, 10);
    expect(fit.fStatistic).toBeCloseTo(17.989942967676978, 8);
    expect(fit.fPValue).toBeCloseTo(0.002169628873078794, 10);
    expect(fit.residualStandardError).toBeCloseTo(1.236603322726321, 10);
    expect(fit.dfResidual).toBe(9);
    expect(fit.dfModel).toBe(1);
  });

  it('gives all four Anscombe sets nearly the same line and R²', () => {
    for (const set of ANSCOMBE) {
      const fit = simpleLinearRegression(set.x, set.y);
      expect(fit.coefficients[0].estimate).toBeCloseTo(3, 2);
      expect(fit.coefficients[1].estimate).toBeCloseTo(0.5, 2);
      expect(fit.rSquared).toBeCloseTo(0.67, 2);
    }
  });

  it('fits a multiple regression on Iris (petal width on the other three)', () => {
    const x = IRIS.map((r) => [r.sepalLength, r.sepalWidth, r.petalLength]);
    const y = IRIS.map((r) => r.petalWidth);
    const fit = ols(x, y, { names: ['sepalLength', 'sepalWidth', 'petalLength'] });
    const expected = [-0.24030738911225602, -0.20726607375742673, 0.22282854386093012, 0.5240831147784292];
    const expectedSe = [0.17836974630352675, 0.04750617515115819, 0.048938039825362344, 0.024491344016766937];
    fit.coefficients.forEach((c, i) => {
      expect(c.estimate).toBeCloseTo(expected[i], 10);
      expect(c.standardError).toBeCloseTo(expectedSe[i], 10);
    });
    expect(fit.coefficients[1].pValue).toBeCloseTo(2.4128756861178958e-5, 12);
    expect(fit.coefficients[0].pValue).toBeCloseTo(0.1799891989576389, 8);
    expect(fit.rSquared).toBeCloseTo(0.9378502736046809, 10);
    expect(fit.adjustedRSquared).toBeCloseTo(0.9365732244321743, 10);
    expect(fit.fStatistic).toBeCloseTo(734.3885371022118, 6);
    expect(fit.residualStandardError).toBeCloseTo(0.19196706464676103, 10);
    expect(fit.residuals.reduce((s, v) => s + v, 0)).toBeCloseTo(0, 10);
    expect(fit.fitted[0] + fit.residuals[0]).toBeCloseTo(y[0], 12);
    expect(predictOls(fit, [5.1, 3.5, 1.4])).toBeCloseTo(fit.fitted[0], 12);
  });

  it('supports regression through the origin with uncentered R²', () => {
    const [set] = ANSCOMBE;
    const fit = ols(
      set.x.map((v) => [v]),
      set.y,
      { intercept: false },
    );
    expect(fit.coefficients).toHaveLength(1);
    expect(fit.coefficients[0].estimate).toBeCloseTo(0.7968031968031969, 12);
    expect(fit.coefficients[0].standardError).toBeCloseTo(0.049616380740026604, 12);
    expect(fit.rSquared).toBeCloseTo(0.9626726912067551, 12);
  });

  it('rejects collinear predictors, missing values and too few rows', () => {
    expect(() =>
      ols(
        [
          [1, 2],
          [2, 4],
          [3, 6],
          [4, 8],
        ],
        [1, 2, 3, 5],
      ),
    ).toThrow(/collinear/);
    expect(() => simpleLinearRegression([1, 2, NaN, 4], [1, 2, 3, 4])).toThrow(StatsError);
    expect(() => simpleLinearRegression([1, 2], [1, 2])).toThrow(/more observations/);
    expect(() => simpleLinearRegression([1, 2, 3], [1, 2])).toThrow(StatsError);
    expect(() => simpleLinearRegression([3, 3, 3, 3], [1, 2, 3, 4])).toThrow(/collinear/);
  });
});
