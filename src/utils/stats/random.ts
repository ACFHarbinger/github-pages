/**
 * Seeded pseudo-random numbers for synthetic sample data and jitter. Never use
 * `Math.random` in algorithms or fixtures: the same seed must give the same
 * chart in tests, screenshots and every visitor's browser.
 */

/** A generator returning uniforms in [0, 1). */
export type Rng = () => number;

/** Mulberry32: tiny, fast, 32-bit state; good enough for visuals (not for cryptography). */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One N(mean, sd²) draw via Box–Muller (consumes two uniforms). */
export function normalSample(rng: Rng, mean = 0, sd = 1): number {
  let u = 0;
  while (u <= Number.EPSILON) u = rng();
  const v = rng();
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** `n` independent N(mean, sd²) draws. */
export function normalSamples(rng: Rng, n: number, mean = 0, sd = 1): number[] {
  return Array.from({ length: n }, () => normalSample(rng, mean, sd));
}

/** Uniform draw in [lo, hi). */
export function uniform(rng: Rng, lo = 0, hi = 1): number {
  return lo + (hi - lo) * rng();
}

/** Fisher–Yates shuffle of a copy. */
export function shuffled<T>(rng: Rng, items: ReadonlyArray<T>): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Deterministic subsample of up to `k` indices (sorted), e.g. to cap points drawn in a scatter matrix. */
export function sampleIndices(n: number, k: number, seed = 1): number[] {
  if (k >= n) return Array.from({ length: n }, (_, i) => i);
  const rng = mulberry32(seed);
  return shuffled(rng, Array.from({ length: n }, (_, i) => i))
    .slice(0, k)
    .sort((a, b) => a - b);
}
