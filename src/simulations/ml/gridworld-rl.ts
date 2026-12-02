/**
 * Tabular gridworld MDP, in-place value iteration and Q-learning.
 *
 * Pure and seeded: no React, no DOM, no Math.random. Every function returns
 * new state objects, so a React reducer (or a worker) can hold them.
 *
 * Dynamics: four actions (up, right, down, left). With probability
 * `1 - slip` the agent moves in the chosen direction; with probability
 * `slip / 2` each it moves in one of the two perpendicular directions.
 * Moving into a wall or off the grid leaves the agent where it is.
 *
 * Rewards: every transition pays `stepReward`; entering a goal or pit also
 * pays that cell's terminal reward (`goalReward` / `pitReward`). Goals and
 * pits are absorbing with value 0.
 */
import { createRng, hashString, type Rng } from './rng';

export type CellKind = 'empty' | 'wall' | 'goal' | 'pit' | 'start';

export const CELL_KINDS: readonly CellKind[] = ['empty', 'wall', 'goal', 'pit', 'start'];

export type Action = 0 | 1 | 2 | 3;
export const ACTIONS: readonly Action[] = [0, 1, 2, 3];
export const ACTION_NAMES = ['up', 'right', 'down', 'left'] as const;
/** Row/column offsets for up, right, down, left. */
export const ACTION_DELTAS: readonly (readonly [number, number])[] = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];

export interface GridWorld {
  rows: number;
  cols: number;
  /** Row-major cell kinds. */
  cells: readonly (readonly CellKind[])[];
  /** Probability of slipping to a perpendicular direction (split evenly), in [0, 1]. */
  slip: number;
  /** Reward paid on every transition (often a small negative "living cost"). */
  stepReward: number;
  /** Extra reward for entering a goal cell. */
  goalReward: number;
  /** Extra reward for entering a pit cell. */
  pitReward: number;
}

export interface Transition {
  next: number;
  prob: number;
  reward: number;
}

export type GridPresetId = 'classic' | 'cliff' | 'open';

export const GRID_PRESETS: readonly GridPresetId[] = ['classic', 'cliff', 'open'];

function parseLayout(layout: readonly string[]): CellKind[][] {
  const map: Record<string, CellKind> = { '.': 'empty', '#': 'wall', G: 'goal', P: 'pit', S: 'start' };
  return layout.map((line) => Array.from(line).map((ch) => map[ch] ?? 'empty'));
}

/**
 * Built-in grids.
 * - `classic`: the 4x3 world from Russell & Norvig (AIMA, ch. 17): one wall,
 *   a +1 goal, a -1 pit, step reward -0.04, 0.8/0.1/0.1 slip.
 * - `cliff`: a cliff-style grid inspired by Sutton & Barto's cliff walking,
 *   simplified so cliff cells are terminal pits (the book's cliff resets to start instead).
 * - `open`: a 5x5 room with a goal, a pit and a short wall.
 */
export function makePreset(id: GridPresetId): GridWorld {
  switch (id) {
    case 'cliff':
      return {
        rows: 4,
        cols: 8,
        cells: parseLayout(['........', '........', '........', 'SPPPPPPG']),
        slip: 0,
        stepReward: -1,
        goalReward: 0,
        pitReward: -100,
      };
    case 'open':
      return {
        rows: 5,
        cols: 5,
        cells: parseLayout(['S....', '.###.', '...P.', '.#...', '...#G']),
        slip: 0.1,
        stepReward: -0.04,
        goalReward: 1,
        pitReward: -1,
      };
    case 'classic':
    default:
      return {
        rows: 3,
        cols: 4,
        cells: parseLayout(['...G', '.#.P', 'S...']),
        slip: 0.2,
        stepReward: -0.04,
        goalReward: 1,
        pitReward: -1,
      };
  }
}

export function isPresetId(value: string | undefined): value is GridPresetId {
  return value !== undefined && (GRID_PRESETS as readonly string[]).includes(value);
}

export function stateCount(grid: GridWorld): number {
  return grid.rows * grid.cols;
}

export function toIndex(grid: GridWorld, row: number, col: number): number {
  return row * grid.cols + col;
}

