/**
 * Procedural point clouds and meshes, plus the classic point-cloud operations
 * the `point-cloud-3d` demo shows: random and farthest-point sampling, voxel
 * downsampling, k-nearest neighbours and normal estimation by local PCA.
 *
 * Pure and deterministic: every random choice comes from a seeded `createRng`,
 * so the same configuration always gives the same points. No three.js here;
 * the scene turns the `Vec3` arrays into buffers.
 *
 * References:
 * - Farthest-point sampling as used for set abstraction in PointNet++
 *   (Qi, Yi, Su and Guibas, NeurIPS 2017, arXiv:1706.02413).
 * - Normal estimation by the smallest-eigenvalue eigenvector of the local
 *   covariance (Hoppe, DeRose, Duchamp, McDonald and Stuetzle, SIGGRAPH 1992).
 */

import { symmetricEigen } from './linalg';
import { createRng } from './rng';
import type { Rng } from './rng';
import { centroid, dot, normalize, sub } from './vec3';
import type { Vec3 } from './vec3';

export type CloudShape = 'sphere' | 'torus' | 'helix' | 'plane' | 'moons';
export type MeshShape = 'icosphere' | 'torus-mesh';
export type ShapeId = CloudShape | MeshShape;

export interface ShapeInfo {
  id: ShapeId;
  label: string;
  kind: 'cloud' | 'mesh';
  /** One sentence, shown in the summary and the fallback. */
  description: string;
}

export const SHAPES: readonly ShapeInfo[] = [
  { id: 'sphere', label: 'Sphere', kind: 'cloud', description: 'Points drawn uniformly on the surface of a sphere.' },
  { id: 'torus', label: 'Torus', kind: 'cloud', description: 'Points drawn uniformly (by area) on a ring torus.' },
  { id: 'helix', label: 'Helix', kind: 'cloud', description: 'Points along a helical curve; a curve has no surface normal, so normal estimates are arbitrary here.' },
  { id: 'plane', label: 'Noisy plane', kind: 'cloud', description: 'Points on a flat square; raise the noise to see normal estimates degrade.' },
  { id: 'moons', label: 'Two moons (3D)', kind: 'cloud', description: 'The two interleaved half-circles of the two-moons toy dataset, extruded into curved sheets.' },
  { id: 'icosphere', label: 'Icosphere mesh', kind: 'mesh', description: 'An icosahedron subdivided three times and projected onto a sphere (642 vertices).' },
  { id: 'torus-mesh', label: 'Torus mesh', kind: 'mesh', description: 'A regular quad grid wrapped around a torus and split into triangles (800 vertices).' },
];

export function shapeInfo(id: ShapeId): ShapeInfo {
  return SHAPES.find((shape) => shape.id === id) ?? SHAPES[0];
}

export function isShapeId(value: unknown): value is ShapeId {
  return typeof value === 'string' && SHAPES.some((shape) => shape.id === value);
}

export type Triangle = readonly [number, number, number];
export type Edge = readonly [number, number];

export interface PointSet {
  points: Vec3[];
  /** Exact surface normals where the shape defines them (null for the helix). */
  normals: Vec3[] | null;
  /** Class per point (two moons: 0 or 1), otherwise null. */
  labels: number[] | null;
  /** Triangles (meshes only). */
  faces: Triangle[] | null;
}

export interface GenerateOptions {
  /** Number of points for clouds (meshes have a fixed vertex count). */
  count?: number;
  /** Standard deviation of Gaussian jitter added to every coordinate (world units). */
  noise?: number;
  seed?: number | string;
}

export const SHAPE_RADIUS = 1.6;
export const MIN_POINTS = 16;
export const MAX_POINTS = 4000;

const TORUS_MAJOR = 1.4;
const TORUS_MINOR = 0.5;

function clampCount(count: number | undefined): number {
  if (count === undefined || !Number.isFinite(count)) return 1200;
  return Math.max(MIN_POINTS, Math.min(MAX_POINTS, Math.round(count)));
}

