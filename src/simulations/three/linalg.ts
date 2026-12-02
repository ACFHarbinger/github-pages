/**
 * Small dense linear algebra for lane-3 simulations (pure, no three.js).
 *
 * `symmetricEigen` is the cyclic Jacobi eigenvalue method (Golub and Van Loan,
 * Matrix Computations, section 8.5). It is exact enough and fast enough for
 * the matrices used here: 3x3 covariance matrices (normal estimation) and a
 * ~100x100 PPMI matrix (the embedding demo). Deterministic: no randomness.
 */

export interface EigenResult {
  /** Eigenvalues, sorted by `order` (default: descending). */
  values: number[];
  /** `vectors[i]` is the unit eigenvector for `values[i]`. */
  vectors: number[][];
}

export interface SymmetricEigenOptions {
  /** Maximum number of full sweeps (default 64). */
  maxSweeps?: number;
  /** Stop when the off-diagonal Frobenius norm falls below this (relative). */
  tolerance?: number;
  /** `desc` (default), `asc`, or `abs-desc` (by magnitude, largest first). */
  order?: 'desc' | 'asc' | 'abs-desc';
}

/** Returns a copy of `matrix` symmetrised as (A + Aᵀ) / 2, validating that it is square. */
function symmetricCopy(matrix: readonly (readonly number[])[]): number[][] {
  const n = matrix.length;
  return matrix.map((row, i) => {
    if (row.length !== n) throw new Error('symmetricEigen(): matrix must be square');
    return row.map((value, j) => (value + matrix[j][i]) / 2);
  });
}

/**
 * Eigen-decomposition of a real symmetric matrix by cyclic Jacobi rotations.
 * Eigenvector signs are fixed so the component with the largest magnitude is
 * positive, which keeps results stable across runs and platforms.
 */
export function symmetricEigen(matrix: readonly (readonly number[])[], options: SymmetricEigenOptions = {}): EigenResult {
  const n = matrix.length;
  if (n === 0) return { values: [], vectors: [] };
  const maxSweeps = options.maxSweeps ?? 64;
  const tolerance = options.tolerance ?? 1e-12;
  const a = symmetricCopy(matrix);
  const v: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));

  let scaleSq = 0;
  for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) scaleSq += a[i][j] * a[i][j];
  const threshold = tolerance * tolerance * Math.max(scaleSq, Number.MIN_VALUE);

  for (let sweep = 0; sweep < maxSweeps; sweep += 1) {
    let off = 0;
    for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) off += 2 * a[i][j] * a[i][j];
    if (off <= threshold) break;

    for (let p = 0; p < n - 1; p += 1) {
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

  const order = options.order ?? 'desc';
  const indices = Array.from({ length: n }, (_, i) => i);
  const key = (i: number) => (order === 'abs-desc' ? -Math.abs(a[i][i]) : order === 'asc' ? a[i][i] : -a[i][i]);
  indices.sort((i, j) => key(i) - key(j) || i - j);

  const values = indices.map((i) => a[i][i]);
  const vectors = indices.map((col) => {
    const vector = v.map((row) => row[col]);
    let largest = 0;
    for (let k = 1; k < n; k += 1) if (Math.abs(vector[k]) > Math.abs(vector[largest]) + 1e-12) largest = k;
    return vector[largest] < 0 ? vector.map((x) => -x) : vector;
  });
  return { values, vectors };
}

/** Cosine similarity of two equal-length vectors (0 when either is the zero vector). */
export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  let dotAB = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dotAB += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotAB / Math.sqrt(normA * normB);
}
