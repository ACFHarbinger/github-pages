import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HYPERPARAMS,
  OPTIMIZER_IDS,
  TEST_FUNCTIONS,
  TEST_FUNCTION_IDS,
  advancePlayground,
  clampToDomain,
  createPlayground,
  hyperparamsFor,
  initOptimizerState,
  isPlaygroundDone,
  isTestFunctionId,
  nearestMinimum,
  optimizerStep,
  parsePoint,
  type GradFn,
  type OptimizerHyperparams,
  type OptimizerId,
} from '@/src/simulations/ml/optimizer-playground';

/** f(x, y) = x² + y², so grad = (2x, 2y). Start at (1, 0): only x moves. */
const bowl: GradFn = (x, y) => [2 * x, 2 * y];
const hp = (over: Partial<OptimizerHyperparams>): OptimizerHyperparams => ({ ...DEFAULT_HYPERPARAMS, lr: 0.1, eps: 1e-12, ...over });

function twoSteps(id: OptimizerId, params: OptimizerHyperparams): [number, number] {
  const s1 = optimizerStep(id, initOptimizerState([1, 0]), bowl, params);
  const s2 = optimizerStep(id, s1, bowl, params);
  expect(s1.y).toBe(0);
  expect(s2.t).toBe(2);
  return [s1.x, s2.x];
}

describe('optimizer update rules (hand-computed on x² + y² from (1, 0), lr 0.1)', () => {
  it('SGD: x <- x - lr g', () => {
    const [a, b] = twoSteps('sgd', hp({}));
    expect(a).toBeCloseTo(0.8, 12);
    expect(b).toBeCloseTo(0.64, 12);
  });

  it('momentum (heavy ball): v = mu v + g, x -= lr v', () => {
    // v1 = 2, x1 = 0.8; g = 1.6, v2 = 1.8 + 1.6 = 3.4, x2 = 0.8 - 0.34
    const [a, b] = twoSteps('momentum', hp({ momentum: 0.9 }));
    expect(a).toBeCloseTo(0.8, 12);
    expect(b).toBeCloseTo(0.46, 12);
  });

  it('Nesterov (look-ahead): v = mu v - lr grad(x + mu v), x += v', () => {
    // v1 = -0.2, x1 = 0.8; look-ahead 0.62, g = 1.24, v2 = -0.18 - 0.124 = -0.304, x2 = 0.496
    const [a, b] = twoSteps('nesterov', hp({ momentum: 0.9 }));
    expect(a).toBeCloseTo(0.8, 12);
    expect(b).toBeCloseTo(0.496, 12);
  });

  it('AdaGrad: G += g², x -= lr g / sqrt(G)', () => {
    // G1 = 4, x1 = 0.9; g = 1.8, G2 = 7.24, x2 = 0.9 - 0.18 / 2.690725
    const [a, b] = twoSteps('adagrad', hp({}));
    expect(a).toBeCloseTo(0.9, 12);
    expect(b).toBeCloseTo(0.833104, 5);
  });

  it('RMSProp: E = rho E + (1 - rho) g², x -= lr g / sqrt(E)', () => {
    // E1 = 0.4, x1 = 1 - 0.2 / 0.632456 = 0.683772; g = 1.367544, E2 = 0.36 + 0.187018 = 0.547018,
    // x2 = 0.683772 - 0.1367544 / 0.739607 = 0.498870
    const [a, b] = twoSteps('rmsprop', hp({ rho: 0.9 }));
    expect(a).toBeCloseTo(0.683772, 5);
    expect(b).toBeCloseTo(0.49887, 4);
  });

  it('Adam with bias correction', () => {
    // Step 1 moves exactly lr * sign(g): x1 = 0.9.
    // Step 2: g = 1.8, m = 0.36, m_hat = 0.36 / 0.19 = 1.894737; v = 0.007236, v_hat = 0.007236 / 0.001999 = 3.619810,
    // x2 = 0.9 - 0.1 * 1.894737 / 1.902580 = 0.800412
    const [a, b] = twoSteps('adam', hp({ beta1: 0.9, beta2: 0.999 }));
    expect(a).toBeCloseTo(0.9, 12);
    expect(b).toBeCloseTo(0.800412, 5);
  });

  it('AdamW applies decoupled weight decay before the Adam step', () => {
    // x1 = 1 * (1 - 0.1 * 0.1) - 0.1 = 0.89
    const [a] = twoSteps('adamw', hp({ weightDecay: 0.1 }));
    expect(a).toBeCloseTo(0.89, 12);
  });
});

