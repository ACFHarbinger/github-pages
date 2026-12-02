/**
 * Seeded, deterministic pseudo-random numbers for lane-3 (3D) simulations.
 *
 * Algorithms in `src/simulations/three/**` must never call `Math.random`: the
 * same seed must always reproduce the same scene, layout or point cloud, in
 * tests and in every browser.
 */

/** Rounds any finite number to an unsigned 32-bit seed. */
export function toSeed(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.trunc(value) >>> 0;
}

/**
 * Mulberry32: a tiny 32-bit generator with good statistical quality for
 * visualization work (not for cryptography). Returns floats in [0, 1).
 */
export function mulberry32(seed: number): () => number {
  let state = toSeed(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a 32-bit hash of a string; handy for deriving per-item seeds from ids. */
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export interface Rng {
  /** The seed this generator started from. */
  readonly seed: number;
  /** Uniform float in [0, 1). */
  next(): number;
  /** Uniform float in [min, max). */
  range(min: number, max: number): number;
  /** Uniform integer in [0, maxExclusive). */
  int(maxExclusive: number): number;
  /** Standard normal sample (Box-Muller). */
  normal(mean?: number, stdDev?: number): number;
  /** Uniform point on the unit sphere surface. */
  onSphere(): [number, number, number];
  /** Uniform point inside the unit ball. */
  inBall(): [number, number, number];
  /** One element of a non-empty array. */
  pick<T>(items: readonly T[]): T;
  /** A shuffled copy (Fisher-Yates); the input is not mutated. */
  shuffle<T>(items: readonly T[]): T[];
}

/** Creates a seeded generator. Accepts a number or a string (hashed with FNV-1a). */
export function createRng(seed: number | string): Rng {
  const numericSeed = typeof seed === 'string' ? hashString(seed) : toSeed(seed);
  const next = mulberry32(numericSeed);
  let spareNormal: number | null = null;

  const rng: Rng = {
    seed: numericSeed,
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (maxExclusive) => Math.floor(next() * Math.max(0, Math.floor(maxExclusive))),
    normal: (mean = 0, stdDev = 1) => {
      if (spareNormal !== null) {
        const value = spareNormal;
        spareNormal = null;
        return mean + stdDev * value;
      }
      let u = 0;
      while (u <= Number.EPSILON) u = next();
      const v = next();
      const radius = Math.sqrt(-2 * Math.log(u));
      spareNormal = radius * Math.sin(2 * Math.PI * v);
      return mean + stdDev * radius * Math.cos(2 * Math.PI * v);
    },
    onSphere: () => {
      const z = 2 * next() - 1;
      const theta = 2 * Math.PI * next();
      const r = Math.sqrt(Math.max(0, 1 - z * z));
      return [r * Math.cos(theta), r * Math.sin(theta), z];
    },
    inBall: () => {
      const [x, y, z] = rng.onSphere();
      const r = Math.cbrt(next());
      return [x * r, y * r, z * r];
    },
    pick: (items) => {
      if (items.length === 0) throw new Error('createRng().pick: cannot pick from an empty array');
      return items[rng.int(items.length)];
    },
    shuffle: (items) => {
      const copy = items.slice();
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = rng.int(i + 1);
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    },
  };
  return rng;
}
