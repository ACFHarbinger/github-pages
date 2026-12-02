import { describe, expect, it } from 'vitest';
import {
  hasStoppedBy,
  LEARNING_RATES,
  nearestOption,
  OPTIMIZER_KINDS,
  pointIndexAt,
  runOptimizer,
  STEP_OPTIONS,
} from '../../../../src/simulations/three/optimizers';
import { getSurface, quadraticSurface, SURFACE_IDS } from '../../../../src/simulations/three/surfaces';

describe('runOptimizer', () => {
  it('gradient descent on the bowl follows x ← (1 − η)x, y ← (1 − ηκ)y exactly', () => {
    const bowl = quadraticSurface(4);
    const run = runOptimizer('gd', bowl, [1, 1], { lr: 0.1, steps: 5 });
    expect(run.stop).toBe('completed');
    expect(run.points).toHaveLength(6);
    run.points.forEach(([x, y], k) => {
      expect(x).toBeCloseTo(0.9 ** k, 12);
      expect(y).toBeCloseTo(0.6 ** k, 12);
    });
    expect(run.values[3]).toBeCloseTo(bowl.f(...run.points[3]), 12);
  });

  it('momentum accumulates velocity (heavy ball)', () => {
    const bowl = quadraticSurface(1);
    const run = runOptimizer('momentum', bowl, [1, 0], { lr: 0.1, steps: 2, beta: 0.5 });
    // v1 = 1, x1 = 0.9; v2 = 0.5 + 0.9 = 1.4, x2 = 0.9 - 0.14 = 0.76.
    expect(run.points[1][0]).toBeCloseTo(0.9, 12);
    expect(run.points[2][0]).toBeCloseTo(0.76, 12);
  });

  it("Adam's first step moves each coordinate by about the step size, against the gradient", () => {
    const rosenbrock = getSurface('rosenbrock');
    const start = [-1.2, 1] as const;
    const [gx, gy] = rosenbrock.grad(...start);
    const run = runOptimizer('adam', rosenbrock, start, { lr: 0.05, steps: 1 });
    const [x1, y1] = run.points[1];
    expect(x1 - start[0]).toBeCloseTo(-0.05 * Math.sign(gx), 6);
    expect(y1 - start[1]).toBeCloseTo(-0.05 * Math.sign(gy), 6);
  });

  it.each(OPTIMIZER_KINDS)('%s reaches the minimum of a well-conditioned bowl', (kind) => {
    const run = runOptimizer(kind, quadraticSurface(1), [1.5, -1], { lr: 0.1, steps: 400 });
    const [x, y] = run.points[run.points.length - 1];
    expect(Math.hypot(x, y)).toBeLessThan(1e-3);
  });

  it('flags divergence when the learning rate is too large, keeping only finite points', () => {
    const run = runOptimizer('gd', quadraticSurface(50), [1, 1], { lr: 0.5, steps: 400 });
    expect(run.stop).toBe('diverged');
    expect(run.stoppedAt).toBeGreaterThan(1);
    expect(run.points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))).toBe(true);
    expect(run.values.every(Number.isFinite)).toBe(true);
  });

  it('stops when the iterate leaves the bounds', () => {
    const saddle = getSurface('monkey-saddle');
    const run = runOptimizer('gd', saddle, [0.3, 0.05], { lr: 0.02, steps: 2000, bounds: saddle.domain });
    expect(run.stop).toBe('left-domain');
    const last = run.points[run.points.length - 1];
    expect(Math.abs(last[0])).toBeLessThanOrEqual(1.5);
    expect(Math.abs(last[1])).toBeLessThanOrEqual(1.5);
  });

  it('leaving the bounds uphill counts as divergence', () => {
    const bowl = quadraticSurface(25);
    const run = runOptimizer('gd', bowl, [-1.8, 1.2], { lr: 0.5, steps: 100, bounds: bowl.domain });
    expect(run).toMatchObject({ stop: 'diverged', stoppedAt: 1, points: [[-1.8, 1.2]] });
  });

  it('treats a non-finite gradient as divergence', () => {
    const run = runOptimizer('adam', { f: () => 0, grad: () => [Number.NaN, 0] }, [0, 0], { lr: 0.1, steps: 3 });
    expect(run).toMatchObject({ stop: 'diverged', stoppedAt: 1, points: [[0, 0]] });
  });

  it('is deterministic and handles zero steps', () => {
    const surface = getSurface('himmelblau');
    const a = runOptimizer('adam', surface, [0, 0], { lr: 0.1, steps: 50 });
    const b = runOptimizer('adam', surface, [0, 0], { lr: 0.1, steps: 50 });
    expect(a).toEqual(b);
    expect(runOptimizer('gd', surface, [0, 0], { lr: 0.1, steps: 0 }).points).toEqual([[0, 0]]);
  });

  it('default learning rates never diverge from the offered start points', () => {
    for (const id of SURFACE_IDS) {
      const surface = getSurface(id);
      for (const { point } of surface.starts) {
        for (const kind of OPTIMIZER_KINDS) {
          const lr = kind === 'adam' ? surface.defaultLr.adam : surface.defaultLr.gd;
          expect(runOptimizer(kind, surface, point, { lr, steps: 200, bounds: surface.domain }).stop).not.toBe('diverged');
        }
      }
    }
  });

  it('Himmelblau: the start point decides which of the four minima gradient descent reaches', () => {
    const surface = getSurface('himmelblau');
    const ends = surface.starts.map(({ point }) => {
      const run = runOptimizer('gd', surface, point, { lr: 0.01, steps: 400 });
      return run.points[run.points.length - 1];
    });
    const nearest = ends.map(([x, y]) =>
      surface.minima.findIndex(([mx, my]) => Math.hypot(mx - x, my - y) < 1e-3),
    );
    expect(nearest.every((index) => index >= 0)).toBe(true);
    expect(new Set(nearest).size).toBeGreaterThan(1);
  });
});

describe('trajectory helpers', () => {
  const run = runOptimizer('gd', quadraticSurface(50), [1, 1], { lr: 0.5, steps: 400 });

  it('holds the last point after an early stop', () => {
    expect(pointIndexAt(run, 0)).toBe(0);
    expect(pointIndexAt(run, 10_000)).toBe(run.points.length - 1);
    expect(pointIndexAt(run, -3)).toBe(0);
    expect(hasStoppedBy(run, run.points.length - 2)).toBe(false);
    expect(hasStoppedBy(run, run.points.length - 1)).toBe(true);
  });

  it('snaps values to the offered options', () => {
    expect(nearestOption(LEARNING_RATES, 0.0009, true)).toBe(0.001);
    expect(nearestOption(LEARNING_RATES, 0.07, true)).toBe(0.05);
    expect(nearestOption(STEP_OPTIONS, 180)).toBe(200);
    expect(nearestOption(STEP_OPTIONS, Number.NaN)).toBe(25);
  });
});
