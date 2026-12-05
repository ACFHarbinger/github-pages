import { describe, expect, it } from 'vitest';
import {
  epsGrid,
  fgsm,
  linfDistance,
  makeAdvDataset,
  makeGlyphs,
  pgd,
  projectLinf,
  robustAccuracy,
  runExperiment,
  splitDataset,
  trainClassifier,
} from '@/src/simulations/ml/adversarial-fgsm-pgd';
import { createMLP, inputGradient, predictClass } from '@/src/simulations/ml/mlp';

const moons = makeAdvDataset('moons', 3);
const { train, test } = splitDataset(moons, 0.25, 4);
const trained = trainClassifier(train, { seed: 3, epochs: 40 })!;
const model = trained.mlp;
const correct = test.inputs.map((x, i) => ({ x, y: test.labels[i] })).filter(({ x, y }) => predictClass(model, x) === y);

describe('adversarial datasets', () => {
  it('builds deterministic 2D and glyph datasets', () => {
    expect(makeAdvDataset('moons', 3)).toEqual(moons);
    expect(moons.dim).toBe(2);
    expect(moons.bounds).toBeNull();
    const glyphs = makeGlyphs({ n: 12, seed: 2 });
    expect(glyphs.inputs).toHaveLength(12);
    expect(glyphs.labels.slice(0, 4)).toEqual([0, 1, 2, 3]);
    for (const img of glyphs.inputs) {
      expect(img).toHaveLength(64);
      for (const p of img) {
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThanOrEqual(1);
      }
    }
    expect(makeGlyphs({ n: 12, seed: 2 })).toEqual(glyphs);
    expect(test.inputs.length + train.inputs.length).toBe(moons.inputs.length);
    expect(epsGrid('moons')[10]).toBe(0.5);
  });

  it('trains a classifier that beats chance on moons', () => {
    expect(correct.length / test.inputs.length).toBeGreaterThan(0.8);
  });
});

describe('FGSM', () => {
  it('perturbation has L-infinity norm exactly eps when unclipped', () => {
    for (const { x, y } of correct.slice(0, 10)) {
      const g = inputGradient(model, x, y).gradient;
      if (g.some((v) => v === 0)) continue;
      const adv = fgsm(model, x, y, 0.2);
      expect(linfDistance(adv.x, x)).toBeCloseTo(0.2, 12);
      adv.x.forEach((v, i) => expect(Math.abs(v - x[i])).toBeCloseTo(0.2, 12));
    }
  });

  it('stays within eps and the pixel range when clipped', () => {
    const glyphs = makeGlyphs({ n: 8, seed: 5 });
    const net = createMLP({ sizes: [64, 8, 4], seed: 2 });
    glyphs.inputs.forEach((x, i) => {
      const adv = fgsm(net, x, glyphs.labels[i], 0.1, [0, 1]);
      expect(linfDistance(adv.x, x)).toBeLessThanOrEqual(0.1 + 1e-12);
      for (const p of adv.x) {
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThanOrEqual(1);
      }
    });
  });

  it('increases the loss on correctly classified points', () => {
    let increased = 0;
    let before = 0;
    let after = 0;
    for (const { x, y } of correct) {
      const r = fgsm(model, x, y, 0.1);
      before += r.losses[0];
      after += r.losses[1];
      if (r.losses[1] > r.losses[0]) increased += 1;
    }
    expect(after).toBeGreaterThan(before);
    expect(increased / correct.length).toBeGreaterThan(0.95);
  });

  it('rejects a negative eps', () => {
    expect(() => fgsm(model, [0, 0], 0, -1)).toThrow(RangeError);
  });
});

describe('PGD', () => {
  it('every iterate stays inside the eps-ball (and bounds)', () => {
    for (const { x, y } of correct.slice(0, 8)) {
      const r = pgd(model, x, y, { eps: 0.15, steps: 8, seed: 4 });
      expect(r.path).toHaveLength(1 + 1 + 8);
      expect(r.path[0]).toEqual(x);
      for (const p of r.path) expect(linfDistance(p, x)).toBeLessThanOrEqual(0.15 + 1e-12);
    }
    const net = createMLP({ sizes: [64, 8, 4], seed: 2 });
    const img = makeGlyphs({ n: 1, seed: 1 }).inputs[0];
    const r = pgd(net, img, 0, { eps: 0.2, steps: 5, seed: 1, bounds: [0, 1] });
    for (const p of r.path) {
      expect(linfDistance(p, img)).toBeLessThanOrEqual(0.2 + 1e-12);
      expect(Math.min(...p)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...p)).toBeLessThanOrEqual(1);
    }
  });

  it('projection clamps to the ball', () => {
    expect(projectLinf([1, -1], [0, 0], 0.5)).toEqual([0.5, -0.5]);
    expect(projectLinf([1, 0.2], [0.9, 0], 0.5, [0, 1])).toEqual([1, 0.2]);
  });

  it('is deterministic for a seed and increases the loss', () => {
    const { x, y } = correct[0];
    expect(pgd(model, x, y, { eps: 0.2, seed: 9 })).toEqual(pgd(model, x, y, { eps: 0.2, seed: 9 }));
    let before = 0;
    let after = 0;
    let increased = 0;
    for (const p of correct) {
      const r = pgd(model, p.x, p.y, { eps: 0.1, steps: 10, seed: 2 });
      before += r.losses[0];
      after += r.losses[r.losses.length - 1];
      if (r.losses[r.losses.length - 1] > r.losses[0]) increased += 1;
    }
    expect(after).toBeGreaterThan(before);
    expect(increased / correct.length).toBeGreaterThan(0.95);
  });

  it('is at least as strong as FGSM on average and robust accuracy falls with eps', () => {
    const accAt = (eps: number, kind: 'fgsm' | 'pgd') => robustAccuracy(model, test.inputs, test.labels, kind, { eps, steps: 10 });
    expect(accAt(0, 'pgd')).toBe(accAt(0, 'fgsm'));
    expect(accAt(0.3, 'pgd')).toBeLessThanOrEqual(accAt(0.3, 'fgsm') + 0.05);
    expect(accAt(0.4, 'pgd')).toBeLessThan(accAt(0, 'pgd'));
    expect(Number.isNaN(robustAccuracy(model, [], [], 'pgd', { eps: 0.1 }))).toBe(true);
  });
});

describe('runExperiment', () => {
  it('returns plain-data reports for a standard and an adversarially trained model', () => {
    const progress: number[] = [];
    const result = runExperiment(
      { kind: 'moons', seed: 2, adversarialTraining: true, trainEps: 0.2, epochs: 15, evalSteps: 4 },
      { progress: (f) => progress.push(f) },
    )!;
    expect(result.standard.curve).toHaveLength(11);
    expect(result.adversarial?.curve).toHaveLength(11);
    expect(result.standard.curve[0].pgd).toBeCloseTo(result.standard.cleanAccuracy, 12);
    expect(progress[progress.length - 1]).toBe(1);
    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });

  it('stops early when cancelled', () => {
    expect(runExperiment({ kind: 'moons', seed: 1, adversarialTraining: false, trainEps: 0.1 }, { isCancelled: () => true })).toBeNull();
  });
});
