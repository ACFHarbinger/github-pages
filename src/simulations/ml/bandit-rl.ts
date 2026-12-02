/**
 * k-armed bandits: epsilon-greedy, UCB1 and Thompson sampling run side by
 * side on the same seeded arms, averaged over several independent runs.
 *
 * Pure and seeded (no React, no DOM, no Math.random). Each (algorithm, run)
 * pair draws from its own stream, derived from the seed and a label, so all
 * algorithms face identical arms and adding one never reshuffles another.
 *
 * Regret is pseudo-regret: sum over pulls of (best mean - pulled arm's mean).
 * It is non-negative by construction and has no reward noise.
 */
import { createRng, hashString, type Rng } from './rng';

export type ArmKind = 'bernoulli' | 'gaussian';
export type BanditAlgo = 'eps-greedy' | 'ucb1' | 'thompson';

export const BANDIT_ALGOS: readonly BanditAlgo[] = ['eps-greedy', 'ucb1', 'thompson'];

export const ALGO_LABELS: Record<BanditAlgo, string> = {
  'eps-greedy': 'ε-greedy',
  ucb1: 'UCB1',
  thompson: 'Thompson sampling',
};

export interface BanditConfig {
  kind: ArmKind;
  /** Arm means: success probabilities (Bernoulli) or reward means with unit variance (Gaussian). */
  means: readonly number[];
  /** Pulls per run. */
  horizon: number;
  /** Independent runs averaged together. */
  runs: number;
  /** Exploration rate for epsilon-greedy. */
  epsilon: number;
  seed: number;
}

/** Reward noise for Gaussian arms (and the known variance Thompson assumes). */
export const GAUSSIAN_SD = 1;

/** Seeded arm means: Bernoulli in [0.05, 0.95], Gaussian ~ N(0, 1). */
export function makeArms(kind: ArmKind, k: number, seed: number): number[] {
  const rng = createRng((seed ^ hashString(`arms:${kind}`)) >>> 0);
  return Array.from({ length: k }, () => (kind === 'bernoulli' ? Number(rng.uniform(0.05, 0.95).toFixed(3)) : Number(rng.gaussian(0, 1).toFixed(3))));
}

/** UCB1 index (Auer et al. 2002): mean + sqrt(2 ln t / n). Unpulled arms get +Infinity. */
export function ucb1Index(mean: number, n: number, t: number): number {
  if (n <= 0) return Infinity;
  return mean + Math.sqrt((2 * Math.log(Math.max(1, t))) / n);
}