function torusPoint(u: number, v: number): { point: Vec3; normal: Vec3 } {
  const ring = TORUS_MAJOR + TORUS_MINOR * Math.cos(v);
  return {
    point: [ring * Math.cos(u), TORUS_MINOR * Math.sin(v), ring * Math.sin(u)],
    normal: [Math.cos(v) * Math.cos(u), Math.sin(v), Math.cos(v) * Math.sin(u)],
  };
}

function sphereCloud(count: number, rng: Rng): PointSet {
  const points: Vec3[] = [];
  const normals: Vec3[] = [];
  for (let i = 0; i < count; i += 1) {
    const n = rng.onSphere();
    normals.push(n);
    points.push([n[0] * SHAPE_RADIUS, n[1] * SHAPE_RADIUS, n[2] * SHAPE_RADIUS]);
  }
  return { points, normals, labels: null, faces: null };
}

function torusCloud(count: number, rng: Rng): PointSet {
  const points: Vec3[] = [];
  const normals: Vec3[] = [];
  // Rejection sampling makes the density uniform per unit area (the outer rim is larger).
  while (points.length < count) {
    const u = rng.range(0, Math.PI * 2);
    const v = rng.range(0, Math.PI * 2);
    if (rng.next() * (TORUS_MAJOR + TORUS_MINOR) > TORUS_MAJOR + TORUS_MINOR * Math.cos(v)) continue;
    const { point, normal } = torusPoint(u, v);
    points.push(point);
    normals.push(normal);
  }
  return { points, normals, labels: null, faces: null };
}

function helixCloud(count: number, rng: Rng): PointSet {
  const points: Vec3[] = [];
  const turns = 2.5;
  for (let i = 0; i < count; i += 1) {
    const s = rng.next();
    const t = s * turns * Math.PI * 2;
    points.push([0.95 * Math.cos(t), (s - 0.5) * 3.2, 0.95 * Math.sin(t)]);
  }
  return { points, normals: null, labels: null, faces: null };
}

function planeCloud(count: number, rng: Rng): PointSet {
  const points: Vec3[] = [];
  const normals: Vec3[] = [];
  for (let i = 0; i < count; i += 1) {
    points.push([rng.range(-1.8, 1.8), 0, rng.range(-1.8, 1.8)]);
    normals.push([0, 1, 0]);
  }
  return { points, normals, labels: null, faces: null };
}

/**
 * Two moons (as in scikit-learn's `make_moons`): upper arc (cos t, sin t) and
 * lower arc (1 - cos t, 0.5 - sin t) for t in [0, pi], centred, scaled by 1.4
 * and extruded along z, so each moon becomes a curved sheet with a known normal.
 */
function moonsCloud(count: number, rng: Rng): PointSet {
  const points: Vec3[] = [];
  const normals: Vec3[] = [];
  const labels: number[] = [];
  const s = 1.4;
  for (let i = 0; i < count; i += 1) {
    const label = i % 2;
    const t = rng.range(0, Math.PI);
    const z = rng.range(-0.6, 0.6);
    if (label === 0) {
      points.push([(Math.cos(t) - 0.5) * s, (Math.sin(t) - 0.25) * s, z]);
      normals.push([Math.cos(t), Math.sin(t), 0]);
    } else {
      points.push([(0.5 - Math.cos(t)) * s, (0.25 - Math.sin(t)) * s, z]);
      normals.push([-Math.cos(t), -Math.sin(t), 0]);
    }
    labels.push(label);
  }
  return { points, normals, labels, faces: null };
}

