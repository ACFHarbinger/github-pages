/**
 * First-order optimizers on 2D test functions, for the optimizer playground.
 *
 * Pure and deterministic: no randomness, no React or DOM, so the same code
 * runs in tests, on the main thread and (if ever needed) in a worker. Every
 * update returns a new state object.
 *
 * Update rules (g = gradient at the current point, t = step count from 1):
 *   SGD        x <- x - lr g
 *   Momentum   v <- mu v + g;            x <- x - lr v            (heavy ball, PyTorch form)
 *   Nesterov   v <- mu v - lr grad(x + mu v); x <- x + v           (Sutskever et al. 2013 look-ahead form)
 *   AdaGrad    G <- G + g^2;             x <- x - lr g / (sqrt(G) + eps)
 *   RMSProp    E <- rho E + (1-rho) g^2; x <- x - lr g / (sqrt(E) + eps)
 *   Adam       m <- b1 m + (1-b1) g; v <- b2 v + (1-b2) g^2;
 *              x <- x - lr m_hat / (sqrt(v_hat) + eps), m_hat = m/(1-b1^t), v_hat = v/(1-b2^t)
 *   AdamW      x <- x - lr wd x, then the Adam step (decoupled weight decay, Loshchilov & Hutter)
 */

export type Point2 = readonly [number, number];

export type TestFunctionId = 'quadratic' | 'rosenbrock' | 'himmelblau' | 'rastrigin' | 'beale' | 'saddle';

export type OptimizerId = 'sgd' | 'momentum' | 'nesterov' | 'adagrad' | 'rmsprop' | 'adam' | 'adamw';

export interface TestFunction {
  id: TestFunctionId;
  label: string;
  /** Formula as plain text, shown in the UI. */
  formula: string;
  f: (x: number, y: number) => number;
  grad: (x: number, y: number) => [number, number];
  /** View window [min, max] per axis. */
  xDomain: readonly [number, number];
  yDomain: readonly [number, number];
  /** Known global minimum value, or null when the function is unbounded below (saddle). */
  fMin: number | null;
  /** Known global minimisers (for markers). */
  minima: readonly Point2[];
  defaultStart: Point2;
  /** Default learning rate per optimizer, tuned so the default run is informative on this surface. */
  defaultLr: Readonly<Record<OptimizerId, number>>;
}

export interface OptimizerHyperparams {
  lr: number;
  /** Momentum coefficient mu (momentum, nesterov). */
  momentum: number;
  /** Decay rate rho (rmsprop). */
  rho: number;
  beta1: number;
  beta2: number;
  /** Decoupled weight decay (adamw). */
  weightDecay: number;
  eps: number;
}

export interface OptimizerInfo {
  id: OptimizerId;
  label: string;
  /** Which hyperparameters (besides lr) this optimizer reads. */
  uses: readonly (keyof Omit<OptimizerHyperparams, 'lr' | 'eps'>)[];
}

export const OPTIMIZERS: readonly OptimizerInfo[] = [
  { id: 'sgd', label: 'SGD', uses: [] },
  { id: 'momentum', label: 'Momentum', uses: ['momentum'] },
  { id: 'nesterov', label: 'Nesterov', uses: ['momentum'] },
  { id: 'adagrad', label: 'AdaGrad', uses: [] },
  { id: 'rmsprop', label: 'RMSProp', uses: ['rho'] },
  { id: 'adam', label: 'Adam', uses: ['beta1', 'beta2'] },
  { id: 'adamw', label: 'AdamW', uses: ['beta1', 'beta2', 'weightDecay'] },
];

export const OPTIMIZER_IDS: readonly OptimizerId[] = OPTIMIZERS.map((o) => o.id);

export const DEFAULT_HYPERPARAMS: Omit<OptimizerHyperparams, 'lr'> = {
  momentum: 0.9,
  rho: 0.9,
  beta1: 0.9,
  beta2: 0.999,
  weightDecay: 0.01,
  eps: 1e-8,
};

const sq = (v: number) => v * v;

function lrTable(sgd: number, momentum: number, adagrad: number, rmsprop: number, adam: number): Record<OptimizerId, number> {
  return { sgd, momentum, nesterov: momentum, adagrad, rmsprop, adam, adamw: adam };
}

