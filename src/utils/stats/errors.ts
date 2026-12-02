/**
 * Thrown by stats routines when the input cannot produce a meaningful result
 * (too few observations, a rank-deficient design matrix, ragged rows, ...).
 * UI code should catch it and show `error.message` as a visitor-readable state.
 */
export class StatsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StatsError';
  }
}

/** Values accepted by the tolerant helpers: missing cells arrive as `null`/`undefined`/`NaN`. */
export type MaybeNumber = number | null | undefined;