/** Icosahedron subdivided `level` times (each triangle -> 4), vertices projected to the sphere. */
export function icosphere(level = 3, radius = SHAPE_RADIUS): PointSet {
  const t = (1 + Math.sqrt(5)) / 2;
  const unit: Vec3[] = (
    [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
      [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
      [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
    ] as Vec3[]
  ).map((v) => normalize(v));
  let faces: Triangle[] = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  const vertices = unit.slice();
  for (let l = 0; l < Math.max(0, Math.floor(level)); l += 1) {
    const cache = new Map<string, number>();
    const midpoint = (a: number, b: number) => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      const cached = cache.get(key);
      if (cached !== undefined) return cached;
      const va = vertices[a];
      const vb = vertices[b];
      vertices.push(normalize([(va[0] + vb[0]) / 2, (va[1] + vb[1]) / 2, (va[2] + vb[2]) / 2]));
      cache.set(key, vertices.length - 1);
      return vertices.length - 1;
    };
    const next: Triangle[] = [];
    for (const [a, b, c] of faces) {
      const ab = midpoint(a, b);
      const bc = midpoint(b, c);
      const ca = midpoint(c, a);
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = next;
  }
  return {
    points: vertices.map((v) => [v[0] * radius, v[1] * radius, v[2] * radius] as Vec3),
    normals: vertices,
    labels: null,
    faces,
  };
}

/** Torus as a `radial` x `tubular` grid of vertices (wrapping in both directions), two triangles per cell. */
export function torusMesh(radial = 40, tubular = 20): PointSet {
  const points: Vec3[] = [];
  const normals: Vec3[] = [];
  for (let i = 0; i < radial; i += 1) {
    for (let j = 0; j < tubular; j += 1) {
      const { point, normal } = torusPoint((i / radial) * Math.PI * 2, (j / tubular) * Math.PI * 2);
      points.push(point);
      normals.push(normal);
    }
  }
  const faces: Triangle[] = [];
  const index = (i: number, j: number) => (i % radial) * tubular + (j % tubular);
  for (let i = 0; i < radial; i += 1) {
    for (let j = 0; j < tubular; j += 1) {
      const a = index(i, j);
      const b = index(i + 1, j);
      const c = index(i + 1, j + 1);
      const d = index(i, j + 1);
      faces.push([a, b, d], [b, c, d]);
    }
  }
  return { points, normals, labels: null, faces };
}

/** Adds isotropic Gaussian jitter (standard deviation `sigma`) to every coordinate. */
export function addNoise(points: readonly Vec3[], sigma: number, rng: Rng): Vec3[] {
  if (!(sigma > 0)) return points.slice();
  return points.map((p) => [p[0] + rng.normal(0, sigma), p[1] + rng.normal(0, sigma), p[2] + rng.normal(0, sigma)] as Vec3);
}

/**
 * Builds a shape. The base geometry and the noise use separate seeded streams,
 * so changing the noise level moves the same points rather than drawing new ones.
 */
export function generateShape(shape: ShapeId, options: GenerateOptions = {}): PointSet {
  const seed = options.seed ?? 7;
  const count = clampCount(options.count);
  const rng = createRng(`${seed}:${shape}`);
  let base: PointSet;
  switch (shape) {
    case 'torus':
      base = torusCloud(count, rng);
      break;
    case 'helix':
      base = helixCloud(count, rng);
      break;
    case 'plane':
      base = planeCloud(count, rng);
      break;
    case 'moons':
      base = moonsCloud(count, rng);
      break;
    case 'icosphere':
      base = icosphere(3);
      break;
    case 'torus-mesh':
      base = torusMesh(40, 20);
      break;
    case 'sphere':
    default:
      base = sphereCloud(count, rng);
  }
  const noise = Math.max(0, options.noise ?? 0);
  return { ...base, points: addNoise(base.points, noise, createRng(`${seed}:${shape}:noise`)) };
}

/** Keeps the listed points (and their normals and labels); faces are dropped. */
export function subsetPointSet(set: PointSet, indices: readonly number[]): PointSet {
  return {
    points: indices.map((i) => set.points[i]),
    normals: set.normals ? indices.map((i) => set.normals![i]) : null,
    labels: set.labels ? indices.map((i) => set.labels![i]) : null,
    faces: null,
  };
}

/** `m` distinct indices chosen uniformly at random (partial Fisher-Yates), in ascending order. */
export function randomSample(n: number, m: number, seed: number | string = 1): number[] {
  const take = Math.max(0, Math.min(n, Math.floor(m)));
  const rng = createRng(seed);
  const pool = Array.from({ length: n }, (_, i) => i);
  for (let i = 0; i < take; i += 1) {
    const j = i + rng.int(n - i);
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, take).sort((a, b) => a - b);
}

function distanceSq(a: Vec3, b: Vec3): number {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  const dz = a[2] - b[2];
  return dx * dx + dy * dy + dz * dz;
}

/**
 * Farthest-point sampling: start from `start`, then repeatedly add the point
 * whose distance to the chosen set is largest. O(n * m). Returns indices in
 * the order they were chosen. Ties go to the lowest index (deterministic).
 */
export function farthestPointSample(points: readonly Vec3[], m: number, start = 0): number[] {
  const n = points.length;
  const take = Math.max(0, Math.min(n, Math.floor(m)));
  if (take === 0) return [];
  const nearest = new Float64Array(n).fill(Infinity);
  const chosen: number[] = [];
  let current = Math.max(0, Math.min(n - 1, start));
  for (let s = 0; s < take; s += 1) {
    chosen.push(current);
    nearest[current] = -1;
    let best = -1;
    let bestDistance = -Infinity;
    for (let i = 0; i < n; i += 1) {
      if (nearest[i] < 0) continue;
      const d = distanceSq(points[i], points[current]);
      if (d < nearest[i]) nearest[i] = d;
      if (nearest[i] > bestDistance) {
        bestDistance = nearest[i];
        best = i;
      }
    }
    if (best < 0) break;
    current = best;
  }
  return chosen;
}

/** Smallest distance from any point to its nearest chosen sample (lower = better coverage). */
export function coverageRadius(points: readonly Vec3[], sampleIndices: readonly number[]): number {
  if (sampleIndices.length === 0 || points.length === 0) return Infinity;
  let worst = 0;
  for (const p of points) {
    let best = Infinity;
    for (const s of sampleIndices) {
      const d = distanceSq(p, points[s]);
      if (d < best) best = d;
    }
    if (best > worst) worst = best;
  }
  return Math.sqrt(worst);
}

/**
 * Voxel-grid downsampling: bucket points into cubes of side `voxelSize` and
 * replace each occupied cube by the mean of its points (normals are averaged
 * and renormalised; the label is the first point's). Output order follows the
 * first point that landed in each voxel.
 */
export function voxelDownsample(set: PointSet, voxelSize: number): PointSet & { members: number[] } {
  if (!(voxelSize > 0)) throw new Error('voxelDownsample(): voxelSize must be positive');
  const buckets = new Map<string, { sum: [number, number, number]; normal: [number, number, number]; count: number; label: number }>();
  const order: string[] = [];
  set.points.forEach((p, i) => {
    const key = `${Math.floor(p[0] / voxelSize)},${Math.floor(p[1] / voxelSize)},${Math.floor(p[2] / voxelSize)}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { sum: [0, 0, 0], normal: [0, 0, 0], count: 0, label: set.labels ? set.labels[i] : 0 };
      buckets.set(key, bucket);
      order.push(key);
    }
    bucket.sum[0] += p[0];
    bucket.sum[1] += p[1];
    bucket.sum[2] += p[2];
    if (set.normals) {
      const n = set.normals[i];
      bucket.normal[0] += n[0];
      bucket.normal[1] += n[1];
      bucket.normal[2] += n[2];
    }
    bucket.count += 1;
  });
  const buckets2 = order.map((key) => buckets.get(key)!);
  return {
    points: buckets2.map((b) => [b.sum[0] / b.count, b.sum[1] / b.count, b.sum[2] / b.count] as Vec3),
    normals: set.normals ? buckets2.map((b) => normalize(b.normal)) : null,
    labels: set.labels ? buckets2.map((b) => b.label) : null,
    faces: null,
    members: buckets2.map((b) => b.count),
  };
}

/**
 * Indices of the `k` nearest other points for every point (brute force,
 * O(n² k); fine for the few thousand points used here). Sorted nearest first;
 * ties go to the lower index.
 */
export function kNearestNeighbors(points: readonly Vec3[], k: number): number[][] {
  const n = points.length;
  const kk = Math.max(0, Math.min(n - 1, Math.floor(k)));
  if (kk === 0 || !Number.isFinite(kk)) return points.map(() => []);
  const result: number[][] = [];
  for (let i = 0; i < n; i += 1) {
    const ids: number[] = [];
    const ds: number[] = [];
    for (let j = 0; j < n; j += 1) {
      if (j === i) continue;
      const d = distanceSq(points[i], points[j]);
      if (ids.length === kk && d >= ds[kk - 1]) continue;
      let pos = ids.length === kk ? kk - 1 : ids.length;
      if (ids.length < kk) {
        ids.push(j);
        ds.push(d);
      }
      while (pos > 0 && ds[pos - 1] > d) {
        ids[pos] = ids[pos - 1];
        ds[pos] = ds[pos - 1];
        pos -= 1;
      }
      ids[pos] = j;
      ds[pos] = d;
    }
    result.push(ids);
  }
  return result;
}

/** 3x3 covariance of the given points about their mean. */
export function covariance3(points: readonly Vec3[]): number[][] {
  const c = centroid(points);
  const m = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (const p of points) {
    const d = sub(p, c);
    for (let r = 0; r < 3; r += 1) for (let s = 0; s < 3; s += 1) m[r][s] += d[r] * d[s];
  }
  const scale = points.length > 0 ? 1 / points.length : 0;
  return m.map((row) => row.map((v) => v * scale));
}

export interface NormalEstimate {
  normals: Vec3[];
  /**
   * Surface variation λ_min / (λ1 + λ2 + λ3) per point (Pauly, Gross and
   * Kobbelt 2002): 0 on a perfect plane, up to 1/3 for isotropic scatter.
   */
  variation: number[];
}

/**
 * Normal per point = eigenvector of the smallest eigenvalue of the covariance
 * of the point and its k nearest neighbours. PCA can't tell inside from
 * outside, so each normal is flipped to point away from the cloud's centroid
 * (a common heuristic; it fails on shapes that wrap around the centroid twice).
 */
export function estimateNormals(points: readonly Vec3[], neighbors: readonly (readonly number[])[]): NormalEstimate {
  const center = centroid(points);
  const normals: Vec3[] = [];
  const variation: number[] = [];
  points.forEach((p, i) => {
    const local = [p, ...(neighbors[i] ?? []).map((j) => points[j])];
    if (local.length < 3) {
      normals.push([0, 1, 0]);
      variation.push(0);
      return;
    }
    const { values, vectors } = symmetricEigen(covariance3(local), { order: 'asc' });
    let n = normalize(vectors[0] as unknown as Vec3);
    if (dot(n, sub(p, center)) < 0) n = [-n[0], -n[1], -n[2]];
    normals.push(n);
    const total = values[0] + values[1] + values[2];
    variation.push(total > 0 ? Math.max(0, values[0]) / total : 0);
  });
  return { normals, variation };
}

/** Mean unsigned angle in degrees between estimated and true normals (orientation ignored). */
export function meanNormalError(estimated: readonly Vec3[], truth: readonly Vec3[]): number {
  const n = Math.min(estimated.length, truth.length);
  if (n === 0) return NaN;
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    const c = Math.min(1, Math.abs(dot(normalize(estimated[i]), normalize(truth[i]))));
    sum += (Math.acos(c) * 180) / Math.PI;
  }
  return sum / n;
}

/** Unique undirected edges of a triangle list, sorted. */
export function meshEdges(faces: readonly Triangle[]): Edge[] {
  const seen = new Set<string>();
  const edges: Edge[] = [];
  for (const [a, b, c] of faces) {
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const lo = Math.min(u, v);
      const hi = Math.max(u, v);
      const key = `${lo}_${hi}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push([lo, hi]);
    }
  }
  return edges.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
}

/** Unique undirected edges of a kNN graph. */
export function neighborEdges(neighbors: readonly (readonly number[])[]): Edge[] {
  const seen = new Set<string>();
  const edges: Edge[] = [];
  neighbors.forEach((list, i) => {
    for (const j of list) {
      const lo = Math.min(i, j);
      const hi = Math.max(i, j);
      const key = `${lo}_${hi}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push([lo, hi]);
    }
  });
  return edges;
}

// ---------------------------------------------------------------------------
// The demo's whole pipeline in one call
// ---------------------------------------------------------------------------

export type SamplingMethod = 'none' | 'random' | 'fps' | 'voxel';

export const SAMPLING_LABELS: Record<SamplingMethod, string> = {
  none: 'All points',
  random: 'Random sample',
  fps: 'Farthest-point sample',
  voxel: 'Voxel grid',
};

export interface PipelineConfig {
  shape: ShapeId;
  count: number;
  noise: number;
  seed: number;
  sampling: SamplingMethod;
  /** Target size for random and farthest-point sampling. */
  sampleCount: number;
  /** Cube side for voxel downsampling. */
  voxelSize: number;
  /** Neighbours used for normal estimation (and the kNN graph). */
  k: number;
}

export const DEFAULT_PIPELINE: Readonly<PipelineConfig> = Object.freeze({
  shape: 'sphere',
  count: 1200,
  noise: 0.02,
  seed: 7,
  sampling: 'none',
  sampleCount: 256,
  voxelSize: 0.3,
  k: 10,
});

export interface PipelineTimings {
  generate: number;
  sample: number;
  neighbors: number;
  normals: number;
}

export interface PipelineResult {
  config: PipelineConfig;
  /** Points before sampling. */
  sourceCount: number;
  points: Vec3[];
  labels: number[] | null;
  truthNormals: Vec3[] | null;
  estimatedNormals: Vec3[];
  variation: number[];
  neighbors: number[][];
  /** Mesh edges when the full mesh is shown, otherwise the kNN graph. */
  edges: Edge[];
  edgeKind: 'mesh' | 'knn';
  /** Mean angle (degrees) between estimated and exact normals; null when the shape has none. */
  normalError: number | null;
  /** Worst distance from a source point to its nearest kept point (random and FPS only). */
  coverage: number | null;
  timings: PipelineTimings;
}

function defaultNow(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
}

/**
 * Generate -> sample -> kNN -> normals. Results are deterministic; only the
 * `timings` depend on the machine (they're measured with `now`).
 */
export function runPointCloudPipeline(partial: Partial<PipelineConfig> = {}, now: () => number = defaultNow): PipelineResult {
  const config: PipelineConfig = { ...DEFAULT_PIPELINE, ...partial };
  const t0 = now();
  const source = generateShape(config.shape, { count: config.count, noise: config.noise, seed: config.seed });
  const t1 = now();

  let set: PointSet = source;
  let coverage: number | null = null;
  if (config.sampling === 'random' || config.sampling === 'fps') {
    const indices =
      config.sampling === 'random'
        ? randomSample(source.points.length, config.sampleCount, `${config.seed}:sample`)
        : farthestPointSample(source.points, config.sampleCount, 0);
    set = subsetPointSet(source, indices);
    coverage = coverageRadius(source.points, indices);
  } else if (config.sampling === 'voxel') {
    set = voxelDownsample(source, config.voxelSize);
  }
  const t2 = now();

  const neighbors = kNearestNeighbors(set.points, config.k);
  const t3 = now();
  const { normals, variation } = estimateNormals(set.points, neighbors);
  const t4 = now();

  const showMesh = Boolean(source.faces) && config.sampling === 'none';
  return {
    config,
    sourceCount: source.points.length,
    points: set.points,
    labels: set.labels,
    truthNormals: set.normals,
    estimatedNormals: normals,
    variation,
    neighbors,
    edges: showMesh ? meshEdges(source.faces!) : neighborEdges(neighbors),
    edgeKind: showMesh ? 'mesh' : 'knn',
    normalError: set.normals ? meanNormalError(normals, set.normals) : null,
    coverage,
    timings: { generate: t1 - t0, sample: t2 - t1, neighbors: t3 - t2, normals: t4 - t3 },
  };
}