export function toCell(grid: GridWorld, s: number): { row: number; col: number } {
  return { row: Math.floor(s / grid.cols), col: s % grid.cols };
}

export function kindAt(grid: GridWorld, s: number): CellKind {
  const { row, col } = toCell(grid, s);
  return grid.cells[row][col];
}

export function isTerminalKind(kind: CellKind): boolean {
  return kind === 'goal' || kind === 'pit';
}

export function isTerminal(grid: GridWorld, s: number): boolean {
  return isTerminalKind(kindAt(grid, s));
}

/** States where the agent can act (not walls, not terminal). */
export function isDecisionState(grid: GridWorld, s: number): boolean {
  const kind = kindAt(grid, s);
  return kind !== 'wall' && !isTerminalKind(kind);
}

export function findStart(grid: GridWorld): number | null {
  for (let r = 0; r < grid.rows; r += 1) for (let c = 0; c < grid.cols; c += 1) if (grid.cells[r][c] === 'start') return toIndex(grid, r, c);
  return null;
}

export function countKind(grid: GridWorld, kind: CellKind): number {
  let n = 0;
  for (const row of grid.cells) for (const k of row) if (k === kind) n += 1;
  return n;
}

/** Returns a copy with one cell changed. Placing a start moves the single start cell. */
export function setCell(grid: GridWorld, row: number, col: number, kind: CellKind): GridWorld {
  const cells = grid.cells.map((r, ri) =>
    r.map((k, ci) => {
      if (ri === row && ci === col) return kind;
      if (kind === 'start' && k === 'start') return 'empty';
      return k;
    }),
  );
  return { ...grid, cells };
}

function moveFrom(grid: GridWorld, s: number, a: Action): number {
  const { row, col } = toCell(grid, s);
  const [dr, dc] = ACTION_DELTAS[a];
  const r = row + dr;
  const c = col + dc;
  if (r < 0 || r >= grid.rows || c < 0 || c >= grid.cols) return s;
  if (grid.cells[r][c] === 'wall') return s;
  return toIndex(grid, r, c);
}

function entryReward(grid: GridWorld, next: number): number {
  const kind = kindAt(grid, next);
  if (kind === 'goal') return grid.stepReward + grid.goalReward;
  if (kind === 'pit') return grid.stepReward + grid.pitReward;
  return grid.stepReward;
}

/**
 * Outcome distribution of taking `a` in `s` (merged by next state, so the
 * probabilities sum to 1). Terminal and wall states return no transitions.
 */
export function transitions(grid: GridWorld, s: number, a: Action): Transition[] {
  if (!isDecisionState(grid, s)) return [];
  const slip = Math.min(1, Math.max(0, grid.slip));
  const outcomes: [Action, number][] = [
    [a, 1 - slip],
    [((a + 1) % 4) as Action, slip / 2],
    [((a + 3) % 4) as Action, slip / 2],
  ];
  const merged = new Map<number, number>();
  for (const [dir, p] of outcomes) {
    if (p <= 0) continue;
    const next = moveFrom(grid, s, dir);
    merged.set(next, (merged.get(next) ?? 0) + p);
  }
  return Array.from(merged, ([next, prob]) => ({ next, prob, reward: entryReward(grid, next) }));
}

/** Q(s, a) = sum_{s'} p(s'|s,a) [r + gamma V(s')]. */
export function actionValue(grid: GridWorld, values: readonly number[], s: number, a: Action, gamma: number): number {
  let q = 0;
  for (const t of transitions(grid, s, a)) q += t.prob * (t.reward + gamma * (isTerminal(grid, t.next) ? 0 : values[t.next]));
  return q;
}

export function actionValues(grid: GridWorld, values: readonly number[], s: number, gamma: number): number[] {
  return ACTIONS.map((a) => actionValue(grid, values, s, a, gamma));
}

function argmaxFirst(xs: readonly number[]): number {
  let best = 0;
  for (let i = 1; i < xs.length; i += 1) if (xs[i] > xs[best] + 1e-12) best = i;
  return best;
}