/** Gamma(shape, 1) sample (Marsaglia & Tsang 2000), with the shape < 1 boost. */
export function sampleGamma(shape: number, rng: Rng): number {
  if (!(shape > 0)) throw new RangeError(`sampleGamma needs shape > 0, got ${shape}`);
  if (shape < 1) return sampleGamma(shape + 1, rng) * (1 - rng.next()) ** (1 / shape);
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number;
    let v: number;
    do {
      x = rng.gaussian();
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = 1 - rng.next();
    if (u < 1 - 0.0331 * x ** 4) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

export function sampleBeta(a: number, b: number, rng: Rng): number {
  const x = sampleGamma(a, rng);
  const y = sampleGamma(b, rng);
  return x / (x + y);
}

/** ln Gamma(z) for z > 0 (Lanczos, g = 7). */
export function logGamma(z: number): number {
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  const x = z - 1;
  let a = c[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i += 1) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

export function betaPdf(x: number, a: number, b: number): number {
  if (x <= 0 || x >= 1) return 0;
  const logB = logGamma(a) + logGamma(b) - logGamma(a + b);
  return Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x) - logB);
}

export function normalPdf(x: number, mean: number, sd: number): number {
  const z = (x - mean) / sd;
  return Math.exp(-0.5 * z * z) / (sd * Math.sqrt(2 * Math.PI));
}

/** Posterior for one arm. Bernoulli: Beta(1 + successes, 1 + failures). Gaussian: N(mean, sd) from a N(0, 1) prior and known unit noise. */
export type Posterior = { kind: 'beta'; a: number; b: number } | { kind: 'normal'; mean: number; sd: number };

export function posterior(kind: ArmKind, count: number, sum: number): Posterior {
  if (kind === 'bernoulli') return { kind: 'beta', a: 1 + sum, b: 1 + count - sum };
  const precision = 1 + count / (GAUSSIAN_SD * GAUSSIAN_SD);
  return { kind: 'normal', mean: sum / (GAUSSIAN_SD * GAUSSIAN_SD) / precision, sd: 1 / Math.sqrt(precision) };
}

export function posteriorPdf(p: Posterior, x: number): number {
  return p.kind === 'beta' ? betaPdf(x, p.a, p.b) : normalPdf(x, p.mean, p.sd);
}

interface AgentState {
  rngState: number;
  counts: number[];
  sums: number[];
}

export interface BanditRunState {
  /** Pulls completed in every run. */
  t: number;
  /** agents[algo][run]. */
  agents: Record<BanditAlgo, AgentState[]>;
  /** Average cumulative pseudo-regret after each pull: curves[algo][t - 1]. */
  curves: Record<BanditAlgo, number[]>;
  /** Sum over runs of the current cumulative pseudo-regret. */
  totalRegret: Record<BanditAlgo, number>;
}

function streamSeed(seed: number, algo: BanditAlgo, run: number): number {
  return (seed ^ hashString(`${algo}:${run}`)) >>> 0;
}

export function validateConfig(config: BanditConfig): string | null {
  if (config.means.length < 2) return 'A bandit needs at least two arms.';
  if (!config.means.every(Number.isFinite)) return 'Arm means must be finite numbers.';
  if (config.kind === 'bernoulli' && !config.means.every((m) => m >= 0 && m <= 1)) return 'Bernoulli arm means must lie between 0 and 1.';
  if (!(config.horizon >= 1) || !(config.runs >= 1)) return 'Horizon and runs must be at least 1.';
  return null;
}

export function initBandit(config: BanditConfig): BanditRunState {
  const k = config.means.length;
  const agents = {} as Record<BanditAlgo, AgentState[]>;
  const curves = {} as Record<BanditAlgo, number[]>;
  const totalRegret = {} as Record<BanditAlgo, number>;
  for (const algo of BANDIT_ALGOS) {
    agents[algo] = Array.from({ length: config.runs }, (_, run) => ({
      rngState: createRng(streamSeed(config.seed, algo, run)).getState(),
      counts: new Array<number>(k).fill(0),
      sums: new Array<number>(k).fill(0),
    }));
    curves[algo] = [];
    totalRegret[algo] = 0;
  }
  return { t: 0, agents, curves, totalRegret };
}

function argmaxRandomTie(values: readonly number[], rng: Rng): number {
  let best = -Infinity;
  const ties: number[] = [];
  values.forEach((v, i) => {
    if (v > best) {
      best = v;
      ties.length = 0;
      ties.push(i);
    } else if (v === best) ties.push(i);
  });
  return ties.length === 1 ? ties[0] : ties[rng.int(ties.length)];
}

/** Which arm an agent pulls at time t (1-based). */
export function chooseArm(algo: BanditAlgo, kind: ArmKind, counts: readonly number[], sums: readonly number[], t: number, epsilon: number, rng: Rng): number {
  const k = counts.length;
  if (algo === 'eps-greedy') {
    if (rng.next() < epsilon) return rng.int(k);
    return argmaxRandomTie(counts.map((n, i) => (n > 0 ? sums[i] / n : 0)), rng);
  }
  if (algo === 'ucb1') {
    return argmaxRandomTie(counts.map((n, i) => ucb1Index(n > 0 ? sums[i] / n : 0, n, t)), rng);
  }
  const samples = counts.map((n, i) => {
    const p = posterior(kind, n, sums[i]);
    return p.kind === 'beta' ? sampleBeta(p.a, p.b, rng) : rng.gaussian(p.mean, p.sd);
  });
  return argmaxRandomTie(samples, rng);
}

function drawReward(kind: ArmKind, mean: number, rng: Rng): number {
  return kind === 'bernoulli' ? (rng.next() < mean ? 1 : 0) : rng.gaussian(mean, GAUSSIAN_SD);
}

/** Advance every agent in every run by up to `pulls` pulls (stops at the horizon). */
export function advanceBandit(config: BanditConfig, state: BanditRunState, pulls: number): BanditRunState {
  const steps = Math.max(0, Math.min(Math.floor(pulls), config.horizon - state.t));
  if (steps === 0) return state;
  const best = Math.max(...config.means);
  const gaps = config.means.map((m) => best - m);
  const agents = {} as Record<BanditAlgo, AgentState[]>;
  const curves = {} as Record<BanditAlgo, number[]>;
  const totalRegret = {} as Record<BanditAlgo, number>;
  for (const algo of BANDIT_ALGOS) {
    const runs = state.agents[algo].map((a) => ({ rngState: a.rngState, counts: a.counts.slice(), sums: a.sums.slice() }));
    const rngs = runs.map((a, run) => createRng(streamSeed(config.seed, algo, run), a.rngState));
    const curve = state.curves[algo].slice();
    let total = state.totalRegret[algo];
    for (let i = 0; i < steps; i += 1) {
      const t = state.t + i + 1;
      for (let run = 0; run < runs.length; run += 1) {
        const agent = runs[run];
        const rng = rngs[run];
        const arm = chooseArm(algo, config.kind, agent.counts, agent.sums, t, config.epsilon, rng);
        agent.counts[arm] += 1;
        agent.sums[arm] += drawReward(config.kind, config.means[arm], rng);
        total += gaps[arm];
      }
      curve.push(total / runs.length);
    }
    runs.forEach((a, run) => {
      a.rngState = rngs[run].getState();
    });
    agents[algo] = runs;
    curves[algo] = curve;
    totalRegret[algo] = total;
  }
  return { t: state.t + steps, agents, curves, totalRegret };
}

/** Fraction of pulls per arm, averaged over runs: pullFractions[algoIndex][arm]. */
export function pullFractions(state: BanditRunState): number[][] {
  return BANDIT_ALGOS.map((algo) => {
    const runs = state.agents[algo];
    const k = runs[0]?.counts.length ?? 0;
    const out = new Array<number>(k).fill(0);
    if (state.t === 0) return out;
    for (const a of runs) a.counts.forEach((n, i) => (out[i] += n / state.t / runs.length));
    return out;
  });
}

/** Run a whole configuration at once (tests, workers). */
export function runBandit(config: BanditConfig): BanditRunState {
  return advanceBandit(config, initBandit(config), config.horizon);
}
