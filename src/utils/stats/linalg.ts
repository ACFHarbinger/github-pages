import { StatsError } from './errors';

/** Dense row-major matrix: `m[row][col]`. */
export type Matrix = number[][];
export type ReadonlyMatrix = ReadonlyArray<ReadonlyArray<number>>;

export function zeros(rows: number, cols: number): Matrix {
  return Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
}

export function identity(n: number): Matrix {
  const m = zeros(n, n);
  for (let i = 0; i < n; i += 1) m[i][i] = 1;
  return m;
}

/** Throws unless every row has the same length; returns [rows, cols]. */
export function shape(a: ReadonlyMatrix): [number, number] {
  const rows = a.length;
  const cols = rows ? a[0].length : 0;
  for (let i = 1; i < rows; i += 1) {
    if (a[i].length !== cols) throw new StatsError(`Row ${i} has ${a[i].length} values; expected ${cols}.`);
  }
  return [rows, cols];
}

export function transpose(a: ReadonlyMatrix): Matrix {
  const [rows, cols] = shape(a);
  const t = zeros(cols, rows);
  for (let i = 0; i < rows; i += 1) for (let j = 0; j < cols; j += 1) t[j][i] = a[i][j];
  return t;
}

export function matMul(a: ReadonlyMatrix, b: ReadonlyMatrix): Matrix {
  const [ar, ac] = shape(a);
  const [br, bc] = shape(b);
  if (ac !== br) throw new StatsError(`Cannot multiply ${ar}×${ac} by ${br}×${bc}.`);
  const out = zeros(ar, bc);
  for (let i = 0; i < ar; i += 1) {
    for (let k = 0; k < ac; k += 1) {
      const aik = a[i][k];
      if (aik === 0) continue;
      for (let j = 0; j < bc; j += 1) out[i][j] += aik * b[k][j];
    }
  }
  return out;
}

export function matVec(a: ReadonlyMatrix, v: ReadonlyArray<number>): number[] {
  return a.map((row) => dot(row, v));
}

export function dot(a: ReadonlyArray<number>, b: ReadonlyArray<number>): number {
  if (a.length !== b.length) throw new StatsError(`Vectors differ in length (${a.length} vs ${b.length}).`);
  let s = 0;
  for (let i = 0; i < a.length; i += 1) s += a[i] * b[i];
  return s;
}

export interface EigenDecomposition {
  /** Eigenvalues, sorted in descending order. */
  values: number[];
  /** `vectors[i]` is the unit eigenvector for `values[i]`. */
  vectors: number[][];
  /** Jacobi sweeps performed. */
  sweeps: number;
}

/**
 * Eigen-decomposition of a real symmetric matrix with the cyclic Jacobi
 * method. Robust and accurate for the small matrices (p ≲ 50) used in browser
 * demos. Sign convention: each eigenvector's largest-magnitude component is
 * positive, so results are deterministic.
 */
export function jacobiEigenSymmetric(
  input: ReadonlyMatrix,
  options: { maxSweeps?: number; tolerance?: number } = {},
): EigenDecomposition {
  const [n, cols] = shape(input);
  if (n !== cols) throw new StatsError(`Matrix must be square (got ${n}×${cols}).`);
  const maxSweeps = options.maxSweeps ?? 100;
  const tolerance = options.tolerance ?? 1e-14;
  const a = input.map((row) => row.slice());
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const scale = Math.max(1, Math.abs(a[i][j]), Math.abs(a[j][i]));
      if (Math.abs(a[i][j] - a[j][i]) > 1e-9 * scale) throw new StatsError('Matrix must be symmetric.');
    }
  }
  const v = identity(n);
  let sweeps = 0;
  const frob = Math.sqrt(a.reduce((s, row) => s + row.reduce((t, x) => t + x * x, 0), 0)) || 1;

  for (; sweeps < maxSweeps; sweeps += 1) {
    let off = 0;
    for (let p = 0; p < n; p += 1) for (let q = p + 1; q < n; q += 1) off += a[p][q] * a[p][q];
    if (Math.sqrt(off) <= tolerance * frob) break;

    for (let p = 0; p < n; p += 1) {
      for (let q = p + 1; q < n; q += 1) {
        const apq = a[p][q];
        if (Math.abs(apq) < 1e-300) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * apq);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k += 1) {
          const akp = a[k][p];
          const akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k += 1) {
          const apk = a[p][k];
          const aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k += 1) {
          const vkp = v[k][p];
          const vkq = v[k][q];
          v[k][p] = c * vkp - s * vkq;
          v[k][q] = s * vkp + c * vkq;
        }
      }
    }
  }

  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => a[j][j] - a[i][i]);
  const values = order.map((i) => a[i][i]);
  const vectors = order.map((col) => {
    const vec = v.map((row) => row[col]);
    let maxIdx = 0;
    for (let k = 1; k < n; k += 1) if (Math.abs(vec[k]) > Math.abs(vec[maxIdx]) + 1e-12) maxIdx = k;
    return vec[maxIdx] < 0 ? vec.map((x) => -x) : vec;
  });
  return { values, vectors, sweeps };
}

