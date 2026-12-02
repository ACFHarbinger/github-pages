import { describe, expect, it } from 'vitest';
import {
  coverageRadius,
  estimateNormals,
  farthestPointSample,
  generateShape,
  icosphere,
  kNearestNeighbors,
  meanNormalError,
  meshEdges,
  randomSample,
  runPointCloudPipeline,
  SHAPES,
  torusMesh,
  voxelDownsample,
} from '../../../../src/simulations/three/geometry';
import type { Vec3 } from '../../../../src/simulations/three/vec3';

const fixedClock = () => 0;

describe('generateShape', () => {
  it('is deterministic for a seed and differs across seeds', () => {
    const a = generateShape('torus', { count: 300, noise: 0.05, seed: 3 });
    const b = generateShape('torus', { count: 300, noise: 0.05, seed: 3 });
    const c = generateShape('torus', { count: 300, noise: 0.05, seed: 4 });
    expect(a.points).toEqual(b.points);
    expect(a.points).not.toEqual(c.points);
  });

  it('produces the requested count with finite coordinates for every shape', () => {
    for (const shape of SHAPES) {
      const set = generateShape(shape.id, { count: 250, noise: 0.02, seed: 1 });
      if (shape.kind === 'cloud') expect(set.points).toHaveLength(250);
      expect(set.points.every((p) => p.every(Number.isFinite))).toBe(true);
      if (set.normals) expect(set.normals).toHaveLength(set.points.length);
    }
  });

  it('puts noiseless sphere points on the sphere with radial unit normals', () => {
    const set = generateShape('sphere', { count: 200, noise: 0, seed: 9 });
    set.points.forEach((p, i) => {
      expect(Math.hypot(...p)).toBeCloseTo(1.6, 10);
      const n = set.normals![i];
      expect(n[0] * p[0] + n[1] * p[1] + n[2] * p[2]).toBeCloseTo(1.6, 10);
    });
  });

  it('keeps the same base points when only the noise changes', () => {
    const clean = generateShape('plane', { count: 100, noise: 0, seed: 2 });
    const noisy = generateShape('plane', { count: 100, noise: 0.1, seed: 2 });
    const meanShift = noisy.points.reduce((s, p, i) => s + Math.hypot(p[0] - clean.points[i][0], p[2] - clean.points[i][2]), 0) / 100;
    expect(meanShift).toBeLessThan(0.3);
    expect(clean.points.every((p) => p[1] === 0)).toBe(true);
  });

  it('labels two moons in two balanced classes', () => {
    const set = generateShape('moons', { count: 200, seed: 1 });
    expect(set.labels!.filter((l) => l === 0)).toHaveLength(100);
    expect(set.labels!.filter((l) => l === 1)).toHaveLength(100);
  });

  it('clamps silly counts', () => {
    expect(generateShape('sphere', { count: 1 }).points).toHaveLength(16);
    expect(generateShape('sphere', { count: 1e9 }).points).toHaveLength(4000);
  });
});

describe('meshes', () => {
  it('builds an icosphere with Euler characteristic 2', () => {
    const mesh = icosphere(3);
    const edges = meshEdges(mesh.faces!);
    expect(mesh.points).toHaveLength(642);
    expect(mesh.faces).toHaveLength(1280);
    expect(mesh.points.length - edges.length + mesh.faces!.length).toBe(2);
  });

  it('builds a closed torus grid with Euler characteristic 0', () => {
    const mesh = torusMesh(12, 8);
    const edges = meshEdges(mesh.faces!);
    expect(mesh.points).toHaveLength(96);
    expect(mesh.points.length - edges.length + mesh.faces!.length).toBe(0);
  });
});

