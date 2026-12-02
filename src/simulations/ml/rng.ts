/**
 * Seeded pseudo-random numbers for the ML demos.
 *
 * Every algorithm in `src/simulations/ml` takes randomness from here, never
 * from `Math.random`, so a demo replays identically for the same seed. The
 * generator is mulberry32: a 32-bit state, fast, and good enough for
 * teaching-sized simulations (not for cryptography).
 *
 * The whole generator state is one uint32 (`getState()`), so a React reducer
 * or a worker message can carry it as a plain number and resume exactly with
 * `createRng(seed, state)`.
 */

/** A function returning uniform floats in [0, 1). */
export type RandomSource = () => number;

/** Normalise any number to a uint32 seed (NaN and Infinity map to 0). */
export function toSeed(seed: number): number {
  if (!Number.isFinite(seed)) return 0;
  return Math.trunc(seed) >>> 0;
}

/** One mulberry32 step: returns the next state and a float in [0, 1). */
export function mulberry32Step(state: number): { state: number; value: number } {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { state: next, value };
}

/** Stateful mulberry32 source seeded with `seed`. */
export function mulberry32(seed: number): RandomSource {
  let state = toSeed(seed);
  return () => {
    const step = mulberry32Step(state);
    state = step.state;
    return step.value;
  };
}

/** FNV-1a hash of a string to a uint32, for seeds derived from names (`hashString('moons')`). */
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export interface Rng {
  /** The seed this generator (or its root) was created with. */
  readonly seed: number;
  /** Current internal state; pass to `createRng(seed, state)` to resume. */
  getState(): number;
  /** Uniform float in [0, 1). */
  next(): number;
  /** Uniform float in [min, max). */
  uniform(min?: number, max?: number): number;
  /** Uniform integer in [0, maxExclusive). Throws for maxExclusive < 1. */
  int(maxExclusive: number): number;
  /** Uniform integer in [min, max] (inclusive). */
  intBetween(min: number, max: number): number;
  /** Normal sample (Box-Muller). Uses two uniforms per call and caches nothing, so state stays one number. */
  gaussian(mean?: number, std?: number): number;
  /** True with probability p. */
  bernoulli(p: number): boolean;
  /** Uniformly chosen element. Throws on an empty array. */
  choice<T>(items: readonly T[]): T;
  /** Index sampled proportionally to non-negative weights. Throws if all weights are 0. */
  categorical(weights: readonly number[]): number;
  /** New shuffled copy (Fisher-Yates); the input is not modified. */
  shuffle<T>(items: readonly T[]): T[];
  /** Independent child generator, deterministic given this generator's state and `label`. */
  fork(label?: string): Rng;
}

/**
 * Create a seeded generator. `state` resumes from a previous `getState()`;
 * when omitted the generator starts fresh from `seed`.
 */
export function createRng(seed: number, state?: number): Rng {
  const rootSeed = toSeed(seed);
  let current = state === undefined ? rootSeed : toSeed(state);

  const next = (): number => {
    const step = mulberry32Step(current);
    current = step.state;
    return step.value;
  };

  const rng: Rng = {
    seed: rootSeed,
    getState: () => current,
    next,
    uniform(min = 0, max = 1) {
      return min + (max - min) * next();
    },
    int(maxExclusive) {
      if (!(maxExclusive >= 1)) throw new RangeError(`int(maxExclusive) needs maxExclusive >= 1, got ${maxExclusive}`);
      return Math.floor(next() * Math.floor(maxExclusive));
    },
    intBetween(min, max) {
      const lo = Math.ceil(Math.min(min, max));
      const hi = Math.floor(Math.max(min, max));
      return lo + rng.int(hi - lo + 1);
    },
    gaussian(mean = 0, std = 1) {
      // 1 - u keeps the log argument in (0, 1].
      const u1 = 1 - next();
      const u2 = next();
      const radius = Math.sqrt(-2 * Math.log(u1));
      return mean + std * radius * Math.cos(2 * Math.PI * u2);
    },
    bernoulli(p) {
      return next() < p;
    },
    choice(items) {
      if (items.length === 0) throw new RangeError('choice() needs a non-empty array');
      return items[rng.int(items.length)];
    },
    categorical(weights) {
      let total = 0;
      for (const w of weights) {
        if (!(w >= 0)) throw new RangeError(`categorical() weights must be >= 0, got ${w}`);
        total += w;
      }
      if (total <= 0) throw new RangeError('categorical() needs at least one positive weight');
      let target = next() * total;
      for (let i = 0; i < weights.length; i += 1) {
        target -= weights[i];
        if (target < 0) return i;
      }
      // Floating-point slack: return the last positive weight.
      for (let i = weights.length - 1; i >= 0; i -= 1) if (weights[i] > 0) return i;
      return weights.length - 1;
    },
    shuffle(items) {
      const out = items.slice();
      for (let i = out.length - 1; i > 0; i -= 1) {
        const j = rng.int(i + 1);
        const tmp = out[i];
        out[i] = out[j];
        out[j] = tmp;
      }
      return out;
    },
    fork(label = '') {
      const childSeed = (Math.imul(next() * 4294967296, 0x9e3779b1) ^ hashString(label)) >>> 0;
      return createRng(childSeed);
    },
  };
  return rng;
}