export const TEST_FUNCTIONS: Readonly<Record<TestFunctionId, TestFunction>> = {
  quadratic: {
    id: 'quadratic',
    label: 'Ill-conditioned quadratic',
    formula: 'f(x, y) = ½ (x² + 20 y²)',
    f: (x, y) => 0.5 * (x * x + 20 * y * y),
    grad: (x, y) => [x, 20 * y],
    xDomain: [-5, 5],
    yDomain: [-3, 3],
    fMin: 0,
    minima: [[0, 0]],
    defaultStart: [-4.5, 2.2],
    defaultLr: lrTable(0.09, 0.02, 0.8, 0.05, 0.1),
  },
  rosenbrock: {
    id: 'rosenbrock',
    label: 'Rosenbrock',
    formula: 'f(x, y) = (1 − x)² + 100 (y − x²)²',
    f: (x, y) => sq(1 - x) + 100 * sq(y - x * x),
    grad: (x, y) => [-2 * (1 - x) - 400 * x * (y - x * x), 200 * (y - x * x)],
    xDomain: [-2, 2],
    yDomain: [-1, 3],
    fMin: 0,
    minima: [[1, 1]],
    defaultStart: [-1.5, 2.5],
    defaultLr: lrTable(0.0015, 0.001, 0.5, 0.01, 0.1),
  },
  himmelblau: {
    id: 'himmelblau',
    label: 'Himmelblau',
    formula: 'f(x, y) = (x² + y − 11)² + (x + y² − 7)²',
    f: (x, y) => sq(x * x + y - 11) + sq(x + y * y - 7),
    grad: (x, y) => {
      const a = x * x + y - 11;
      const b = x + y * y - 7;
      return [4 * x * a + 2 * b, 2 * a + 4 * y * b];
    },
    xDomain: [-5, 5],
    yDomain: [-5, 5],
    fMin: 0,
    minima: [
      [3, 2],
      [-2.805118, 3.131312],
      [-3.77931, -3.283186],
      [3.584428, -1.848126],
    ],
    defaultStart: [-0.5, -0.5],
    defaultLr: lrTable(0.01, 0.002, 1, 0.05, 0.1),
  },
  rastrigin: {
    id: 'rastrigin',
    label: 'Rastrigin',
    formula: 'f(x, y) = 20 + Σ (xᵢ² − 10 cos 2πxᵢ)',
    f: (x, y) => 20 + x * x - 10 * Math.cos(2 * Math.PI * x) + y * y - 10 * Math.cos(2 * Math.PI * y),
    grad: (x, y) => [2 * x + 20 * Math.PI * Math.sin(2 * Math.PI * x), 2 * y + 20 * Math.PI * Math.sin(2 * Math.PI * y)],
    xDomain: [-5.12, 5.12],
    yDomain: [-5.12, 5.12],
    fMin: 0,
    minima: [[0, 0]],
    defaultStart: [3.3, -2.6],
    defaultLr: lrTable(0.002, 0.001, 0.5, 0.05, 0.1),
  },
  beale: {
    id: 'beale',
    label: 'Beale',
    formula: 'f(x, y) = (1.5 − x + xy)² + (2.25 − x + xy²)² + (2.625 − x + xy³)²',
    f: (x, y) => sq(1.5 - x + x * y) + sq(2.25 - x + x * y * y) + sq(2.625 - x + x * y * y * y),
    grad: (x, y) => {
      const a = 1.5 - x + x * y;
      const b = 2.25 - x + x * y * y;
      const c = 2.625 - x + x * y * y * y;
      return [2 * a * (y - 1) + 2 * b * (y * y - 1) + 2 * c * (y * y * y - 1), 2 * a * x + 4 * b * x * y + 6 * c * x * y * y];
    },
    xDomain: [-4.5, 4.5],
    yDomain: [-4.5, 4.5],
    fMin: 0,
    minima: [[3, 0.5]],
    defaultStart: [1, 1.5],
    defaultLr: lrTable(0.002, 0.0005, 0.5, 0.02, 0.05),
  },
  saddle: {
    id: 'saddle',
    label: 'Saddle',
    formula: 'f(x, y) = x² − y²',
    f: (x, y) => x * x - y * y,
    grad: (x, y) => [2 * x, -2 * y],
    xDomain: [-2, 2],
    yDomain: [-2, 2],
    fMin: null,
    minima: [],
    defaultStart: [-1.8, 0.02],
    defaultLr: lrTable(0.05, 0.01, 0.3, 0.02, 0.05),
  },
};

export const TEST_FUNCTION_IDS: readonly TestFunctionId[] = Object.keys(TEST_FUNCTIONS) as TestFunctionId[];

export function isTestFunctionId(value: string | undefined | null): value is TestFunctionId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(TEST_FUNCTIONS, value);
}

export function isOptimizerId(value: string | undefined | null): value is OptimizerId {
  return typeof value === 'string' && (OPTIMIZER_IDS as readonly string[]).includes(value);
}