export interface QrLeastSquares {
  /** Solution of min ‖Xβ − y‖². */
  beta: number[];
  /** Upper-triangular R (p×p) from X = QR. */
  r: Matrix;
  /** Residual sum of squares. */
  rss: number;
}

/**
 * Least squares via Householder QR (numerically stabler than the normal
 * equations). Throws `StatsError` if X is rank deficient.
 */
export function qrLeastSquares(x: ReadonlyMatrix, y: ReadonlyArray<number>): QrLeastSquares {
  const [n, p] = shape(x);
  if (y.length !== n) throw new StatsError(`y has ${y.length} values; X has ${n} rows.`);
  if (n < p) throw new StatsError(`Need at least as many observations (${n}) as parameters (${p}).`);
  const a = x.map((row) => row.slice());
  const b = y.slice();
  const colNorms = new Array<number>(p).fill(0);
  for (let j = 0; j < p; j += 1) for (let i = 0; i < n; i += 1) colNorms[j] = Math.max(colNorms[j], Math.abs(a[i][j]));

  for (let k = 0; k < p; k += 1) {
    let norm = 0;
    for (let i = k; i < n; i += 1) norm += a[i][k] * a[i][k];
    norm = Math.sqrt(norm);
    if (norm <= 1e-12 * Math.max(1, colNorms[k]) * Math.sqrt(n)) {
      throw new StatsError('The predictors are collinear (the design matrix is rank deficient).');
    }
    const alpha = a[k][k] > 0 ? -norm : norm;
    const v = new Array<number>(n).fill(0);
    v[k] = a[k][k] - alpha;
    for (let i = k + 1; i < n; i += 1) v[i] = a[i][k];
    let vv = 0;
    for (let i = k; i < n; i += 1) vv += v[i] * v[i];
    if (vv === 0) continue;
    for (let j = k; j < p; j += 1) {
      let s = 0;
      for (let i = k; i < n; i += 1) s += v[i] * a[i][j];
      const f = (2 * s) / vv;
      for (let i = k; i < n; i += 1) a[i][j] -= f * v[i];
    }
    let s = 0;
    for (let i = k; i < n; i += 1) s += v[i] * b[i];
    const f = (2 * s) / vv;
    for (let i = k; i < n; i += 1) b[i] -= f * v[i];
  }

  const r = zeros(p, p);
  for (let i = 0; i < p; i += 1) for (let j = i; j < p; j += 1) r[i][j] = a[i][j];
  const maxDiag = Math.max(...r.map((row, i) => Math.abs(row[i])));
  for (let i = 0; i < p; i += 1) {
    if (Math.abs(r[i][i]) <= 1e-10 * maxDiag) {
      throw new StatsError('The predictors are collinear (the design matrix is rank deficient).');
    }
  }
  const beta = solveUpperTriangular(r, b.slice(0, p));
  let rss = 0;
  for (let i = p; i < n; i += 1) rss += b[i] * b[i];
  return { beta, r, rss };
}

/** Back-substitution for an upper-triangular system Rx = b. */
export function solveUpperTriangular(r: ReadonlyMatrix, b: ReadonlyArray<number>): number[] {
  const n = r.length;
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i -= 1) {
    let s = b[i];
    for (let j = i + 1; j < n; j += 1) s -= r[i][j] * x[j];
    x[i] = s / r[i][i];
  }
  return x;
}

/** Inverse of an upper-triangular matrix (also upper triangular). */
export function invertUpperTriangular(r: ReadonlyMatrix): Matrix {
  const n = r.length;
  const inv = zeros(n, n);
  for (let col = 0; col < n; col += 1) {
    const e = new Array<number>(n).fill(0);
    e[col] = 1;
    const x = solveUpperTriangular(r, e);
    for (let i = 0; i < n; i += 1) inv[i][col] = x[i];
  }
  return inv;
}
