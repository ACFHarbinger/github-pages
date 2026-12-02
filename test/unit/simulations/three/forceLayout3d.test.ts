import { describe, expect, it } from 'vitest';
import { canonicalEdges, defaultIterations, forceLayout3d } from '../../../../src/simulations/three/forceLayout3d';
import { distance } from '../../../../src/simulations/three/vec3';

const nodes = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id }));
const edges = [
  { source: 'a', target: 'b' },
  { source: 'b', target: 'c' },
  { source: 'c', target: 'a' },
  { source: 'd', target: 'e' },
  { source: 'e', target: 'f' },
  { source: 'c', target: 'd' },
];

describe('forceLayout3d', () => {
  it('is deterministic for the same graph and seed', () => {
    const first = forceLayout3d(nodes, edges, { seed: 11, iterations: 120 });
    const second = forceLayout3d(nodes, edges, { seed: 11, iterations: 120 });
    expect(second.positions).toEqual(first.positions);
  });

  it('does not depend on input order', () => {
    const a = forceLayout3d(nodes, edges, { seed: 5, iterations: 80 });
    const b = forceLayout3d(nodes.slice().reverse(), edges.slice().reverse().map((e) => ({ source: e.target, target: e.source })), {
      seed: 5,
      iterations: 80,
    });
    for (const id of a.ids) {
      expect(b.positions[id][0]).toBeCloseTo(a.positions[id][0], 9);
      expect(b.positions[id][1]).toBeCloseTo(a.positions[id][1], 9);
      expect(b.positions[id][2]).toBeCloseTo(a.positions[id][2], 9);
    }
  });

  it('changes with the seed', () => {
    const a = forceLayout3d(nodes, edges, { seed: 1, iterations: 50 });
    const b = forceLayout3d(nodes, edges, { seed: 2, iterations: 50 });
    expect(b.positions).not.toEqual(a.positions);
  });

  it('fits inside the radius, keeps anchors at the origin and spreads nodes apart', () => {
    const result = forceLayout3d(nodes, edges, { seed: 3, radius: 4, anchor: 'c' });
    expect(result.positions.c).toEqual([0, 0, 0]);
    for (const id of result.ids) {
      const p = result.positions[id];
      expect(Math.hypot(p[0], p[1], p[2])).toBeLessThanOrEqual(4 + 1e-9);
      expect(p.every(Number.isFinite)).toBe(true);
    }
    const ids = result.ids;
    for (let i = 0; i < ids.length; i += 1) {
      for (let j = i + 1; j < ids.length; j += 1) {
        expect(distance(result.positions[ids[i]], result.positions[ids[j]])).toBeGreaterThan(0.05);
      }
    }
  });

  it('pulls linked nodes closer than unlinked ones on average', () => {
    const { positions } = forceLayout3d(nodes, edges, { seed: 9 });
    const linked = distance(positions.a, positions.b);
    const far = distance(positions.a, positions.f);
    expect(linked).toBeLessThan(far);
  });

  it('handles empty, single and degenerate inputs', () => {
    expect(forceLayout3d([], []).positions).toEqual({});
    expect(forceLayout3d([{ id: 'x' }], []).positions).toEqual({ x: [0, 0, 0] });
    const dupes = forceLayout3d([{ id: 'x' }, { id: 'x' }, { id: 'y' }], [{ source: 'x', target: 'x' }, { source: 'x', target: 'zzz' }]);
    expect(dupes.ids).toEqual(['x', 'y']);
  });

  it('canonicalizes edges and scales iterations for big graphs', () => {
    const merged = canonicalEdges(new Set(['a', 'b']), [
      { source: 'b', target: 'a' },
      { source: 'a', target: 'b', weight: 2 },
      { source: 'a', target: 'a' },
    ]);
    expect(merged).toEqual([{ a: 'a', b: 'b', weight: 3 }]);
    expect(defaultIterations(100)).toBe(300);
    expect(defaultIterations(600)).toBeLessThan(300);
    expect(defaultIterations(10000)).toBe(60);
  });
});
