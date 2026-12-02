/**
 * One-dimensional convex programs  min f(x)  s.t.  g(x) <= 0  with a single
 * multiplier, for the Lagrangian half of the duality explorer.
 *
 *   L(x, λ) = f(x) + λ g(x),   q(λ) = inf_x L(x, λ),   λ >= 0
 *
 * Weak duality: q(λ) <= p* for every λ >= 0. Under Slater's condition (some x
 * with g(x) < 0) strong duality holds and a maximizing λ* exists; the KKT
 * conditions then characterize the optimum. The `no-slater` preset shows what
 * goes wrong without Slater: the gap is still zero but no λ attains it, so no
 * KKT pair exists. Reference: Boyd & Vandenberghe, "Convex Optimization",
 * chapter 5 (https://web.stanford.edu/~boyd/cvxbook/).
 *
 * Every quantity is closed form (derivations in the comments), so the demo is
 * exact and the tests can cross-check against numeric minimization.
 */

export interface ConvexProblem1D {
  id: string;
  label: string;
  /** Plain-text formulation, e.g. `min (x − 3)²  s.t.  x − 1 ≤ 0`. */
  formula: string;
  description: string;
  f(x: number): number;
  df(x: number): number;
  g(x: number): number;
  dg(x: number): number;
  /** argmin_x L(x, λ), or null when L(·, λ) is unbounded below. */
  minimizer(lambda: number): number | null;
  /** x range for plots. */
  xDomain: [number, number];
  /** Slider range for λ is [0, lambdaMax]. */
  lambdaMax: number;
  /** Primal optimum. */
  xStar: number;
  pStar: number;
  /** Dual optimum, or null when sup q is not attained. */
  lambdaStar: number | null;
  /** A strictly feasible point (g < 0), or null when Slater's condition fails. */
  slaterPoint: number | null;
}

export const CONVEX_PRESETS: readonly ConvexProblem1D[] = [
  {
    // L = (x-3)^2 + λ(x-1); dL/dx = 2(x-3) + λ = 0 -> x = 3 - λ/2;
    // q(λ) = 2λ - λ²/4, maximized at λ* = 4 with q* = 4 = f(1).
    id: 'active',
    label: 'Active constraint',
    formula: 'min (x − 3)²  s.t.  x − 1 ≤ 0',
    description: 'The unconstrained minimum x = 3 is cut off, so the constraint binds and its multiplier is positive.',
    f: (x) => (x - 3) ** 2,
    df: (x) => 2 * (x - 3),
    g: (x) => x - 1,
    dg: () => 1,
    minimizer: (l) => 3 - l / 2,
    xDomain: [-1, 5],
    lambdaMax: 8,
    xStar: 1,
    pStar: 4,
    lambdaStar: 4,
    slaterPoint: 0,
  },
  {
    // L = (x-1)^2 + λ(x-3); x = 1 - λ/2; q(λ) = -2λ - λ²/4, maximized at λ* = 0, q* = 0.
    id: 'inactive',
    label: 'Inactive constraint',
    formula: 'min (x − 1)²  s.t.  x − 3 ≤ 0',
    description: 'The unconstrained minimum is already feasible, so the best multiplier is zero (complementary slackness).',
    f: (x) => (x - 1) ** 2,
    df: (x) => 2 * (x - 1),
    g: (x) => x - 3,
    dg: () => 1,
    minimizer: (l) => 1 - l / 2,
    xDomain: [-2, 4],
    lambdaMax: 4,
    xStar: 1,
    pStar: 0,
    lambdaStar: 0,
    slaterPoint: 0,
  },
  {
    // L = -x + λ(x² - 4); for λ > 0: x = 1/(2λ), q = -1/(4λ) - 4λ, maximized at λ* = 1/4, q* = -2 = f(2).
    // λ = 0: L = -x is unbounded below, q(0) = -∞.
    id: 'disc',
    label: 'Curved constraint',
    formula: 'min −x  s.t.  x² − 4 ≤ 0',
    description: 'A linear objective over the interval [−2, 2]; the multiplier balances the objective slope against the constraint slope.',
    f: (x) => -x,
    df: () => -1,
    g: (x) => x * x - 4,
    dg: (x) => 2 * x,
    minimizer: (l) => (l > 0 ? 1 / (2 * l) : null),
    xDomain: [-3, 3],
    lambdaMax: 1.5,
    xStar: 2,
    pStar: -2,
    lambdaStar: 0.25,
    slaterPoint: 0,
  },
  {
    // L = x + λx²; for λ > 0: x = -1/(2λ), q = -1/(4λ) -> 0 as λ -> ∞, never reaching p* = 0.
    id: 'no-slater',
    label: 'Slater fails',
    formula: 'min x  s.t.  x² ≤ 0',
    description: 'The only feasible point is x = 0, so no point is strictly feasible: the gap closes only in the limit and no multiplier satisfies KKT.',
    f: (x) => x,
    df: () => 1,
    g: (x) => x * x,
    dg: (x) => 2 * x,
    minimizer: (l) => (l > 0 ? -1 / (2 * l) : null),
    xDomain: [-2, 2],
    lambdaMax: 10,
    xStar: 0,
    pStar: 0,
    lambdaStar: null,
    slaterPoint: null,
  },
];

