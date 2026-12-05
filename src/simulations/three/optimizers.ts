/**
 * First-order optimizers for the `loss-landscape-3d` demo: plain gradient
 * descent, heavy-ball momentum (Polyak 1964) and Adam (Kingma and Ba 2015).
 *
 * Pure and deterministic: no DOM, no three.js, no randomness. Each run
 * records every iterate so the demo can reveal the trajectory step by step.
 */

import type { OptimizerKind, Vec2 } from './surfaces';

export type { OptimizerKind } from './surfaces';

export const OPTIMIZER_KINDS: readonly OptimizerKind[] = ['gd', 'momentum', 'adam'];

export const OPTIMIZER_LABELS: Readonly<Record<OptimizerKind, string>> = {
  gd: 'Gradient descent',
  momentum: 'Momentum',
  adam: 'Adam',
};

export interface OptimizerOptions {
  /** Learning rate (GD, momentum) or step size α (Adam). */
  lr: number;
  /** Number of update steps. */
  steps: number;
  /** Momentum coefficient (heavy ball). Default 0.9. */
  beta?: number;
  /** Adam first/second moment decay. Defaults 0.9 / 0.999 (Kingma and Ba). */
  beta1?: number;
  beta2?: number;
  /** Adam denominator constant. Default 1e-8. */
  epsilon?: number;
  /**
   * Stop when an iterate leaves this box (the plotted region): `diverged` if
   * that step increased f (an overshoot), `left-domain` otherwise. Optional;
   * the run always stops at non-finite values or when |x| or |y| exceeds 1e6.
   */
  bounds?: { xMin: number; xMax: number; yMin: number; yMax: number };
}

export type StopReason = 'completed' | 'diverged' | 'left-domain';

export interface Trajectory {
  kind: OptimizerKind;
  /** Iterates x₀ … x_k (x₀ is the start). Only finite, in-bounds points. */
  points: Vec2[];
  /** f at each point. */
  values: number[];
  /** Why the run ended. */
  stop: StopReason;
  /** Step at which the run stopped early (undefined when it completed). */
  stoppedAt?: number;
}

export type Objective = {
  f: (x: number, y: number) => number;
  grad: (x: number, y: number) => Vec2;
};

const BLOW_UP = 1e6;

/** Runs one optimizer from `start` for `options.steps` updates. */
export function runOptimizer(kind: OptimizerKind, objective: Objective, start: Vec2, options: OptimizerOptions): Trajectory {
  const steps = Math.max(0, Math.floor(options.steps));
  const lr = options.lr;
  const beta = options.beta ?? 0.9;
  const beta1 = options.beta1 ?? 0.9;
  const beta2 = options.beta2 ?? 0.999;
  const epsilon = options.epsilon ?? 1e-8;
  const bounds = options.bounds;

  let x = start[0];
  let y = start[1];
  const points: Vec2[] = [[x, y]];
  const values: number[] = [objective.f(x, y)];

  // Optimizer state.
  let vx = 0;
  let vy = 0;
  let mx = 0;
  let my = 0;
  let sx = 0;
  let sy = 0;

  for (let t = 1; t <= steps; t += 1) {
    const [gx, gy] = objective.grad(x, y);
    if (!Number.isFinite(gx) || !Number.isFinite(gy)) return { kind, points, values, stop: 'diverged', stoppedAt: t };
    let nx: number;
    let ny: number;
    if (kind === 'gd') {
      nx = x - lr * gx;
      ny = y - lr * gy;
    } else if (kind === 'momentum') {
      vx = beta * vx + gx;
      vy = beta * vy + gy;
      nx = x - lr * vx;
      ny = y - lr * vy;
    } else {
      mx = beta1 * mx + (1 - beta1) * gx;
      my = beta1 * my + (1 - beta1) * gy;
      sx = beta2 * sx + (1 - beta2) * gx * gx;
      sy = beta2 * sy + (1 - beta2) * gy * gy;
      const c1 = 1 - beta1 ** t;
      const c2 = 1 - beta2 ** t;
      nx = x - (lr * (mx / c1)) / (Math.sqrt(sx / c2) + epsilon);
      ny = y - (lr * (my / c1)) / (Math.sqrt(sy / c2) + epsilon);
    }
    const value = objective.f(nx, ny);
    if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(value) || Math.abs(nx) > BLOW_UP || Math.abs(ny) > BLOW_UP) {
      return { kind, points, values, stop: 'diverged', stoppedAt: t };
    }
    if (bounds && (nx < bounds.xMin || nx > bounds.xMax || ny < bounds.yMin || ny > bounds.yMax)) {
      // Leaving the plot uphill is an overshoot (divergence); downhill, the surface just continues.
      const stop: StopReason = value > values[values.length - 1] ? 'diverged' : 'left-domain';
      return { kind, points, values, stop, stoppedAt: t };
    }
    x = nx;
    y = ny;
    points.push([x, y]);
    values.push(value);
  }
  return { kind, points, values, stop: 'completed' };
}

/** Index of the point shown at `step` (a stopped run holds its last point). */
export function pointIndexAt(trajectory: Trajectory, step: number): number {
  return Math.max(0, Math.min(trajectory.points.length - 1, Math.floor(step)));
}

/** True once `step` has reached the last point of a run that stopped early. */
export function hasStoppedBy(trajectory: Trajectory, step: number): boolean {
  return trajectory.stop !== 'completed' && step >= trajectory.points.length - 1;
}

/** Learning rates offered in the controls (log-spaced). */
export const LEARNING_RATES: readonly number[] = [0.0001, 0.0002, 0.0005, 0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1];

/** Step counts offered in the controls. */
export const STEP_OPTIONS: readonly number[] = [25, 50, 100, 200, 400, 800];
export const DEFAULT_STEPS = 200;

/** The offered value closest to `value` (in log space for learning rates). */
export function nearestOption(options: readonly number[], value: number, log = false): number {
  if (!Number.isFinite(value) || options.length === 0) return options[0];
  let best = options[0];
  let bestDistance = Infinity;
  for (const option of options) {
    const distance = log ? Math.abs(Math.log(option) - Math.log(Math.max(value, 1e-12))) : Math.abs(option - value);
    if (distance < bestDistance) {
      best = option;
      bestDistance = distance;
    }
  }
  return best;
}