describe('test functions', () => {
  it.each(TEST_FUNCTION_IDS)('%s: analytic gradient matches central differences', (id) => {
    const fn = TEST_FUNCTIONS[id];
    const h = 1e-5;
    for (const [x, y] of [
      [0.3, -0.7],
      [-1.2, 1.1],
      [1.7, 0.4],
    ]) {
      const [gx, gy] = fn.grad(x, y);
      const nx = (fn.f(x + h, y) - fn.f(x - h, y)) / (2 * h);
      const ny = (fn.f(x, y + h) - fn.f(x, y - h)) / (2 * h);
      expect(gx).toBeCloseTo(nx, 3);
      expect(gy).toBeCloseTo(ny, 3);
    }
  });

  it.each(TEST_FUNCTION_IDS.filter((id) => TEST_FUNCTIONS[id].fMin !== null))('%s: minima reach fMin', (id) => {
    const fn = TEST_FUNCTIONS[id];
    for (const [x, y] of fn.minima) expect(fn.f(x, y)).toBeCloseTo(fn.fMin as number, 6);
  });

  it('recognises ids', () => {
    expect(isTestFunctionId('rosenbrock')).toBe(true);
    expect(isTestFunctionId('toString')).toBe(false);
    expect(isTestFunctionId(undefined)).toBe(false);
  });
});

describe('playground runs', () => {
  const all = (id: 'quadratic' | 'rosenbrock') => OPTIMIZER_IDS.map((o) => ({ id: o, hp: hyperparamsFor(TEST_FUNCTIONS[id], o) }));

  it('is deterministic', () => {
    const a = advancePlayground(createPlayground('rosenbrock', [-1.5, 2.5], all('rosenbrock'), 50), 50);
    const b = advancePlayground(createPlayground('rosenbrock', [-1.5, 2.5], all('rosenbrock'), 50), 50);
    expect(a).toEqual(b);
    expect(isPlaygroundDone(a)).toBe(true);
    expect(a.runs.every((r) => r.status === 'max-steps' || r.status === 'converged')).toBe(true);
  });

  it('SGD converges on the quadratic with a stable learning rate', () => {
    const fn = TEST_FUNCTIONS.quadratic;
    const s = advancePlayground(createPlayground('quadratic', fn.defaultStart, [{ id: 'sgd', hp: hyperparamsFor(fn, 'sgd') }], 1000), 1000);
    const run = s.runs[0];
    expect(run.status).toBe('converged');
    expect(run.losses[run.losses.length - 1]).toBeLessThan(1e-10);
    expect(run.path.length).toBe(run.losses.length);
  });

  it('marks a run diverged when lr exceeds 2 / L and stops it', () => {
    const fn = TEST_FUNCTIONS.quadratic;
    // L = 20 along y, so lr = 0.5 multiplies y by -9 each step.
    const s = advancePlayground(createPlayground('quadratic', [1, 1], [{ id: 'sgd', hp: hyperparamsFor(fn, 'sgd', { lr: 0.5 }) }], 200), 200);
    expect(s.runs[0].status).toBe('diverged');
    expect(s.step).toBeLessThan(10);
    expect(s.runs[0].losses.every(Number.isFinite)).toBe(true);
  });

  it('advancing a finished playground is a no-op', () => {
    const fn = TEST_FUNCTIONS.quadratic;
    const done = advancePlayground(createPlayground('quadratic', [1, 1], [{ id: 'sgd', hp: hyperparamsFor(fn, 'sgd') }], 3), 10);
    expect(done.step).toBe(3);
    expect(advancePlayground(done, 5)).toEqual(done);
  });
});

describe('helpers', () => {
  it('parses points', () => {
    expect(parsePoint('1.5, -2')).toEqual([1.5, -2]);
    expect(parsePoint('nope')).toBeNull();
    expect(parsePoint('1,2,3')).toBeNull();
    expect(parsePoint(undefined)).toBeNull();
  });

  it('clamps to the view and finds the nearest minimum', () => {
    const fn = TEST_FUNCTIONS.himmelblau;
    expect(clampToDomain(fn, [9, -9])).toEqual([5, -5]);
    expect(nearestMinimum(fn, 2.9, 2.1)?.point).toEqual([3, 2]);
    expect(nearestMinimum(TEST_FUNCTIONS.saddle, 0, 0)).toBeNull();
  });
});