export function findConvexPreset(id: string | undefined): ConvexProblem1D | undefined {
  return CONVEX_PRESETS.find((p) => p.id === id);
}

export function lagrangian(problem: ConvexProblem1D, x: number, lambda: number): number {
  return problem.f(x) + lambda * problem.g(x);
}

/** Dual function q(λ) = inf_x L(x, λ); -Infinity when unbounded below. */
export function dualFunction(problem: ConvexProblem1D, lambda: number): number {
  const x = problem.minimizer(lambda);
  return x === null ? -Infinity : lagrangian(problem, x, lambda);
}

export interface KktCheck {
  id: 'primal-feasibility' | 'dual-feasibility' | 'complementary-slackness' | 'stationarity';
  label: string;
  /** The quantity checked, e.g. g(x) or λ·g(x). */
  value: number | null;
  holds: boolean;
}

export interface LagrangianState {
  lambda: number;
  /** Minimizer of L(·, λ) (null when unbounded below). */
  x: number | null;
  q: number;
  /** p* - q(λ) >= 0 (weak duality); Infinity when q = -∞. */
  gap: number;
  weakDuality: boolean;
  kkt: KktCheck[];
  /** All four KKT conditions hold at (x(λ), λ). */
  kktSatisfied: boolean;
}

/** Everything the demo shows for one slider position. */
export function lagrangianState(problem: ConvexProblem1D, lambda: number, tol = 1e-6): LagrangianState {
  const x = problem.minimizer(lambda);
  const q = dualFunction(problem, lambda);
  const gap = problem.pStar - q;
  const g = x === null ? null : problem.g(x);
  const kkt: KktCheck[] = [
    { id: 'primal-feasibility', label: 'Primal feasibility: g(x) ≤ 0', value: g, holds: g !== null && g <= tol },
    { id: 'dual-feasibility', label: 'Dual feasibility: λ ≥ 0', value: lambda, holds: lambda >= 0 },
    {
      id: 'complementary-slackness',
      label: 'Complementary slackness: λ·g(x) = 0',
      value: g === null ? null : lambda * g,
      holds: g !== null && Math.abs(lambda * g) <= tol,
    },
    {
      id: 'stationarity',
      label: 'Stationarity: f′(x) + λ·g′(x) = 0',
      value: x === null ? null : problem.df(x) + lambda * problem.dg(x),
      holds: x !== null && Math.abs(problem.df(x) + lambda * problem.dg(x)) <= tol,
    },
  ];
  return { lambda, x, q, gap, weakDuality: q <= problem.pStar + tol, kkt, kktSatisfied: kkt.every((k) => k.holds) };
}

/** Sample q(λ) on [0, lambdaMax] (finite values only), for plotting. */
export function sampleDualFunction(problem: ConvexProblem1D, samples = 120): { lambda: number; q: number }[] {
  const out: { lambda: number; q: number }[] = [];
  for (let i = 0; i <= samples; i += 1) {
    const lambda = (problem.lambdaMax * i) / samples;
    const q = dualFunction(problem, lambda);
    if (Number.isFinite(q)) out.push({ lambda, q });
  }
  return out;
}

/** Sample a function of x over the preset's domain. */
export function sampleCurve(problem: ConvexProblem1D, fn: (x: number) => number, samples = 120): { x: number; y: number }[] {
  const [a, b] = problem.xDomain;
  return Array.from({ length: samples + 1 }, (_, i) => {
    const x = a + ((b - a) * i) / samples;
    return { x, y: fn(x) };
  });
}