/** Greedy action per state from V (null for walls and terminals). Ties go to the first action (up, right, down, left). */
export function greedyPolicy(grid: GridWorld, values: readonly number[], gamma: number): (Action | null)[] {
  return Array.from({ length: stateCount(grid) }, (_, s) =>
    isDecisionState(grid, s) ? (argmaxFirst(actionValues(grid, values, s, gamma)) as Action) : null,
  );
}

// ---------------------------------------------------------------------------
// Value iteration (in-place, Gauss-Seidel order: row-major over decision states)
// ---------------------------------------------------------------------------

export interface BackupRecord {
  state: number;
  before: number;
  after: number;
  /** Q-values for up, right, down, left that the max was taken over. */
  q: number[];
  best: Action;
}

export interface ValueIterationState {
  values: number[];
  /** Completed sweeps. */
  sweep: number;
  /** Position in the current sweep's state order. */
  cursor: number;
  /** Largest |change| so far in the current sweep. */
  sweepDelta: number;
  /** Largest |change| of each completed sweep. */
  deltas: number[];
  converged: boolean;
  last: BackupRecord | null;
}

export function decisionStates(grid: GridWorld): number[] {
  const out: number[] = [];
  for (let s = 0; s < stateCount(grid); s += 1) if (isDecisionState(grid, s)) out.push(s);
  return out;
}

export function initValueIteration(grid: GridWorld): ValueIterationState {
  return {
    values: new Array<number>(stateCount(grid)).fill(0),
    sweep: 0,
    cursor: 0,
    sweepDelta: 0,
    deltas: [],
    converged: decisionStates(grid).length === 0,
    last: null,
  };
}

/** One Bellman optimality backup of the next state in the sweep order. */
export function backupNext(grid: GridWorld, state: ValueIterationState, gamma: number, tolerance: number): ValueIterationState {
  if (state.converged) return state;
  const order = decisionStates(grid);
  if (order.length === 0) return { ...state, converged: true };
  const s = order[state.cursor];
  const q = actionValues(grid, state.values, s, gamma);
  const best = argmaxFirst(q) as Action;
  const before = state.values[s];
  const after = q[best];
  const values = state.values.slice();
  values[s] = after;
  const sweepDelta = Math.max(state.sweepDelta, Math.abs(after - before));
  const last: BackupRecord = { state: s, before, after, q, best };
  if (state.cursor + 1 < order.length) return { ...state, values, cursor: state.cursor + 1, sweepDelta, last };
  return {
    values,
    sweep: state.sweep + 1,
    cursor: 0,
    sweepDelta: 0,
    deltas: [...state.deltas, sweepDelta],
    converged: sweepDelta < tolerance,
    last,
  };
}

/** Finish the current sweep (or run one full sweep from its start). */
export function sweepOnce(grid: GridWorld, state: ValueIterationState, gamma: number, tolerance: number): ValueIterationState {
  if (state.converged) return state;
  const startSweep = state.sweep;
  let next = state;
  while (!next.converged && next.sweep === startSweep) next = backupNext(grid, next, gamma, tolerance);
  return next;
}

/** Run sweeps until the largest change falls below `tolerance` or `maxSweeps` is reached. */
export function runValueIteration(grid: GridWorld, gamma: number, tolerance = 1e-6, maxSweeps = 1000): ValueIterationState {
  let state = initValueIteration(grid);
  while (!state.converged && state.sweep < maxSweeps) state = sweepOnce(grid, state, gamma, tolerance);
  return state;
}

// ---------------------------------------------------------------------------
// Q-learning (one environment transition per call)
// ---------------------------------------------------------------------------

export interface QLearningParams {
  alpha: number;
  gamma: number;
  epsilon: number;
  /** Episodes are truncated after this many steps. */
  maxEpisodeSteps: number;
}

export interface QLearningState {
  seed: number;
  rngState: number;
  /** Q[s][a]. */
  q: number[][];
  /** Current agent position, or null when the grid has no start cell. */
  position: number | null;
  episode: number;
  stepInEpisode: number;
  episodeReturn: number;
  totalSteps: number;
  /** Undiscounted return of each finished episode. */
  returns: number[];
  lengths: number[];
  /** Whether each finished episode hit `maxEpisodeSteps` instead of a terminal. */
  truncated: boolean[];
  /** The most recent transition, for the readout. */
  last: { from: number; action: Action; to: number; reward: number; explored: boolean } | null;
}