export type GradFn = (x: number, y: number) => [number, number];

/** Optimizer state for one 2D run: position plus the buffers every rule might need. */
export interface OptimizerState {
  x: number;
  y: number;
  /** First buffer: velocity (momentum/nesterov), first moment m (adam), unused otherwise. */
  m: [number, number];
  /** Second buffer: sum of squares (adagrad), running mean of squares (rmsprop), second moment v (adam). */
  v: [number, number];
  /** Number of updates applied so far. */
  t: number;
}

export function initOptimizerState(start: Point2): OptimizerState {
  return { x: start[0], y: start[1], m: [0, 0], v: [0, 0], t: 0 };
}

/** One update of `id` from `state`, using `grad` (called at the look-ahead point for Nesterov). */
export function optimizerStep(id: OptimizerId, state: OptimizerState, grad: GradFn, hp: OptimizerHyperparams): OptimizerState {
  const { lr, eps } = hp;
  const p = [state.x, state.y];
  const t = state.t + 1;
  switch (id) {
    case 'sgd': {
      const g = grad(p[0], p[1]);
      return { ...state, x: p[0] - lr * g[0], y: p[1] - lr * g[1], t };
    }
    case 'momentum': {
      const g = grad(p[0], p[1]);
      const m: [number, number] = [hp.momentum * state.m[0] + g[0], hp.momentum * state.m[1] + g[1]];
      return { ...state, x: p[0] - lr * m[0], y: p[1] - lr * m[1], m, t };
    }
    case 'nesterov': {
      const g = grad(p[0] + hp.momentum * state.m[0], p[1] + hp.momentum * state.m[1]);
      const m: [number, number] = [hp.momentum * state.m[0] - lr * g[0], hp.momentum * state.m[1] - lr * g[1]];
      return { ...state, x: p[0] + m[0], y: p[1] + m[1], m, t };
    }
    case 'adagrad': {
      const g = grad(p[0], p[1]);
      const v: [number, number] = [state.v[0] + g[0] * g[0], state.v[1] + g[1] * g[1]];
      return { ...state, x: p[0] - (lr * g[0]) / (Math.sqrt(v[0]) + eps), y: p[1] - (lr * g[1]) / (Math.sqrt(v[1]) + eps), v, t };
    }
    case 'rmsprop': {
      const g = grad(p[0], p[1]);
      const v: [number, number] = [hp.rho * state.v[0] + (1 - hp.rho) * g[0] * g[0], hp.rho * state.v[1] + (1 - hp.rho) * g[1] * g[1]];
      return { ...state, x: p[0] - (lr * g[0]) / (Math.sqrt(v[0]) + eps), y: p[1] - (lr * g[1]) / (Math.sqrt(v[1]) + eps), v, t };
    }
    case 'adam':
    case 'adamw': {
      const g = grad(p[0], p[1]);
      const m: [number, number] = [hp.beta1 * state.m[0] + (1 - hp.beta1) * g[0], hp.beta1 * state.m[1] + (1 - hp.beta1) * g[1]];
      const v: [number, number] = [
        hp.beta2 * state.v[0] + (1 - hp.beta2) * g[0] * g[0],
        hp.beta2 * state.v[1] + (1 - hp.beta2) * g[1] * g[1],
      ];
      const c1 = 1 - hp.beta1 ** t;
      const c2 = 1 - hp.beta2 ** t;
      const decay = id === 'adamw' ? 1 - lr * hp.weightDecay : 1;
      const step = (i: 0 | 1) => (lr * (m[i] / c1)) / (Math.sqrt(v[i] / c2) + eps);
      return { ...state, x: p[0] * decay - step(0), y: p[1] * decay - step(1), m, v, t };
    }
    default: {
      const never: never = id;
      throw new Error(`Unknown optimizer ${String(never)}`);
    }
  }
}

export type RunStatus = 'running' | 'converged' | 'diverged' | 'max-steps';

export interface OptimizerRun {
  id: OptimizerId;
  hp: OptimizerHyperparams;
  state: OptimizerState;
  /** Visited points, starting with the start point. */
  path: Point2[];
  /** f at each point of `path`. */
  losses: number[];
  status: RunStatus;
}

export interface PlaygroundState {
  fnId: TestFunctionId;
  start: Point2;
  maxSteps: number;
  runs: OptimizerRun[];
  step: number;
}

export function hyperparamsFor(fn: TestFunction, id: OptimizerId, overrides: Partial<OptimizerHyperparams> = {}): OptimizerHyperparams {
  return { ...DEFAULT_HYPERPARAMS, lr: fn.defaultLr[id], ...overrides };
}