describe('sampling', () => {
  const cloud = generateShape('sphere', { count: 600, noise: 0, seed: 5 }).points;

  it('randomSample returns distinct sorted indices, deterministically', () => {
    const a = randomSample(100, 20, 'x');
    expect(a).toEqual(randomSample(100, 20, 'x'));
    expect(new Set(a).size).toBe(20);
    expect(a).toEqual([...a].sort((x, y) => x - y));
    expect(randomSample(5, 50, 1)).toHaveLength(5);
  });

  it('farthestPointSample starts at the given point and covers better than random sampling', () => {
    const fps = farthestPointSample(cloud, 64, 0);
    expect(fps[0]).toBe(0);
    expect(new Set(fps).size).toBe(64);
    const random = randomSample(cloud.length, 64, 'cover');
    expect(coverageRadius(cloud, fps)).toBeLessThan(coverageRadius(cloud, random));
  });

  it('handles empty requests', () => {
    expect(farthestPointSample(cloud, 0)).toEqual([]);
    expect(farthestPointSample([], 10)).toEqual([]);
    expect(coverageRadius(cloud, [])).toBe(Infinity);
  });

  it('voxelDownsample averages points per voxel and keeps every source point counted', () => {
    const points: Vec3[] = [
      [0.1, 0.1, 0.1],
      [0.3, 0.3, 0.3],
      [1.2, 0.1, 0.1],
    ];
    const out = voxelDownsample({ points, normals: null, labels: null, faces: null }, 1);
    expect(out.points).toHaveLength(2);
    expect(out.points[0][0]).toBeCloseTo(0.2);
    expect(out.members).toEqual([2, 1]);
    const sphere = voxelDownsample(generateShape('sphere', { count: 600, seed: 5 }), 0.4);
    expect(sphere.members.reduce((s, n) => s + n, 0)).toBe(600);
    expect(() => voxelDownsample({ points, normals: null, labels: null, faces: null }, 0)).toThrow();
  });
});

describe('neighbours and normals', () => {
  it('kNearestNeighbors returns the k closest other points, nearest first', () => {
    const points: Vec3[] = [
      [0, 0, 0],
      [1, 0, 0],
      [3, 0, 0],
      [0.5, 0, 0],
    ];
    expect(kNearestNeighbors(points, 2)[0]).toEqual([3, 1]);
    expect(kNearestNeighbors(points, 10)[2]).toEqual([1, 3, 0]);
    expect(kNearestNeighbors(points, 0)).toEqual([[], [], [], []]);
  });

  it('recovers the plane normal and reports near-zero error', () => {
    const set = generateShape('plane', { count: 300, noise: 0, seed: 1 });
    const { normals, variation } = estimateNormals(set.points, kNearestNeighbors(set.points, 8));
    expect(meanNormalError(normals, set.normals!)).toBeLessThan(1e-6);
    expect(Math.max(...variation)).toBeLessThan(1e-9);
  });

  it('gets worse with more noise', () => {
    const low = runPointCloudPipeline({ shape: 'sphere', count: 500, noise: 0.01 }, fixedClock).normalError!;
    const high = runPointCloudPipeline({ shape: 'sphere', count: 500, noise: 0.12 }, fixedClock).normalError!;
    expect(low).toBeLessThan(high);
  });

  it('orients sphere normals outwards', () => {
    const set = generateShape('sphere', { count: 300, noise: 0, seed: 1 });
    const { normals } = estimateNormals(set.points, kNearestNeighbors(set.points, 8));
    normals.forEach((n, i) => expect(n[0] * set.points[i][0] + n[1] * set.points[i][1] + n[2] * set.points[i][2]).toBeGreaterThan(0));
  });
});

describe('runPointCloudPipeline', () => {
  it('shows mesh edges for a full mesh and kNN edges otherwise', () => {
    const mesh = runPointCloudPipeline({ shape: 'icosphere' }, fixedClock);
    expect(mesh.edgeKind).toBe('mesh');
    expect(mesh.edges).toHaveLength(1920);
    const sampled = runPointCloudPipeline({ shape: 'icosphere', sampling: 'fps', sampleCount: 100 }, fixedClock);
    expect(sampled.edgeKind).toBe('knn');
    expect(sampled.points).toHaveLength(100);
    expect(sampled.coverage).toBeGreaterThan(0);
  });

  it('is deterministic apart from timings and has no exact normals for the helix', () => {
    const a = runPointCloudPipeline({ shape: 'helix', sampling: 'voxel', voxelSize: 0.3 }, fixedClock);
    const b = runPointCloudPipeline({ shape: 'helix', sampling: 'voxel', voxelSize: 0.3 }, fixedClock);
    expect(a).toEqual(b);
    expect(a.normalError).toBeNull();
    expect(a.timings).toEqual({ generate: 0, sample: 0, neighbors: 0, normals: 0 });
  });
});
