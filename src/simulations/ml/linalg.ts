/**
 * Small dense vector and matrix helpers for teaching-sized models.
 *
 * Plain `number[]` and `number[][]` (row-major, `m[row][col]`) keep values
 * serializable across React state, tests and worker messages. Functions are
 * pure and return new arrays unless the name ends in `InPlace`. Shapes are
 * checked and mismatches throw a `RangeError` with both shapes in the message.
 */
import type { Rng } from './rng';

export type Vec = number[];
export type Mat = number[][];
export type ReadonlyVec = readonly number[];
export type ReadonlyMat = readonly (readonly number[])[];

function assertSameLength(a: ReadonlyVec, b: ReadonlyVec, op: string): void {
  if (a.length !== b.length) throw new RangeError(`${op}: length ${a.length} vs ${b.length}`);
}

// ---------------------------------------------------------------- construction

export function zeros(n: number): Vec {
  return new Array<number>(n).fill(0);
}

export function filled(n: number, value: number): Vec {
  return new Array<number>(n).fill(value);
}

export function zerosMatrix(rows: number, cols: number): Mat {
  return Array.from({ length: rows }, () => zeros(cols));
}

/** Matrix whose entry (r, c) is `fn(r, c)`. */
export function matrixFrom(rows: number, cols: number, fn: (row: number, col: number) => number): Mat {
  return Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (__, c) => fn(r, c)));
}

export function identity(n: number): Mat {
  return matrixFrom(n, n, (r, c) => (r === c ? 1 : 0));
}

/** `n` evenly spaced values from `start` to `stop` inclusive. */
export function linspace(start: number, stop: number, n: number): Vec {
  if (n <= 0) return [];
  if (n === 1) return [start];
  const step = (stop - start) / (n - 1);
  return Array.from({ length: n }, (_, i) => start + i * step);
}

/** Gaussian random matrix with entries N(0, std^2). */
export function randomMatrix(rows: number, cols: number, rng: Rng, std = 1): Mat {
  return matrixFrom(rows, cols, () => rng.gaussian(0, std));
}

export function randomVector(n: number, rng: Rng, std = 1): Vec {
  return Array.from({ length: n }, () => rng.gaussian(0, std));
}

export function cloneVec(v: ReadonlyVec): Vec {
  return v.slice();
}

export function cloneMat(m: ReadonlyMat): Mat {
  return m.map((row) => row.slice());
}

export function shape(m: ReadonlyMat): [rows: number, cols: number] {
  return [m.length, m.length === 0 ? 0 : m[0].length];
}

// ---------------------------------------------------------------- vectors

export function add(a: ReadonlyVec, b: ReadonlyVec): Vec {
  assertSameLength(a, b, 'add');
  return a.map((x, i) => x + b[i]);
}

export function sub(a: ReadonlyVec, b: ReadonlyVec): Vec {
  assertSameLength(a, b, 'sub');
  return a.map((x, i) => x - b[i]);
}

export function scale(a: ReadonlyVec, k: number): Vec {
  return a.map((x) => x * k);
}

/** Element-wise product. */
export function hadamard(a: ReadonlyVec, b: ReadonlyVec): Vec {
  assertSameLength(a, b, 'hadamard');
  return a.map((x, i) => x * b[i]);
}

/** `a + k * b`. */
export function axpy(a: ReadonlyVec, k: number, b: ReadonlyVec): Vec {
  assertSameLength(a, b, 'axpy');
  return a.map((x, i) => x + k * b[i]);
}

/** `target += k * b`, mutating `target`. Returns `target`. */
export function axpyInPlace(target: Vec, k: number, b: ReadonlyVec): Vec {
  assertSameLength(target, b, 'axpyInPlace');
  for (let i = 0; i < target.length; i += 1) target[i] += k * b[i];
  return target;
}

export function dot(a: ReadonlyVec, b: ReadonlyVec): number {
  assertSameLength(a, b, 'dot');
  let s = 0;
  for (let i = 0; i < a.length; i += 1) s += a[i] * b[i];
  return s;
}

export function sum(a: ReadonlyVec): number {
  let s = 0;
  for (const x of a) s += x;
  return s;
}

export function mean(a: ReadonlyVec): number {
  return a.length === 0 ? NaN : sum(a) / a.length;
}

/** Population variance. */
export function variance(a: ReadonlyVec): number {
  if (a.length === 0) return NaN;
  const m = mean(a);
  let s = 0;
  for (const x of a) s += (x - m) * (x - m);
  return s / a.length;
}

export function norm2(a: ReadonlyVec): number {
  return Math.sqrt(dot(a, a));
}

export function normInf(a: ReadonlyVec): number {
  let m = 0;
  for (const x of a) m = Math.max(m, Math.abs(x));
  return m;
}

/** Unit vector in the direction of `a`; the zero vector stays zero. */
export function normalize(a: ReadonlyVec): Vec {
  const n = norm2(a);
  return n === 0 ? a.slice() : scale(a, 1 / n);
}

/** Cosine similarity in [-1, 1]; 0 if either vector is zero. */
export function cosineSimilarity(a: ReadonlyVec, b: ReadonlyVec): number {
  const na = norm2(a);
  const nb = norm2(b);
  return na === 0 || nb === 0 ? 0 : dot(a, b) / (na * nb);
}

