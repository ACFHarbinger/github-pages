// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DATASET_2D_KINDS, makeDataset2D, makeSpirals, trainTestSplit } from '@/src/simulations/ml/datasets';

describe('2D datasets', () => {
  it.each(DATASET_2D_KINDS)('%s is seeded, balanced-ish and bounded', (kind) => {
    const a = makeDataset2D(kind, { n: 120, seed: 4 });
    const b = makeDataset2D(kind, { n: 120, seed: 4 });
    expect(a).toEqual(b);
    expect(makeDataset2D(kind, { n: 120, seed: 5 })).not.toEqual(a);
    expect(a.points.length).toBe(a.labels.length);
    expect(a.points.every((p) => p.length === 2 && p.every((v) => Number.isFinite(v) && Math.abs(v) < 2.5))).toBe(true);
    const counts = new Array(a.classes).fill(0);
    a.labels.forEach((y) => (counts[y] += 1));
    expect(Math.min(...counts)).toBeGreaterThan(0.2 * a.points.length / a.classes);
  });

  it('supports multi-class spirals', () => {
    const s = makeSpirals({ n: 90, classes: 3 });
    expect(new Set(s.labels)).toEqual(new Set([0, 1, 2]));
  });

  it('splits deterministically without losing points', () => {
    const data = makeDataset2D('moons', { n: 100 });
    const { train, test } = trainTestSplit(data, 0.2);
    expect(test.points).toHaveLength(20);
    expect(train.points).toHaveLength(80);
    expect(trainTestSplit(data, 0.2)).toEqual({ train, test });
  });
});
