import { describe, expect, it } from 'vitest';
import {
  buildSurfaceMesh,
  contourLevels,
  contourSegments,
  getSurface,
  heightTransform,
  inverseHeight,
  mixHex,
  quadraticSurface,
  resolvePreset,
  sampleSurface,
  SURFACE_IDS,
  toHex,
  toWorld,
} from '../../../../src/simulations/three/surfaces';
import type { SurfaceSample } from '../../../../src/simulations/three/surfaces';

describe('surfaces', () => {
  it.each(SURFACE_IDS)('%s: analytic gradient matches central differences', (id) => {
    const surface = getSurface(id, { condition: 7 });
    const h = 1e-6;
    const { xMin, xMax, yMin, yMax } = surface.domain;
    for (const [u, v] of [
      [0.2, 0.3],
      [0.7, 0.6],
      [0.45, 0.9],
      [0.1, 0.15],
    ]) {
      const x = xMin + u * (xMax - xMin);
      const y = yMin + v * (yMax - yMin);
      const [gx, gy] = surface.grad(x, y);
      const nx = (surface.f(x + h, y) - surface.f(x - h, y)) / (2 * h);
      const ny = (surface.f(x, y + h) - surface.f(x, y - h)) / (2 * h);
      const scale = 1 + Math.abs(nx) + Math.abs(ny);
      expect(Math.abs(gx - nx) / scale).toBeLessThan(1e-5);
      expect(Math.abs(gy - ny) / scale).toBeLessThan(1e-5);
    }
  });

  it.each(SURFACE_IDS.filter((id) => id !== 'monkey-saddle'))('%s: f is 0 at every known minimum', (id) => {
    const surface = getSurface(id);
    expect(surface.minValue).toBe(0);
    for (const [x, y] of surface.minima) expect(surface.f(x, y)).toBeCloseTo(0, 6);
  });

  it('the monkey saddle has a zero gradient at the origin and no minimum', () => {
    const saddle = getSurface('monkey-saddle');
    expect(saddle.minValue).toBeNull();
    expect(saddle.grad(0, 0).map(Math.abs)).toEqual([0, 0]);
    expect(saddle.f(-1, 0)).toBeLessThan(0);
    expect(saddle.f(1, 0)).toBeGreaterThan(0);
  });

  it('every start point lies inside the plotted domain', () => {
    for (const id of SURFACE_IDS) {
      const { domain, starts } = getSurface(id);
      expect(starts.length).toBeGreaterThan(0);
      for (const { point } of starts) {
        expect(point[0]).toBeGreaterThanOrEqual(domain.xMin);
        expect(point[0]).toBeLessThanOrEqual(domain.xMax);
        expect(point[1]).toBeGreaterThanOrEqual(domain.yMin);
        expect(point[1]).toBeLessThanOrEqual(domain.yMax);
      }
    }
  });

  it('the quadratic bowl uses the requested condition number and rejects invalid ones', () => {
    expect(quadraticSurface(25).grad(1, 1)).toEqual([1, 25]);
    expect(quadraticSurface(25).label).toContain('25');
    expect(quadraticSurface(0.5).grad(1, 1)).toEqual([1, 10]);
    expect(quadraticSurface(Number.NaN).grad(1, 1)).toEqual([1, 10]);
  });

  it('resolves presets and aliases, and returns null for unknown names', () => {
    expect(resolvePreset('rosenbrock')).toEqual({ surface: 'rosenbrock' });
    expect(resolvePreset(' Himmelblau ')).toEqual({ surface: 'himmelblau' });
    expect(resolvePreset('ill-conditioned')).toEqual({ surface: 'quadratic', condition: 25 });
    expect(resolvePreset('saddle')).toEqual({ surface: 'monkey-saddle' });
    expect(resolvePreset('no-such-surface')).toBeNull();
    expect(resolvePreset(undefined)).toBeNull();
    expect(resolvePreset('')).toBeNull();
  });

  it('samples the domain corners and tracks min and max', () => {
    const surface = getSurface('rosenbrock');
    const sample = sampleSurface(surface, 5);
    expect(sample.values).toHaveLength(25);
    expect(sample.values[0]).toBeCloseTo(surface.f(-2, -1));
    expect(sample.values[24]).toBeCloseTo(surface.f(2, 3));
    expect(sample.min).toBe(Math.min(...Array.from(sample.values)));
    expect(sample.max).toBe(Math.max(...Array.from(sample.values)));
    expect(sampleSurface(surface, 1).resolution).toBe(2);
  });

  it('height transforms are monotonic, clamped to [0, 1] and inverted by inverseHeight', () => {
    for (const id of ['rosenbrock', 'quadratic', 'monkey-saddle'] as const) {
      const surface = getSurface(id);
      const sample = sampleSurface(surface, 24);
      const t = heightTransform(surface, sample);
      expect(t(sample.min)).toBe(0);
      expect(t(sample.max)).toBeCloseTo(1);
      expect(t(sample.max * 10 + 10)).toBe(1);
      expect(t(sample.min - 100)).toBe(0);
      expect(t(Number.NaN)).toBe(0);
      expect(t(Number.POSITIVE_INFINITY)).toBe(1);
      const mid = inverseHeight(surface, sample, 0.5);
      expect(t(mid)).toBeCloseTo(0.5, 9);
      expect(t(inverseHeight(surface, sample, 0.25))).toBeLessThan(t(mid));
    }
  });

  it('log scaling keeps a valley visible on Rosenbrock', () => {
    const surface = getSurface('rosenbrock');
    const sample = sampleSurface(surface, 48);
    // f = 1 is a tiny fraction of the max (thousands) but should still sit visibly above 0.
    expect(heightTransform(surface, sample)(1)).toBeGreaterThan(0.05);
  });

  it('a flat sample maps every value to 0', () => {
    const t = heightTransform(getSurface('quadratic'), { min: 2, max: 2 });
    expect(t(2)).toBe(0);
  });

  it('builds mesh buffers with one vertex per sample and two triangles per cell', () => {
    const surface = getSurface('himmelblau');
    const sample = sampleSurface(surface, 6);
    const mesh = buildSurfaceMesh(surface, sample, { low: '#000000', high: '#ffffff' }, { size: 6, height: 2 });
    expect(mesh.positions).toHaveLength(36 * 3);
    expect(mesh.colors).toHaveLength(36 * 3);
    expect(mesh.indices).toHaveLength(25 * 6);
    expect(Math.max(...Array.from(mesh.indices))).toBe(35);
    // First vertex: domain corner (xMin, yMin) maps to x = -3, z = +3.
    expect(Array.from(mesh.positions.slice(0, 3)).map((v) => Number(v.toFixed(4)))).toEqual([-3, Number(mesh.positions[1].toFixed(4)), 3]);
    for (let i = 1; i < mesh.positions.length; i += 3) {
      expect(mesh.positions[i]).toBeGreaterThanOrEqual(0);
      expect(mesh.positions[i]).toBeLessThanOrEqual(2 + 1e-6);
    }
    // Colour tracks height: the highest vertex is the lightest.
    const heights = Array.from({ length: 36 }, (_, k) => mesh.positions[k * 3 + 1]);
    const top = heights.indexOf(Math.max(...heights));
    expect(mesh.colors[top * 3]).toBeCloseTo(1, 5);
  });

  it('maps domain points to world space', () => {
    const domain = { xMin: 0, xMax: 2, yMin: 0, yMax: 2 };
    expect(toWorld(domain, () => 0.5, [1, 1], 0, { size: 4, height: 2 })).toEqual([0, 1, 0]);
    expect(toWorld(domain, () => 1, [2, 0], 0, { size: 4, height: 2 })).toEqual([2, 2, 2]);
  });

  it('mixes and formats colours', () => {
    expect(toHex(mixHex('#000000', '#ffffff', 0.5))).toBe('#808080');
    expect(toHex(mixHex('#ff0000', '#0000ff', 0))).toBe('#ff0000');
    expect(toHex(mixHex('#ff0000', '#0000ff', 2))).toBe('#0000ff');
    expect(toHex(mixHex('#fff', 'bad', Number.NaN))).toBe('#ffffff');
  });

  it('contour levels are increasing and inside the sampled range', () => {
    const surface = getSurface('beale');
    const sample = sampleSurface(surface, 32);
    const levels = contourLevels(surface, sample, 8);
    expect(levels).toHaveLength(8);
    for (let i = 1; i < levels.length; i += 1) expect(levels[i]).toBeGreaterThan(levels[i - 1]);
    expect(levels[0]).toBeGreaterThan(sample.min);
    expect(levels[7]).toBeLessThan(sample.max);
  });
});