/** Element-wise sign (-1, 0 or 1). */
export function sign(a: ReadonlyVec): Vec {
  return a.map((x) => (x > 0 ? 1 : x < 0 ? -1 : 0));
}

/** Clamp every entry to [lo, hi]. `lo` and `hi` may be per-entry vectors. */
export function clampVec(a: ReadonlyVec, lo: number | ReadonlyVec, hi: number | ReadonlyVec): Vec {
  return a.map((x, i) => {
    const l = typeof lo === 'number' ? lo : lo[i];
    const h = typeof hi === 'number' ? hi : hi[i];
    return Math.min(h, Math.max(l, x));
  });
}

/** Index of the largest entry (first on ties); -1 for an empty vector. */
export function argmax(a: ReadonlyVec): number {
  let best = -1;
  let bestValue = -Infinity;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] > bestValue) {
      bestValue = a[i];
      best = i;
    }
  }
  return best;
}

export function argmin(a: ReadonlyVec): number {
  let best = -1;
  let bestValue = Infinity;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] < bestValue) {
      bestValue = a[i];
      best = i;
    }
  }
  return best;
}

/** Element-wise map of two vectors. */
export function zipWith(a: ReadonlyVec, b: ReadonlyVec, fn: (x: number, y: number) => number): Vec {
  assertSameLength(a, b, 'zipWith');
  return a.map((x, i) => fn(x, b[i]));
}

// ---------------------------------------------------------------- matrices

/** `M v` for an (rows x cols) matrix and a length-cols vector. */
export function matVec(m: ReadonlyMat, v: ReadonlyVec): Vec {
  const [, cols] = shape(m);
  if (m.length > 0 && cols !== v.length) throw new RangeError(`matVec: matrix ${m.length}x${cols} vs vector ${v.length}`);
  return m.map((row) => dot(row, v));
}

/** `M^T v` without materialising the transpose. */
export function matTVec(m: ReadonlyMat, v: ReadonlyVec): Vec {
  const [rows, cols] = shape(m);
  if (rows !== v.length) throw new RangeError(`matTVec: matrix ${rows}x${cols} vs vector ${v.length}`);
  const out = zeros(cols);
  for (let r = 0; r < rows; r += 1) {
    const vr = v[r];
    if (vr === 0) continue;
    const row = m[r];
    for (let c = 0; c < cols; c += 1) out[c] += row[c] * vr;
  }
  return out;
}

export function matMul(a: ReadonlyMat, b: ReadonlyMat): Mat {
  const [ar, ac] = shape(a);
  const [br, bc] = shape(b);
  if (ac !== br) throw new RangeError(`matMul: ${ar}x${ac} vs ${br}x${bc}`);
  const out = zerosMatrix(ar, bc);
  for (let i = 0; i < ar; i += 1) {
    const rowA = a[i];
    const rowOut = out[i];
    for (let k = 0; k < ac; k += 1) {
      const aik = rowA[k];
      if (aik === 0) continue;
      const rowB = b[k];
      for (let j = 0; j < bc; j += 1) rowOut[j] += aik * rowB[j];
    }
  }
  return out;
}

export function transpose(m: ReadonlyMat): Mat {
  const [rows, cols] = shape(m);
  return matrixFrom(cols, rows, (r, c) => m[c][r]);
}

/** Outer product `a b^T`. */
export function outer(a: ReadonlyVec, b: ReadonlyVec): Mat {
  return a.map((x) => b.map((y) => x * y));
}

export function addMat(a: ReadonlyMat, b: ReadonlyMat): Mat {
  if (a.length !== b.length) throw new RangeError(`addMat: ${a.length} vs ${b.length} rows`);
  return a.map((row, r) => add(row, b[r]));
}

export function scaleMat(m: ReadonlyMat, k: number): Mat {
  return m.map((row) => scale(row, k));
}

/** `a + k * b` for matrices. */
export function axpyMat(a: ReadonlyMat, k: number, b: ReadonlyMat): Mat {
  if (a.length !== b.length) throw new RangeError(`axpyMat: ${a.length} vs ${b.length} rows`);
  return a.map((row, r) => axpy(row, k, b[r]));
}

/** Element-wise map over a matrix. */
export function mapMat(m: ReadonlyMat, fn: (value: number, row: number, col: number) => number): Mat {
  return m.map((row, r) => row.map((value, c) => fn(value, r, c)));
}

/** Smallest and largest entries; `[NaN, NaN]` for an empty matrix. */
export function matExtent(m: ReadonlyMat): [min: number, max: number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const row of m) {
    for (const x of row) {
      if (x < lo) lo = x;
      if (x > hi) hi = x;
    }
  }
  return lo === Infinity ? [NaN, NaN] : [lo, hi];
}

/** Row-major flatten. */
export function flatten(m: ReadonlyMat): Vec {
  const out: Vec = [];
  for (const row of m) for (const x of row) out.push(x);
  return out;
}

/** Inverse of `flatten`. */
export function reshape(v: ReadonlyVec, rows: number, cols: number): Mat {
  if (v.length !== rows * cols) throw new RangeError(`reshape: ${v.length} values into ${rows}x${cols}`);
  return matrixFrom(rows, cols, (r, c) => v[r * cols + c]);
}

/** True when every pair of entries differs by at most `tol`. */
export function allClose(a: ReadonlyVec, b: ReadonlyVec, tol = 1e-9): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (!(Math.abs(a[i] - b[i]) <= tol)) return false;
  return true;
}
