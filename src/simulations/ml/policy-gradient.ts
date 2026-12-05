/**
 * REINFORCE, with and without a learned baseline, on the short corridor with
 * switched actions (Sutton & Barto, 2nd ed., Example 13.1).
 *
 * The corridor has three non-terminal states and a goal. Every step pays -1.
 * In states 0 and 2 the actions move left/right as labelled (left at state 0
 * bumps the wall); in state 1 they are reversed. All states look identical
 * to the agent, so the policy is a single probability p of choosing "right":
 * p = sigmoid(theta). The best stochastic policy is not deterministic.
 *
 * Pure and seeded: no React, no DOM, no Math.random.
 */
import { createRng, hashString, type Rng } from './rng';

export type CorridorAction = 0 | 1; // 0 = left, 1 = right
export const CORRIDOR_STATES = 3;
export const GOAL_STATE = 3;

export function sigmoid(x: number): number {
  return x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x));
}

export function logit(p: number): number {
  return Math.log(p / (1 - p));
}

/** Next state after taking `a` in corridor state `s` (0, 1 or 2). */
export function corridorStep(s: number, a: CorridorAction): number {
  if (s === 0) return a === 1 ? 1 : 0;
  if (s === 1) return a === 1 ? 0 : 2; // reversed
  return a === 1 ? GOAL_STATE : 1;
}

/**
 * Exact start-state value of the policy "right with probability p", from the
 * three Bellman equations solved by Gaussian elimination. Equals
 * -2(2 - p) / (p(1 - p)); -Infinity at p = 0 or 1.
 */
export function corridorValue(p: number): number {
  if (!(p > 0 && p < 1)) return -Infinity;
  // Unknowns V0, V1, V2:  V(s) = -1 + sum_a pi(a) V(next).  Rows: A V = b.
  const A = [
    [1 - (1 - p), -p, 0],
    [-p, 1, -(1 - p)],
    [0, -(1 - p), 1],
  ];
  const b = [-1, -1, -1];
  // Gaussian elimination (3x3, no pivoting needed: diagonally dominant enough for p in (0,1)).
  for (let i = 0; i < 3; i += 1) {
    for (let j = i + 1; j < 3; j += 1) {
      const f = A[j][i] / A[i][i];
      for (let c = i; c < 3; c += 1) A[j][c] -= f * A[i][c];
      b[j] -= f * b[i];
    }
  }
  const v = [0, 0, 0];
  for (let i = 2; i >= 0; i -= 1) {
    let s = b[i];
    for (let c = i + 1; c < 3; c += 1) s -= A[i][c] * v[c];
    v[i] = s / A[i][i];
  }
  return v[0];
}

/** Closed form of `corridorValue`. */
export function corridorValueClosedForm(p: number): number {
  return -2 * (2 - p) / (p * (1 - p));
}

/** Best p and its value, found numerically (golden-section search on corridorValue). */
export function optimalCorridorPolicy(): { p: number; value: number } {
  let lo = 0.01;
  let hi = 0.99;
  const g = (Math.sqrt(5) - 1) / 2;
  for (let i = 0; i < 100; i += 1) {
    const a = hi - g * (hi - lo);
    const b = lo + g * (hi - lo);
    if (corridorValue(a) > corridorValue(b)) hi = b;
    else lo = a;
  }
  const p = (lo + hi) / 2;
  return { p, value: corridorValue(p) };
}

/**
 * Score-function (likelihood-ratio) gradient term for a Bernoulli policy with
 * logit theta: (ret - baseline) * d/dtheta log pi(a) = (ret - baseline)(a - p).
 * Used by both REINFORCE and the 2-action bandit estimator.
 */
export function scoreTerm(ret: number, action: CorridorAction, p: number, baseline = 0): number {
  return (ret - baseline) * (action - p);
}

/** Exact gradient of E[r] = p r1 + (1 - p) r0 with respect to the logit: p(1 - p)(r1 - r0). */
export function twoArmAnalyticGradient(theta: number, rewards: readonly [number, number]): number {
  const p = sigmoid(theta);
  return p * (1 - p) * (rewards[1] - rewards[0]);
}

/** One REINFORCE gradient sample on a 2-action bandit: sample a ~ pi, reward r_a (+ optional Gaussian noise). */
export function twoArmGradientSample(theta: number, rewards: readonly [number, number], rng: Rng, noise = 0, baseline = 0): number {
  const p = sigmoid(theta);
  const a: CorridorAction = rng.next() < p ? 1 : 0;
  const r = rewards[a] + (noise > 0 ? rng.gaussian(0, noise) : 0);
  return scoreTerm(r, a, p, baseline);
}

// ---------------------------------------------------------------------------
// REINFORCE on the short corridor
// ---------------------------------------------------------------------------

export interface EpisodeResult {
  actions: CorridorAction[];
  /** Undiscounted return (= -steps). */
  ret: number;
  steps: number;
  truncated: boolean;
}

/** Roll out one episode with p(right) = p, capped at `maxSteps`. */
export function runCorridorEpisode(p: number, rng: Rng, maxSteps: number): EpisodeResult {
  const actions: CorridorAction[] = [];
  let s = 0;
  while (s !== GOAL_STATE && actions.length < maxSteps) {
    const a: CorridorAction = rng.next() < p ? 1 : 0;
    actions.push(a);
    s = corridorStep(s, a);
  }
  return { actions, ret: -actions.length, steps: actions.length, truncated: s !== GOAL_STATE };
}