describe('contourSegments (marching squares)', () => {
  const grid = (n: number, fn: (i: number, j: number) => number): SurfaceSample => {
    const values = new Float64Array(n * n);
    for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) values[j * n + i] = fn(i, j);
    return { resolution: n, values, min: Math.min(...Array.from(values)), max: Math.max(...Array.from(values)) };
  };

  it('finds a vertical line for a field that increases with x', () => {
    const segments = contourSegments(grid(4, (i) => i), 1.5);
    expect(segments).toHaveLength(3);
    for (const [x1, , x2] of segments) {
      expect(x1).toBeCloseTo(1.5);
      expect(x2).toBeCloseTo(1.5);
    }
  });

  it('returns nothing for a level outside the range', () => {
    expect(contourSegments(grid(4, (i, j) => i + j), 99)).toEqual([]);
    expect(contourSegments(grid(4, (i, j) => i + j), -1)).toEqual([]);
  });

  it('closes a ring around a peak, every endpoint on a cell edge', () => {
    const sample = grid(9, (i, j) => -((i - 4) ** 2 + (j - 4) ** 2));
    const segments = contourSegments(sample, -6);
    expect(segments.length).toBeGreaterThanOrEqual(8);
    // Each endpoint is shared by exactly two segments in a closed ring.
    const key = (x: number, y: number) => `${x.toFixed(6)},${y.toFixed(6)}`;
    const counts = new Map<string, number>();
    for (const [x1, y1, x2, y2] of segments) {
      counts.set(key(x1, y1), (counts.get(key(x1, y1)) ?? 0) + 1);
      counts.set(key(x2, y2), (counts.get(key(x2, y2)) ?? 0) + 1);
    }
    for (const count of Array.from(counts.values())) expect(count).toBe(2);
  });

  it('resolves saddle cells into two segments', () => {
    const saddle: SurfaceSample = { resolution: 2, values: Float64Array.from([1, 0, 0, 1]), min: 0, max: 1 };
    expect(contourSegments(saddle, 0.5)).toHaveLength(2);
  });
});
