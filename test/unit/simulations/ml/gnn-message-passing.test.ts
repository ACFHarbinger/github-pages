import { describe, expect, it } from 'vitest';
import {
  KARATE_ADJACENCY,
  KARATE_MR_HI,
  degrees,
  edgesFromAdjacency,
  featureSpread,
  featureVariance,
  forceLayout,
  initialFeatures,
  karateClub,
  makeGraph,
  makeGrid,
  makePath,
  makeStar,
  messagePassingLayer,
  propagate,
} from '@/src/simulations/ml/gnn-message-passing';

const PATH3 = makePath(3);
const X = [[1], [0], [0]];

describe('gnn-message-passing graphs', () => {
  it('builds path, star and grid graphs', () => {
    expect(makePath(4).edges).toEqual([
      [0, 1],
      [1, 2],
      [2, 3],
    ]);
    expect(degrees(makeStar(5))).toEqual([5, 1, 1, 1, 1, 1]);
    const grid = makeGrid(3, 4);
    expect(grid.n).toBe(12);
    expect(grid.edges).toHaveLength(3 * 3 + 2 * 4);
    for (const kind of ['path', 'star', 'grid', 'karate'] as const) {
      const g = makeGraph(kind);
      expect(g.positions).toHaveLength(g.n);
      for (const [x, y] of g.positions) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(1);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(1);
      }
    }
  });

  it("encodes Zachary's karate club exactly: 34 nodes, 78 ties", () => {
    const matrix = KARATE_ADJACENCY.map((row) => row.split(' ').map(Number));
    expect(matrix).toHaveLength(34);
    matrix.forEach((row, i) => {
      expect(row).toHaveLength(34);
      expect(row[i]).toBe(0);
    });
    // The NetworkX source lists the 22-33 tie in one triangle only; it must still be an edge.
    expect(edgesFromAdjacency(['0 0', '1 0'])).toEqual([[0, 1]]);
    const g = karateClub();
    expect(g.n).toBe(34);
    expect(g.edges).toHaveLength(78);
    expect(new Set(g.edges.map(([a, b]) => `${a}-${b}`)).size).toBe(78);
    for (const [a, b] of g.edges) expect(a).toBeLessThan(b);
    expect(g.edges).toContainEqual([22, 33]);
    const deg = degrees(g);
    expect(deg[0]).toBe(16);
    expect(deg[33]).toBe(17);
    expect(deg[32]).toBe(12);
    expect(deg.reduce((s, d) => s + d, 0)).toBe(156);
    expect(KARATE_MR_HI).toHaveLength(17);
    expect(g.groups?.filter((x) => x === 0)).toHaveLength(17);
  });

  it('lays out deterministically', () => {
    const edges: [number, number][] = [
      [0, 1],
      [1, 2],
    ];
    expect(forceLayout(3, edges, { seed: 4, iterations: 50 })).toEqual(forceLayout(3, edges, { seed: 4, iterations: 50 }));
    expect(karateClub()).toBe(karateClub());
  });
});

describe('gnn-message-passing layers', () => {
  it('one GCN layer matches the hand computation D^-1/2 (A+I) D^-1/2 X', () => {
    // Degrees with self-loops on the path 0-1-2 are [2, 3, 2].
    const out = messagePassingLayer(PATH3, X, 'gcn');
    expect(out[0][0]).toBeCloseTo(1 / 2, 12); // (1/sqrt(2*2)) * 1
    expect(out[1][0]).toBeCloseTo(1 / Math.sqrt(6), 12); // (1/sqrt(3*2)) * 1
    expect(out[2][0]).toBeCloseTo(0, 12);
    const out2 = messagePassingLayer(PATH3, [[1], [2], [3]], 'gcn');
    expect(out2[1][0]).toBeCloseTo(1 / Math.sqrt(6) + 2 / 3 + 3 / Math.sqrt(6), 12);
  });

  it('mean, sum and max aggregate over the closed neighbourhood', () => {
    expect(messagePassingLayer(PATH3, X, 'mean').map((r) => r[0])).toEqual([0.5, 1 / 3, 0]);
    expect(messagePassingLayer(PATH3, X, 'sum').map((r) => r[0])).toEqual([1, 1, 0]);
    expect(messagePassingLayer(PATH3, [[1, -2], [0, 5], [3, 0]], 'max')).toEqual([
      [1, 5],
      [3, 5],
      [3, 5],
    ]);
  });

  it('propagates deterministically and rejects mismatched features', () => {
    const g = makeGraph('grid');
    const h0 = initialFeatures(g.n, 3, 5);
    expect(initialFeatures(g.n, 3, 5)).toEqual(h0);
    const a = propagate(g, h0, 'gcn', 4);
    expect(a).toHaveLength(5);
    expect(a[0]).toEqual(h0);
    expect(propagate(g, h0, 'gcn', 4)).toEqual(a);
    expect(() => messagePassingLayer(g, [[1]], 'mean')).toThrow(RangeError);
  });

  it('over-smooths: mean and GCN drive the feature spread toward 0 on a connected graph', () => {
    const g = karateClub();
    const h0 = initialFeatures(g.n, 3, 2);
    for (const agg of ['mean', 'gcn', 'max'] as const) {
      const layers = propagate(g, h0, agg, 60);
      const s0 = featureSpread(layers[0]);
      const s60 = featureSpread(layers[60]);
      expect(s0).toBeGreaterThan(0.5);
      expect(s60).toBeLessThan(0.01);
    }
    // Mean aggregation also shrinks the raw variance to (near) zero.
    const mean = propagate(g, h0, 'mean', 60);
    expect(featureVariance(mean[60])).toBeLessThan(1e-4 * featureVariance(mean[0]));
  });

  it('feature spread is scale-free and 0 for identical directions', () => {
    expect(featureSpread([[1, 0], [3, 0]])).toBeCloseTo(0, 12);
    expect(featureSpread([[1, 0], [-1, 0]])).toBeCloseTo(1, 12);
    expect(featureSpread([[2, 1], [5, -3]])).toBeCloseTo(featureSpread([[20, 10], [50, -30]]), 12);
    expect(Number.isNaN(featureSpread([]))).toBe(true);
    expect(Number.isNaN(featureVariance([]))).toBe(true);
  });
});
