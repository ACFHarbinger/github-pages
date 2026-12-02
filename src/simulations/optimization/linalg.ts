/** Tiny dense linear-algebra helpers (small problems only). */

export type Vector = readonly number[];
export type Matrix = readonly (readonly number[])[];

export function dot(a: Vector, b: Vector): number {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += a[i] * b[i];
  return sum;
}

export function transpose(matrix: Matrix): number[][] {
  if (matrix.length === 0) return [];
  return matrix[0].map((_, j) => matrix.map((row) => row[j]));
}

export function matVec(matrix: Matrix, vector: Vector): number[] {
  return matrix.map((row) => dot(row, vector));
}

/**
 * Solve the square system A x = b by Gaussian elimination with partial
 * pivoting. Returns null when A is (numerically) singular.
 */
export function solveLinearSystem(a: Matrix, b: Vector, tol = 1e-12): number[] | null {
  const n = a.length;
  if (n === 0) return [];
  if (b.length !== n || a.some((row) => row.length !== n)) {
    throw new Error('solveLinearSystem: A must be square and match b');
  }
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col += 1) {
    let pivotRow = col;
    for (let r = col + 1; r < n; r += 1) {
      if (Math.abs(m[r][col]) > Math.abs(m[pivotRow][col])) pivotRow = r;
    }
    if (Math.abs(m[pivotRow][col]) <= tol) return null;
    if (pivotRow !== col) [m[pivotRow], m[col]] = [m[col], m[pivotRow]];
    const pivot = m[col][col];
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const factor = m[r][col] / pivot;
      if (factor === 0) continue;
      for (let c = col; c <= n; c += 1) m[r][c] -= factor * m[col][c];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}
