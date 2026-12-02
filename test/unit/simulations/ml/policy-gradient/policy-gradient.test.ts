import { describe, expect, it } from 'vitest';
import { createRng } from '@/src/simulations/ml/rng';
import {
  corridorStep,
  corridorValue,
  corridorValueClosedForm,
  episodeGradients,
  initReinforce,
  logit,
  movingAverage,
  optimalCorridorPolicy,
  reinforceEpisodes,
  rollingVariance,
  runCorridorEpisode,
  sigmoid,
  twoArmAnalyticGradient,
  twoArmGradientSample,
  type ReinforceParams,
} from '@/src/simulations/ml/policy-gradient';

const params: ReinforceParams = { alphaPlain: 2 ** -12, alphaBaseline: 2 ** -9, alphaW: 0.1, maxSteps: 1000 };

function meanAndSe(xs: readonly number[]): { mean: number; se: number; variance: number } {
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const variance = xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1);
  return { mean, se: Math.sqrt(variance / n), variance };
}

describe('short corridor (Sutton & Barto Example 13.1)', () => {
  it('reverses the actions in the middle state', () => {
    expect(corridorStep(0, 0)).toBe(0);
    expect(corridorStep(0, 1)).toBe(1);
    expect(corridorStep(1, 1)).toBe(0);
    expect(corridorStep(1, 0)).toBe(2);
    expect(corridorStep(2, 1)).toBe(3);
  });

  it('solves the Bellman equations to the closed form -2(2 - p) / (p(1 - p))', () => {
    for (const p of [0.05, 0.3, 0.5, 0.586, 0.9]) expect(corridorValue(p)).toBeCloseTo(corridorValueClosedForm(p), 9);
    expect(corridorValue(0)).toBe(-Infinity);
  });

  it('has its optimum at p = 2 - sqrt(2)', () => {
    const { p, value } = optimalCorridorPolicy();
    expect(p).toBeCloseTo(2 - Math.SQRT2, 5);
    expect(value).toBeCloseTo(corridorValueClosedForm(2 - Math.SQRT2), 8);
    expect(value).toBeCloseTo(-11.657, 3);
  });

  it('matches the analytic value with Monte Carlo episodes', () => {
    const rng = createRng(4);
    const returns = Array.from({ length: 4000 }, () => runCorridorEpisode(0.5, rng, 10_000).ret);
    const { mean, se } = meanAndSe(returns);
    expect(Math.abs(mean - corridorValue(0.5))).toBeLessThan(4 * se);
  });

  it('truncates long episodes', () => {
    const ep = runCorridorEpisode(0.001, createRng(1), 20);
    expect(ep.steps).toBe(20);
    expect(ep.truncated).toBe(true);
  });
});

describe('REINFORCE gradient estimator', () => {
  it('matches the analytic gradient in expectation on a 2-action bandit', () => {
    const rewards: [number, number] = [1, 2];
    for (const theta of [-1, 0, 0.7]) {
      const rng = createRng(100 + Math.round(theta * 10));
      const samples = Array.from({ length: 6000 }, () => twoArmGradientSample(theta, rewards, rng, 0.5));
      const { mean, se } = meanAndSe(samples);
      expect(Math.abs(mean - twoArmAnalyticGradient(theta, rewards))).toBeLessThan(4 * se);
    }
  });

  it('stays unbiased with a baseline and has lower variance', () => {
    const rewards: [number, number] = [5, 6];
    const theta = 0.3;
    const plain = meanAndSe(Array.from({ length: 6000 }, (_, i) => twoArmGradientSample(theta, rewards, createRng(i), 0.2)));
    const based = meanAndSe(Array.from({ length: 6000 }, (_, i) => twoArmGradientSample(theta, rewards, createRng(i), 0.2, 5.5)));
    const exact = twoArmAnalyticGradient(theta, rewards);
    expect(Math.abs(plain.mean - exact)).toBeLessThan(4 * plain.se);
    expect(Math.abs(based.mean - exact)).toBeLessThan(4 * based.se);
    expect(based.variance).toBeLessThan(plain.variance / 10);
  });

  it('computes per-episode estimates with returns-to-go', () => {
    // Episode right, right... from state 0: R -> s1, then L -> s2, then R -> goal. G = -3, -2, -1.
    const g = episodeGradients([1, 0, 1], 0.5, -2);
    expect(g.raw).toBeCloseTo(-3 * 0.5 + -2 * -0.5 + -1 * 0.5, 12);
    expect(g.withBaseline).toBeCloseTo(-1 * 0.5 + 0 + 1 * 0.5, 12);
    expect(g.meanDelta).toBeCloseTo(0, 12);
  });
});

describe('REINFORCE training', () => {
  it('is deterministic for a seed', () => {
    const a = reinforceEpisodes(initReinforce(3, 0.1), params, 50);
    const b = reinforceEpisodes(initReinforce(3, 0.1), params, 50);
    expect(a).toEqual(b);
    expect(a.episode).toBe(50);
    expect(a.plain.probs).toHaveLength(50);
  });

  it('moves p(right) toward the optimum, faster with a baseline', () => {
    const st = reinforceEpisodes(initReinforce(2, 0.1), params, 400);
    const pBase = st.baseline.probs[399];
    const pPlain = st.plain.probs[399];
    expect(pBase).toBeGreaterThan(0.4);
    expect(pBase).toBeLessThan(0.8);
    expect(pPlain).toBeGreaterThan(0.1);
    expect(Math.abs(pBase - optimalCorridorPolicy().p)).toBeLessThan(Math.abs(pPlain - optimalCorridorPolicy().p));
  });

  it('records lower gradient variance with the learned baseline on the same episodes', () => {
    const st = reinforceEpisodes(initReinforce(5, 0.3), params, 300);
    const raw = meanAndSe(st.baseline.gradRaw.slice(100)).variance;
    const based = meanAndSe(st.baseline.gradBaseline.slice(100)).variance;
    expect(based).toBeLessThan(raw);
  });
});

describe('helpers', () => {
  it('inverts sigmoid with logit', () => {
    expect(sigmoid(logit(0.3))).toBeCloseTo(0.3, 12);
    expect(sigmoid(-800)).toBe(0);
  });

  it('computes rolling variance and moving averages', () => {
    const v = rollingVariance([1, 2, 3, 4], 3);
    expect(Number.isNaN(v[0])).toBe(true);
    expect(v[1]).toBeCloseTo(0.5, 12);
    expect(v[3]).toBeCloseTo(1, 12);
    expect(movingAverage([2, 4, 6], 2)).toEqual([2, 3, 5]);
  });
});
