/**
 * Seeded synthetic 2D classification datasets (illustrative, not benchmarks).
 * Shapes follow the classic toy problems (blobs, two moons, circles, XOR,
 * spirals). Points are roughly inside [-1.5, 1.5]^2.
 */
import { createRng, type Rng } from './rng';
import type { Vec } from './linalg';

export interface Dataset2D {
  /** `[x, y]` pairs. */
  points: Vec[];
  /** Integer class per point, 0-based. */
  labels: number[];
  classes: number;
}

export type Dataset2DKind = 'blobs' | 'moons' | 'circles' | 'xor' | 'spirals';

export const DATASET_2D_KINDS: readonly Dataset2DKind[] = ['blobs', 'moons', 'circles', 'xor', 'spirals'];

export interface Dataset2DOptions {
  /** Total number of points (split evenly across classes). Default 200. */
  n?: number;
  /** Gaussian noise standard deviation. Default depends on the kind. */
  noise?: number;
  seed?: number;
  /** Number of classes (blobs and spirals only). Default 2 for blobs, 3 for spirals. */
  classes?: number;
}

function finalize(points: Vec[], labels: number[], classes: number, rng: Rng): Dataset2D {
  // Interleave classes so prefixes of the dataset stay balanced.
  const order = rng.shuffle(points.map((_, i) => i));
  return { points: order.map((i) => points[i]), labels: order.map((i) => labels[i]), classes };
}

export function makeBlobs({ n = 200, noise = 0.25, seed = 1, classes = 2 }: Dataset2DOptions = {}): Dataset2D {
  const rng = createRng(seed);
  const points: Vec[] = [];
  const labels: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const c = i % classes;
    const angle = (2 * Math.PI * c) / classes + Math.PI / 4;
    points.push([0.8 * Math.cos(angle) + rng.gaussian(0, noise), 0.8 * Math.sin(angle) + rng.gaussian(0, noise)]);
    labels.push(c);
  }
  return finalize(points, labels, classes, rng);
}

export function makeMoons({ n = 200, noise = 0.1, seed = 1 }: Dataset2DOptions = {}): Dataset2D {
  const rng = createRng(seed);
  const points: Vec[] = [];
  const labels: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const c = i % 2;
    const t = rng.uniform(0, Math.PI);
    const x = c === 0 ? Math.cos(t) : 1 - Math.cos(t);
    const y = c === 0 ? Math.sin(t) : 0.5 - Math.sin(t);
    // Centre on the origin.
    points.push([x - 0.5 + rng.gaussian(0, noise), y - 0.25 + rng.gaussian(0, noise)]);
    labels.push(c);
  }
  return finalize(points, labels, 2, rng);
}

export function makeCircles({ n = 200, noise = 0.08, seed = 1 }: Dataset2DOptions = {}): Dataset2D {
  const rng = createRng(seed);
  const points: Vec[] = [];
  const labels: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const c = i % 2;
    const r = c === 0 ? 1.1 : 0.45;
    const t = rng.uniform(0, 2 * Math.PI);
    points.push([r * Math.cos(t) + rng.gaussian(0, noise), r * Math.sin(t) + rng.gaussian(0, noise)]);
    labels.push(c);
  }
  return finalize(points, labels, 2, rng);
}

export function makeXor({ n = 200, noise = 0.12, seed = 1 }: Dataset2DOptions = {}): Dataset2D {
  const rng = createRng(seed);
  const points: Vec[] = [];
  const labels: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const sx = rng.bernoulli(0.5) ? 1 : -1;
    const sy = rng.bernoulli(0.5) ? 1 : -1;
    points.push([sx * 0.7 + rng.gaussian(0, noise), sy * 0.7 + rng.gaussian(0, noise)]);
    labels.push(sx === sy ? 0 : 1);
  }
  return finalize(points, labels, 2, rng);
}

export function makeSpirals({ n = 240, noise = 0.05, seed = 1, classes = 3 }: Dataset2DOptions = {}): Dataset2D {
  const rng = createRng(seed);
  const points: Vec[] = [];
  const labels: number[] = [];
  const perClass = Math.max(1, Math.floor(n / classes));
  for (let c = 0; c < classes; c += 1) {
    for (let i = 0; i < perClass; i += 1) {
      const r = (1.3 * (i + 1)) / perClass;
      const t = (4 * i) / perClass + (2 * Math.PI * c) / classes;
      points.push([r * Math.cos(t) + rng.gaussian(0, noise), r * Math.sin(t) + rng.gaussian(0, noise)]);
      labels.push(c);
    }
  }
  return finalize(points, labels, classes, rng);
}

/** Build any of the datasets by name. */
export function makeDataset2D(kind: Dataset2DKind, options: Dataset2DOptions = {}): Dataset2D {
  switch (kind) {
    case 'blobs':
      return makeBlobs(options);
    case 'moons':
      return makeMoons(options);
    case 'circles':
      return makeCircles(options);
    case 'xor':
      return makeXor(options);
    case 'spirals':
      return makeSpirals(options);
  }
}

/** Deterministic train/test split. */
export function trainTestSplit(data: Dataset2D, testFraction = 0.25, seed = 7): { train: Dataset2D; test: Dataset2D } {
  const rng = createRng(seed);
  const order = rng.shuffle(data.points.map((_, i) => i));
  const nTest = Math.round(order.length * Math.min(1, Math.max(0, testFraction)));
  const pick = (idx: number[]): Dataset2D => ({
    points: idx.map((i) => data.points[i]),
    labels: idx.map((i) => data.labels[i]),
    classes: data.classes,
  });
  return { test: pick(order.slice(0, nTest)), train: pick(order.slice(nTest)) };
}
