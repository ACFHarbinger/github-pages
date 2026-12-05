/**
 * Seeded pseudo-random numbers for the optimization demos.
 *
 * Algorithms in `src/simulations/optimization/` must never call `Math.random`:
 * take an `Rng` (or a seed) as input so every instance, test and screenshot is
 * reproducible. The generator is mulberry32 (32-bit state, period 2^32), which
 * is plenty for generating small problem instances; it is not cryptographic.
 */

export interface Rng {
  /** The seed this generator was created with (after hashing strings). */
  readonly seed: number;
  /** Uniform float in [0, 1). */
  next(): number;
  /** Uniform float in [min, max). */
  float(min: number, max: number): number;
  /** Uniform integer in [min, max] (both inclusive). */
  int(min: number, max: number): number;
  /** `true` with probability `p` (default 0.5). */
  bool(p?: number): boolean;
  /** Uniformly chosen element; throws on an empty array. */
  pick<T>(items: readonly T[]): T;
  /** New array with the items in a uniformly random order (Fisher-Yates). */
  shuffle<T>(items: readonly T[]): T[];
  /** Normal sample (Box-Muller). */
  normal(mean?: number, sd?: number): number;
  /** Independent child generator, deterministic in (parent seed, label). */
  fork(label: string | number): Rng;
}

/** 32-bit FNV-1a hash, used to turn string seeds and labels into numbers. */
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Raw mulberry32 step function: returns a closure yielding floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalizeSeed(seed: number | string): number {
  if (typeof seed === 'string') return hashString(seed);
  if (!Number.isFinite(seed)) return 0;
  return Math.floor(seed) >>> 0;
}

/** Create a seeded generator. Equal seeds give equal sequences. */
export function createRng(seed: number | string = 1): Rng {
  const normalized = normalizeSeed(seed);
  const next = mulberry32(normalized);
  let spareNormal: number | null = null;

  const rng: Rng = {
    seed: normalized,
    next,
    float(min, max) {
      return min + (max - min) * next();
    },
    int(min, max) {
      const lo = Math.ceil(Math.min(min, max));
      const hi = Math.floor(Math.max(min, max));
      return lo + Math.floor(next() * (hi - lo + 1));
    },
    bool(p = 0.5) {
      return next() < p;
    },
    pick(items) {
      if (items.length === 0) throw new Error('Rng.pick: empty array');
      return items[Math.floor(next() * items.length)];
    },
    shuffle(items) {
      const out = items.slice();
      for (let i = out.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
    normal(mean = 0, sd = 1) {
      if (spareNormal !== null) {
        const value = spareNormal;
        spareNormal = null;
        return mean + sd * value;
      }
      let u = 0;
      while (u <= Number.EPSILON) u = next();
      const v = next();
      const radius = Math.sqrt(-2 * Math.log(u));
      spareNormal = radius * Math.sin(2 * Math.PI * v);
      return mean + sd * radius * Math.cos(2 * Math.PI * v);
    },
    fork(label) {
      return createRng(hashString(`${normalized}:${label}`));
    },
  };
  return rng;
}