export function createPlayground(
  fnId: TestFunctionId,
  start: Point2,
  optimizers: readonly { id: OptimizerId; hp: OptimizerHyperparams }[],
  maxSteps = 300,
): PlaygroundState {
  const fn = TEST_FUNCTIONS[fnId];
  return {
    fnId,
    start,
    maxSteps,
    step: 0,
    runs: optimizers.map(({ id, hp }) => ({
      id,
      hp,
      state: initOptimizerState(start),
      path: [start],
      losses: [fn.f(start[0], start[1])],
      status: 'running',
    })),
  };
}

/** Distance from the view window (as a multiple of its size) past which a run counts as diverged. */
const ESCAPE_FACTOR = 3;

function outOfBounds(fn: TestFunction, x: number, y: number): boolean {
  const wx = fn.xDomain[1] - fn.xDomain[0];
  const wy = fn.yDomain[1] - fn.yDomain[0];
  return (
    x < fn.xDomain[0] - ESCAPE_FACTOR * wx ||
    x > fn.xDomain[1] + ESCAPE_FACTOR * wx ||
    y < fn.yDomain[0] - ESCAPE_FACTOR * wy ||
    y > fn.yDomain[1] + ESCAPE_FACTOR * wy
  );
}

/** Advance one run by one step, updating its status. Finished runs are returned unchanged. */
export function advanceRun(fn: TestFunction, run: OptimizerRun, maxSteps: number): OptimizerRun {
  if (run.status !== 'running') return run;
  const next = optimizerStep(run.id, run.state, fn.grad, run.hp);
  const value = fn.f(next.x, next.y);
  const point: Point2 = [next.x, next.y];
  let status: RunStatus = 'running';
  if (!Number.isFinite(next.x) || !Number.isFinite(next.y) || !Number.isFinite(value) || outOfBounds(fn, next.x, next.y)) {
    status = 'diverged';
  } else {
    const [gx, gy] = fn.grad(next.x, next.y);
    const moved = Math.hypot(next.x - run.state.x, next.y - run.state.y);
    if (Math.hypot(gx, gy) < 1e-6 && moved < 1e-8) status = 'converged';
    else if (next.t >= maxSteps) status = 'max-steps';
  }
  if (status === 'diverged') {
    // Do not append the escaped point: the drawn path and loss curve stay finite and inside the chart.
    return { ...run, state: next, status };
  }
  return { ...run, state: next, path: [...run.path, point], losses: [...run.losses, value], status };
}

export function isPlaygroundDone(state: PlaygroundState): boolean {
  return state.runs.every((r) => r.status !== 'running');
}

/** Advance every running optimizer by `steps` steps. */
export function advancePlayground(state: PlaygroundState, steps = 1): PlaygroundState {
  const fn = TEST_FUNCTIONS[state.fnId];
  let runs = state.runs;
  let step = state.step;
  for (let i = 0; i < steps; i += 1) {
    if (runs.every((r) => r.status !== 'running')) break;
    runs = runs.map((r) => advanceRun(fn, r, state.maxSteps));
    step += 1;
  }
  return { ...state, runs, step };
}

/** f(x, y) - fMin, the gap to the known optimum (null when the function has no finite minimum). */
export function optimalityGap(fn: TestFunction, value: number): number | null {
  return fn.fMin === null ? null : value - fn.fMin;
}

/** Nearest known minimiser to (x, y) and its distance, or null. */
export function nearestMinimum(fn: TestFunction, x: number, y: number): { point: Point2; distance: number } | null {
  let best: { point: Point2; distance: number } | null = null;
  for (const p of fn.minima) {
    const d = Math.hypot(p[0] - x, p[1] - y);
    if (!best || d < best.distance) best = { point: p, distance: d };
  }
  return best;
}

/** Clamp a start point into the view window. */
export function clampToDomain(fn: TestFunction, p: Point2): Point2 {
  return [
    Math.min(fn.xDomain[1], Math.max(fn.xDomain[0], p[0])),
    Math.min(fn.yDomain[1], Math.max(fn.yDomain[0], p[1])),
  ];
}

/** Parse "x,y" (from embed params); returns null when malformed. */
export function parsePoint(text: string | undefined): Point2 | null {
  if (!text) return null;
  const parts = text.split(',').map((s) => Number(s.trim()));
  if (parts.length !== 2 || !parts.every((v) => Number.isFinite(v))) return null;
  return [parts[0], parts[1]];
}
