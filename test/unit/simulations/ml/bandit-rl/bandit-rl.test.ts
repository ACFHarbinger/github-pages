import { describe, expect, it } from 'vitest';
import { createRng } from '@/src/simulations/ml/rng';
import {
  BANDIT_ALGOS,
  advanceBandit,
  betaPdf,
  chooseArm,
  initBandit,
  logGamma,
  makeArms,
  posterior,
  pullFractions,
  runBandit,
  sampleBeta,
  ucb1Index,
  validateConfig,
  type BanditConfig,
} from '@/src/simulations/ml/bandit-rl';

const easy: BanditConfig = { kind: 'bernoulli', means: [0.9, 0.1], horizon: 2000, runs: 20, epsilon: 0.1, seed: 11 };

describe('UCB1 index', () => {
  it('is mean + sqrt(2 ln t / n)', () => {
    expect(ucb1Index(0.5, 4, 100)).toBeCloseTo(0.5 + Math.sqrt((2 * Math.log(100)) / 4), 12);
    expect(ucb1Index(0.2, 1, 1)).toBe(0.2);
    expect(ucb1Index(0.2, 0, 10)).toBe(Infinity);
  });

  it('makes UCB1 pull every arm once first', () => {
    const rng = createRng(1);
    const counts = [1, 0, 1];
    const sums = [1, 0, 1];
    expect(chooseArm('ucb1', 'bernoulli', counts, sums, 3, 0, rng)).toBe(1);
  });
});

describe('bandit runs', () => {
  it('is deterministic for a seed and changes with it', () => {
    const a = runBandit({ ...easy, horizon: 200, runs: 3 });
    const b = runBandit({ ...easy, horizon: 200, runs: 3 });
    const c = runBandit({ ...easy, horizon: 200, runs: 3, seed: 12 });
    expect(a).toEqual(b);
    expect(a.curves.thompson).not.toEqual(c.curves.thompson);
  });

  it('gives the same result in one batch or many', () => {
    const cfg = { ...easy, horizon: 150, runs: 2 };
    let st = initBandit(cfg);
    for (let i = 0; i < 15; i += 1) st = advanceBandit(cfg, st, 10);
    expect(st).toEqual(runBandit(cfg));
    expect(advanceBandit(cfg, st, 10)).toBe(st);
  });

  it('has non-negative, non-decreasing and sublinear regret on an easy instance', () => {
    const st = runBandit(easy);
    for (const algo of BANDIT_ALGOS) {
      const curve = st.curves[algo];
      expect(curve).toHaveLength(easy.horizon);
      expect(curve[0]).toBeGreaterThanOrEqual(0);
      for (let i = 1; i < curve.length; i += 1) expect(curve[i]).toBeGreaterThanOrEqual(curve[i - 1]);
    }
    // UCB1 and Thompson: logarithmic regret, so doubling the horizon adds far less than double.
    for (const algo of ['ucb1', 'thompson'] as const) {
      const curve = st.curves[algo];
      expect(curve[1999]).toBeLessThan(1.6 * curve[999]);
      expect(curve[1999] / 2000).toBeLessThan(curve[99] / 100);
    }
    // Epsilon-greedy with fixed epsilon pays about epsilon * gap / 2 per pull forever (linear), but still beats uniform play.
    expect(st.curves['eps-greedy'][1999]).toBeLessThan(0.4 * 2000);
  });

  it('pulls the best arm most often', () => {
    const fractions = pullFractions(runBandit(easy));
    for (const row of fractions) {
      expect(row[0]).toBeGreaterThan(0.9);
      expect(row[0] + row[1]).toBeCloseTo(1, 10);
    }
  });

  it('runs Gaussian arms too', () => {
    const cfg: BanditConfig = { kind: 'gaussian', means: [0, 1, 0.5], horizon: 300, runs: 4, epsilon: 0.1, seed: 3 };
    const st = runBandit(cfg);
    for (const algo of BANDIT_ALGOS) expect(st.curves[algo][299]).toBeGreaterThanOrEqual(0);
  });
});

describe('posteriors and sampling', () => {
  it('uses Beta(1 + successes, 1 + failures) and a conjugate normal', () => {
    expect(posterior('bernoulli', 10, 7)).toEqual({ kind: 'beta', a: 8, b: 4 });
    const p = posterior('gaussian', 3, 6);
    expect(p).toEqual({ kind: 'normal', mean: 6 / 4, sd: 0.5 });
  });

  it('computes log-gamma and the Beta density', () => {
    expect(logGamma(5)).toBeCloseTo(Math.log(24), 10);
    expect(betaPdf(0.5, 2, 2)).toBeCloseTo(1.5, 10);
    expect(betaPdf(0.3, 1, 1)).toBeCloseTo(1, 10);
  });

  it('samples Beta with the right mean', () => {
    const rng = createRng(5);
    let s = 0;
    const n = 4000;
    for (let i = 0; i < n; i += 1) s += sampleBeta(3, 7, rng);
    expect(s / n).toBeCloseTo(0.3, 1);
  });
});

describe('config helpers', () => {
  it('makes seeded arms in range', () => {
    const arms = makeArms('bernoulli', 6, 1);
    expect(arms).toEqual(makeArms('bernoulli', 6, 1));
    expect(arms.every((m) => m >= 0.05 && m <= 0.95)).toBe(true);
  });

  it('rejects invalid configurations', () => {
    expect(validateConfig({ ...easy, means: [0.5] })).toMatch(/two arms/);
    expect(validateConfig({ ...easy, means: [0.5, 1.5] })).toMatch(/between 0 and 1/);
    expect(validateConfig(easy)).toBeNull();
  });
});