/**
 * Per-episode gradient estimates (gamma = 1, reward -1 per step, so G_t = -(T - t)):
 * raw = sum_t G_t (A_t - p), withBaseline = sum_t (G_t - b)(A_t - p).
 * Both are computed on the same episode so their variances compare fairly.
 */
export function episodeGradients(actions: readonly CorridorAction[], p: number, baseline: number): { raw: number; withBaseline: number; meanDelta: number } {
  const T = actions.length;
  let raw = 0;
  let withBaseline = 0;
  let deltaSum = 0;
  for (let t = 0; t < T; t += 1) {
    const G = -(T - t);
    raw += scoreTerm(G, actions[t], p);
    withBaseline += scoreTerm(G, actions[t], p, baseline);
    deltaSum += G - baseline;
  }
  return { raw, withBaseline, meanDelta: T > 0 ? deltaSum / T : 0 };
}

export interface ReinforceParams {
  /** Policy step size for the agent without a baseline. */
  alphaPlain: number;
  /** Policy step size for the agent with a baseline. */
  alphaBaseline: number;
  /** Step size of the baseline estimate w, in (0, 1]: w moves this fraction toward the episode's mean return-to-go. */
  alphaW: number;
  maxSteps: number;
}

export interface AgentHistory {
  theta: number;
  /** Baseline estimate (only used by the baseline agent). */
  w: number;
  rngState: number;
  returns: number[];
  /** p(right) after each episode's update. */
  probs: number[];
  /** Per-episode gradient estimate without a baseline (on this agent's episodes). */
  gradRaw: number[];
  /** Per-episode gradient estimate with the current baseline (on this agent's episodes). */
  gradBaseline: number[];
  truncated: number;
}

export interface ReinforceState {
  seed: number;
  episode: number;
  plain: AgentHistory;
  baseline: AgentHistory;
}

function agentSeed(seed: number, label: string): number {
  return (seed ^ hashString(label)) >>> 0;
}

export function initReinforce(seed: number, initialP: number): ReinforceState {
  const theta = logit(Math.min(0.99, Math.max(0.01, initialP)));
  const make = (label: string): AgentHistory => ({
    theta,
    w: 0,
    rngState: createRng(agentSeed(seed, label)).getState(),
    returns: [],
    probs: [],
    gradRaw: [],
    gradBaseline: [],
    truncated: 0,
  });
  return { seed, episode: 0, plain: make('reinforce'), baseline: make('reinforce-baseline') };
}

function trainAgent(agent: AgentHistory, seed: number, label: string, useBaseline: boolean, params: ReinforceParams): AgentHistory {
  const rng = createRng(agentSeed(seed, label), agent.rngState);
  const p = sigmoid(agent.theta);
  const ep = runCorridorEpisode(p, rng, params.maxSteps);
  const g = episodeGradients(ep.actions, p, agent.w);
  const step = useBaseline ? params.alphaBaseline * g.withBaseline : params.alphaPlain * g.raw;
  // Keep the logit in a sane range so episodes stay finite (p in about [0.0025, 0.9975]).
  const theta = Math.max(-6, Math.min(6, agent.theta + step));
  // The baseline moves a fraction alphaW toward this episode's average return-to-go (stable for alphaW in (0, 1]).
  const w = useBaseline ? agent.w + params.alphaW * g.meanDelta : agent.w;
  return {
    theta,
    w,
    rngState: rng.getState(),
    returns: [...agent.returns, ep.ret],
    probs: [...agent.probs, sigmoid(theta)],
    gradRaw: [...agent.gradRaw, g.raw],
    gradBaseline: [...agent.gradBaseline, g.withBaseline],
    truncated: agent.truncated + (ep.truncated ? 1 : 0),
  };
}

/** Run one episode (and one update) for each agent. */
export function reinforceEpisode(state: ReinforceState, params: ReinforceParams): ReinforceState {
  return {
    seed: state.seed,
    episode: state.episode + 1,
    plain: trainAgent(state.plain, state.seed, 'reinforce', false, params),
    baseline: trainAgent(state.baseline, state.seed, 'reinforce-baseline', true, params),
  };
}

export function reinforceEpisodes(state: ReinforceState, params: ReinforceParams, n: number): ReinforceState {
  let next = state;
  for (let i = 0; i < n; i += 1) next = reinforceEpisode(next, params);
  return next;
}

/** Sample variance of the last `window` values at each index (NaN until two values exist). */
export function rollingVariance(values: readonly number[], window: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < values.length; i += 1) {
    const start = Math.max(0, i - window + 1);
    const n = i - start + 1;
    if (n < 2) {
      out.push(Number.NaN);
      continue;
    }
    let mean = 0;
    for (let j = start; j <= i; j += 1) mean += values[j];
    mean /= n;
    let ss = 0;
    for (let j = start; j <= i; j += 1) ss += (values[j] - mean) ** 2;
    out.push(ss / (n - 1));
  }
  return out;
}

/** Trailing moving average with window `window`. */
export function movingAverage(values: readonly number[], window: number): number[] {
  const out: number[] = [];
  let acc = 0;
  for (let i = 0; i < values.length; i += 1) {
    acc += values[i];
    if (i >= window) acc -= values[i - window];
    out.push(acc / Math.min(window, i + 1));
  }
  return out;
}