export function initQLearning(grid: GridWorld, seed: number): QLearningState {
  const rng = createRng((seed ^ hashString('q-learning')) >>> 0);
  return {
    seed,
    rngState: rng.getState(),
    q: Array.from({ length: stateCount(grid) }, () => [0, 0, 0, 0]),
    position: findStart(grid),
    episode: 0,
    stepInEpisode: 0,
    episodeReturn: 0,
    totalSteps: 0,
    returns: [],
    lengths: [],
    truncated: [],
    last: null,
  };
}

function sampleTransition(grid: GridWorld, s: number, a: Action, rng: Rng): Transition {
  const ts = transitions(grid, s, a);
  const i = rng.categorical(ts.map((t) => t.prob));
  return ts[i];
}

function epsilonGreedy(qs: readonly number[], epsilon: number, rng: Rng): { action: Action; explored: boolean } {
  if (rng.next() < epsilon) return { action: rng.int(4) as Action, explored: true };
  const max = Math.max(...qs);
  const ties: number[] = [];
  qs.forEach((v, i) => {
    if (Math.abs(v - max) <= 1e-12) ties.push(i);
  });
  return { action: (ties.length === 1 ? ties[0] : ties[rng.int(ties.length)]) as Action, explored: false };
}

/** One Q-learning transition: act epsilon-greedily, observe, update Q(s,a) toward r + gamma max_a' Q(s',a'). */
export function qLearningStep(grid: GridWorld, state: QLearningState, params: QLearningParams): QLearningState {
  const start = findStart(grid);
  if (start === null) return state;
  let s = state.position ?? start;
  if (!isDecisionState(grid, s)) s = start;
  if (!isDecisionState(grid, s)) return state;
  const rng = createRng(state.seed, state.rngState);
  const { action, explored } = epsilonGreedy(state.q[s], params.epsilon, rng);
  const t = sampleTransition(grid, s, action, rng);
  const terminal = isTerminal(grid, t.next);
  const target = t.reward + (terminal ? 0 : params.gamma * Math.max(...state.q[t.next]));
  const q = state.q.slice();
  const row = q[s].slice();
  row[action] += params.alpha * (target - row[action]);
  q[s] = row;
  const stepInEpisode = state.stepInEpisode + 1;
  const episodeReturn = state.episodeReturn + t.reward;
  const truncated = !terminal && stepInEpisode >= params.maxEpisodeSteps;
  const last = { from: s, action, to: t.next, reward: t.reward, explored };
  if (terminal || truncated) {
    return {
      ...state,
      rngState: rng.getState(),
      q,
      position: start,
      episode: state.episode + 1,
      stepInEpisode: 0,
      episodeReturn: 0,
      totalSteps: state.totalSteps + 1,
      returns: [...state.returns, episodeReturn],
      lengths: [...state.lengths, stepInEpisode],
      truncated: [...state.truncated, truncated],
      last,
    };
  }
  return {
    ...state,
    rngState: rng.getState(),
    q,
    position: t.next,
    stepInEpisode,
    episodeReturn,
    totalSteps: state.totalSteps + 1,
    last,
  };
}

export function qLearningSteps(grid: GridWorld, state: QLearningState, params: QLearningParams, n: number): QLearningState {
  let next = state;
  for (let i = 0; i < n; i += 1) next = qLearningStep(grid, next, params);
  return next;
}

/** max_a Q(s, a) per state (0 for walls and terminals). */
export function qStateValues(grid: GridWorld, q: readonly (readonly number[])[]): number[] {
  return q.map((row, s) => (isDecisionState(grid, s) ? Math.max(...row) : 0));
}

/** Greedy action per state from Q (null for walls/terminals and unvisited all-zero rows). */
export function qGreedyPolicy(grid: GridWorld, q: readonly (readonly number[])[]): (Action | null)[] {
  return q.map((row, s) => {
    if (!isDecisionState(grid, s)) return null;
    if (row.every((v) => v === 0)) return null;
    return argmaxFirst(row) as Action;
  });
}
