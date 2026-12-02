/**
 * Dense tableau simplex with a step recorder, for teaching-sized LPs.
 *
 * - Two-phase method: rows are normalized to b >= 0, `<=` rows get a slack,
 *   `>=` rows a surplus and an artificial, `=` rows an artificial. Phase 1
 *   minimizes the sum of artificials; phase 2 optimizes the real objective.
 * - Pivot rules: Bland (default; lowest-index entering column with negative
 *   reduced cost, ratio ties broken by lowest basic-variable index, which
 *   provably never cycles) or Dantzig (most negative reduced cost, ties by
 *   lowest row, which can cycle on degenerate LPs; cycling is detected).
 * - Free variables are split as x = x+ - x-.
 *
 * Tableau convention (internal objective is always maximized, so a `min`
 * model is solved as max -c·x):
 *   rows 0..m-1  [ B^-1 A | B^-1 b ]
 *   row m        [ z_j - c_j ... | z ]   (z = current internal objective)
 * A column may enter when its objective-row entry is negative.
 *
 * Every number reported in `SimplexResult` / `SimplexStep.point` /
 * `objective` is in the ORIGINAL model's variables and sense.
 */

import { formatNumber } from '../format';
import { solveLinearSystem, transpose } from '../linalg';
import type { ConstraintOp, LpModel } from './model';
import { constraintSlack, evaluateObjective } from './model';

export type PivotRule = 'bland' | 'dantzig';
export type ColumnKind = 'decision' | 'slack' | 'surplus' | 'artificial';

export interface TableauColumn {
  /** Display name: the variable name (`x`, or `x+`/`x-` for a split free variable), `s1`, `e2`, `a3`. */
  name: string;
  kind: ColumnKind;
  /** Variable index for decision columns, constraint index otherwise. */
  source: number;
  /** Which half of a split free variable this column is. */
  part?: 'pos' | 'neg';
}

/**
 * What happens next from the recorded state. Non-terminal: `pivot`,
 * `drive-out` (pivot a zero-level artificial out after phase 1), `drop-row`
 * (remove a redundant row), `phase1-complete`. Terminal: the rest.
 */
export type SimplexEvent =
  | 'pivot'
  | 'drive-out'
  | 'drop-row'
  | 'phase1-complete'
  | 'optimal'
  | 'unbounded'
  | 'infeasible'
  | 'cycle'
  | 'iteration-limit';

export type SimplexStatus = 'optimal' | 'infeasible' | 'unbounded' | 'cycle' | 'iteration-limit';

export interface SimplexStep {
  index: number;
  phase: 1 | 2;
  event: SimplexEvent;
  /** Columns of `tableau` (artificials exist only in phase 1). */
  columns: readonly TableauColumn[];
  /** (m+1) x (columns+1) snapshot; the last row is the objective row, the last column the RHS. */
  tableau: number[][];
  /** Basic column index per constraint row. */
  basis: number[];
  /** Original constraint index of each tableau row. */
  rowConstraints: number[];
  /** Entering column (pivot / drive-out / unbounded). */
  entering?: number;
  /** Leaving row (pivot / drive-out / drop-row). */
  leavingRow?: number;
  /** Ratio-test value per row; null where the entering column entry is <= 0. */
  ratios?: Array<number | null>;
  /** Pivot element T[leavingRow][entering]. */
  pivotValue?: number;
  /** True when the chosen pivot has a zero ratio (objective does not move). */
  degeneratePivot?: boolean;
  /** Current values of the model's decision variables. */
  point: number[];
  /** Model objective at `point` (model sense, constant included). */
  objective: number;
  /** Phase 1 only: sum of artificial variables (0 means feasible). */
  infeasibility?: number;
  /** Whether `point` satisfies the original constraints (no positive artificial). */
  feasible: boolean;
  /** Some basic variable is at zero in this basic solution. */
  degenerate: boolean;
  /** Direction of unboundedness in decision space (event `unbounded`). */
  ray?: number[];
  /** Plain-language description of this step. */
  message: string;
}

export interface SimplexResult {
  status: SimplexStatus;
  /** Recorded steps; with `recordSteps: false`, only the terminal step. */
  steps: SimplexStep[];
  /** Columns of the final tableau. */
  columns: readonly TableauColumn[];
  /** Optimal decision values (status `optimal` only). */
  x: number[] | null;
  /** Optimal objective value incl. constant (status `optimal` only). */
  objective: number | null;
  /**
   * Shadow price per constraint (status `optimal` only): d(optimal objective)/d(rhs_i)
   * in the model's sense. >= 0 for binding `<=` rows of a max problem and for
   * binding `>=` rows of a min problem; 0 for slack rows and dropped redundant rows.
   */
  shadowPrices: number[] | null;
  /**
   * Reduced cost per variable (status `optimal` only): change in the model's
   * objective per unit increase of the variable from the optimal basis; 0 for
   * basic variables, <= 0 at a max optimum, >= 0 at a min optimum.
   */
  reducedCosts: number[] | null;
  /** Signed slack per constraint at `x` (see `constraintSlack`). */
  slacks: number[] | null;
  /** Number of pivots performed (both phases, drive-outs included). */
  iterations: number;
  /** Pivots with a zero ratio. */
  degeneratePivots: number;
  /** A nonbasic variable has zero reduced cost and can move: the optimum is not unique. */
  alternativeOptima: boolean;
  /** Direction of unboundedness in decision space (status `unbounded`). */
  ray: number[] | null;
  message: string;
}

export interface SimplexOptions {
  /** Default `bland`. */
  rule?: PivotRule;
  /** Default 500 pivots. */
  maxIterations?: number;
  /** Record every intermediate step (default true). Use false inside branch and bound. */
  recordSteps?: boolean;
  /** Pivot tolerance (default 1e-9). */
  tolerance?: number;
}

const TERMINAL: ReadonlySet<SimplexEvent> = new Set(['optimal', 'unbounded', 'infeasible', 'cycle', 'iteration-limit']);

function clean(value: number): number {
  return Math.abs(value) < 1e-11 ? 0 : value;
}

/** Solve an LP with the two-phase tableau simplex and record each step. */
export function solveSimplex(model: LpModel, options: SimplexOptions = {}): SimplexResult {
  const rule: PivotRule = options.rule ?? 'bland';
  const maxIterations = options.maxIterations ?? 500;
  const record = options.recordSteps ?? true;
  const tol = options.tolerance ?? 1e-9;
  const m0 = model.constraints.length;
  const senseSign = model.sense === 'max' ? 1 : -1;

  // ---- Columns: decision (split free vars), then slack/surplus, then artificial.
  const structural: TableauColumn[] = [];
  const posCol: number[] = [];
  const negCol: number[] = [];
  model.variables.forEach((name, j) => {
    const free = model.signs[j] === 'free';
    posCol[j] = structural.length;
    structural.push({ name: free ? `${name}+` : name, kind: 'decision', source: j, part: free ? 'pos' : undefined });
    negCol[j] = -1;
    if (free) {
      negCol[j] = structural.length;
      structural.push({ name: `${name}-`, kind: 'decision', source: j, part: 'neg' });
    }
  });
  const nDecision = structural.length;

  // ---- Normalize rows to rhs >= 0 (and 0-rhs `>=` rows to `<=`, which needs no artificial).
  const flips: number[] = [];
  const ops: ConstraintOp[] = [];
  const rowCoefficients: number[][] = [];
  const rhs: number[] = [];
  model.constraints.forEach((c, i) => {
    const coeffs = new Array<number>(nDecision).fill(0);
    c.coefficients.forEach((a, j) => {
      coeffs[posCol[j]] += a;
      if (negCol[j] >= 0) coeffs[negCol[j]] -= a;
    });
    let op = c.op;
    let b = c.rhs;
    let flip = 1;
    if (b < 0 || (b === 0 && op === '>=')) {
      flip = -1;
      b = -b;
      for (let k = 0; k < nDecision; k += 1) coeffs[k] = -coeffs[k];
      op = op === '<=' ? '>=' : op === '>=' ? '<=' : '=';
    }
    flips[i] = flip;
    ops[i] = op;
    rowCoefficients[i] = coeffs;
    rhs[i] = b === 0 ? 0 : b;
  });
  const logicalCol: number[] = [];
  model.constraints.forEach((_, i) => {
    logicalCol[i] = -1;
    if (ops[i] === '<=') {
      logicalCol[i] = structural.length;
      structural.push({ name: `s${i + 1}`, kind: 'slack', source: i });
    } else if (ops[i] === '>=') {
      logicalCol[i] = structural.length;
      structural.push({ name: `e${i + 1}`, kind: 'surplus', source: i });
    }
  });
  const nStructural = structural.length;
  const artificialCol: number[] = [];
  const allColumns: TableauColumn[] = [...structural];
  model.constraints.forEach((_, i) => {
    artificialCol[i] = -1;
    if (ops[i] !== '<=') {
      artificialCol[i] = allColumns.length;
      allColumns.push({ name: `a${i + 1}`, kind: 'artificial', source: i });
    }
  });

  // Original standard-form matrix over structural columns (for duals).
  const a0: number[][] = model.constraints.map((_, i) => {
    const row = new Array<number>(nStructural).fill(0);
    for (let k = 0; k < nDecision; k += 1) row[k] = rowCoefficients[i][k];
    if (logicalCol[i] >= 0) row[logicalCol[i]] = ops[i] === '<=' ? 1 : -1;
    return row;
  });

  // ---- Working state.
  let cols: TableauColumn[] = allColumns;
  let n = cols.length;
  let tableau: number[][] = model.constraints.map((_, i) => {
    const row = new Array<number>(n + 1).fill(0);
    for (let k = 0; k < nStructural; k += 1) row[k] = a0[i][k];
    if (artificialCol[i] >= 0) row[artificialCol[i]] = 1;
    row[n] = rhs[i];
    return row;
  });
  let basis: number[] = model.constraints.map((_, i) => (ops[i] === '<=' ? logicalCol[i] : artificialCol[i]));
  let rowConstraints: number[] = model.constraints.map((_, i) => i);
  const hasArtificial = artificialCol.some((k) => k >= 0);
  let phase: 1 | 2 = hasArtificial ? 1 : 2;
  const steps: SimplexStep[] = [];
  let iterations = 0;
  let degeneratePivots = 0;

  const internalCosts = (): number[] =>
    cols.map((col) => {
      if (phase === 1) return col.kind === 'artificial' ? -1 : 0;
      if (col.kind !== 'decision') return 0;
      const c = senseSign * model.objective[col.source];
      return col.part === 'neg' ? -c : c;
    });

  const setObjectiveRow = () => {
    const costs = internalCosts();
    const m = tableau.length;
    const row = new Array<number>(n + 1).fill(0);
    for (let k = 0; k <= n; k += 1) {
      let z = 0;
      for (let i = 0; i < m; i += 1) z += costs[basis[i]] * tableau[i][k];
      row[k] = clean(k < n ? z - costs[k] : z);
    }
    tableau.push(row);
  };
  setObjectiveRow();

  const objectiveRow = () => tableau[tableau.length - 1];
  const rowCount = () => tableau.length - 1;

  const columnValues = (): number[] => {
    const values = new Array<number>(n).fill(0);
    basis.forEach((col, i) => {
      values[col] = tableau[i][n];
    });
    return values;
  };
  const decisionPoint = (values: number[]): number[] =>
    model.variables.map((_, j) => clean(values[posCol[j]] - (negCol[j] >= 0 ? values[negCol[j]] : 0)));

  const columnName = (k: number) => cols[k]?.name ?? `col${k}`;

  const snapshot = (event: SimplexEvent, extra: Partial<SimplexStep>, message: string) => {
    if (!record && !TERMINAL.has(event)) return;
    const values = columnValues();
    const point = decisionPoint(values);
    const artificialSum = cols.reduce((sum, col, k) => (col.kind === 'artificial' ? sum + values[k] : sum), 0);
    steps.push({
      index: steps.length,
      phase,
      event,
      columns: cols,
      tableau: tableau.map((row) => row.slice()),
      basis: basis.slice(),
      rowConstraints: rowConstraints.slice(),
      point,
      objective: clean(evaluateObjective(model, point)),
      infeasibility: phase === 1 ? clean(artificialSum) : undefined,
      feasible: artificialSum <= 1e-7,
      degenerate: basis.some((_, i) => Math.abs(tableau[i][n]) <= tol),
      message,
      ...extra,
    });
  };

  const pivot = (r: number, e: number) => {
    const pivotRow = tableau[r];
    const p = pivotRow[e];
    for (let k = 0; k <= n; k += 1) pivotRow[k] = clean(pivotRow[k] / p);
    pivotRow[e] = 1;
    for (let i = 0; i < tableau.length; i += 1) {
      if (i === r) continue;
      const factor = tableau[i][e];
      if (factor === 0) continue;
      const row = tableau[i];
      for (let k = 0; k <= n; k += 1) row[k] = clean(row[k] - factor * pivotRow[k]);
      row[e] = 0;
    }
    basis[r] = e;
    iterations += 1;
  };

  const chooseEntering = (): number => {
    const obj = objectiveRow();
    let best = -1;
    for (let k = 0; k < n; k += 1) {
      if (obj[k] >= -tol) continue;
      if (rule === 'bland') return k;
      if (best === -1 || obj[k] < obj[best] - tol) best = k;
    }
    return best;
  };

  const ratioTest = (e: number): { ratios: Array<number | null>; leaving: number } => {
    const ratios: Array<number | null> = [];
    let leaving = -1;
    for (let i = 0; i < rowCount(); i += 1) {
      const a = tableau[i][e];
      if (a > tol) {
        const ratio = clean(tableau[i][n] / a);
        ratios.push(ratio);
        if (leaving === -1) leaving = i;
        else {
          const best = ratios[leaving] as number;
          const tie = Math.abs(ratio - best) <= tol * Math.max(1, Math.abs(best));
          if ((!tie && ratio < best) || (tie && rule === 'bland' && basis[i] < basis[leaving])) leaving = i;
        }
      } else {
        ratios.push(null);
      }
    }
    return { ratios, leaving };
  };

  type Outcome = 'optimal' | 'unbounded' | 'cycle' | 'iteration-limit';

  const runPhase = (): Outcome => {
    const seen = new Set<string>();
    for (;;) {
      const key = basis.slice().sort((x, y) => x - y).join(',');
      if (seen.has(key)) {
        snapshot('cycle', {}, `The basis {${basis.map(columnName).join(', ')}} repeated: the ${rule === 'dantzig' ? "Dantzig" : 'chosen'} rule is cycling on a degenerate vertex. Bland's rule avoids this.`);
        return 'cycle';
      }
      seen.add(key);
      const e = chooseEntering();
      if (e === -1) return 'optimal';
      const reducedCost = objectiveRow()[e];
      const { ratios, leaving } = ratioTest(e);
      if (leaving === -1) {
        const values = new Array<number>(n).fill(0);
        values[e] = 1;
        basis.forEach((col, i) => {
          values[col] = -tableau[i][e];
        });
        const ray = decisionPoint(values);
        snapshot('unbounded', { entering: e, ratios, ray }, `${columnName(e)} can increase without limit: no entry in its column is positive, so the objective is unbounded.`);
        return 'unbounded';
      }
      if (iterations >= maxIterations) {
        snapshot('iteration-limit', {}, `Stopped after ${iterations} pivots (iteration limit).`);
        return 'iteration-limit';
      }
      const ratio = ratios[leaving] as number;
      const degeneratePivot = ratio <= tol;
      snapshot(
        'pivot',
        { entering: e, leavingRow: leaving, ratios, pivotValue: tableau[leaving][e], degeneratePivot },
        `Phase ${phase}: ${columnName(e)} enters (reduced cost ${formatNumber(reducedCost)}); ${columnName(basis[leaving])} leaves (minimum ratio ${formatNumber(ratio)})${degeneratePivot ? ', a degenerate pivot: the vertex does not move' : ''}.`,
      );
      if (degeneratePivot) degeneratePivots += 1;
      pivot(leaving, e);
    }
  };

  const finish = (status: SimplexStatus, message: string, extra: Partial<SimplexResult> = {}): SimplexResult => ({
    status,
    steps,
    columns: cols,
    x: null,
    objective: null,
    shadowPrices: null,
    reducedCosts: null,
    slacks: null,
    iterations,
    degeneratePivots,
    alternativeOptima: false,
    ray: null,
    message,
    ...extra,
  });

  // ---- Phase 1.
  if (phase === 1) {
    const outcome = runPhase();
    if (outcome === 'cycle') return finish('cycle', 'Cycling detected in phase 1.');
    if (outcome === 'iteration-limit') return finish('iteration-limit', 'Iteration limit reached in phase 1.');
    const infeasibility = -objectiveRow()[n];
    const scale = Math.max(1, ...rhs.map(Math.abs));
    if (infeasibility > 1e-7 * scale) {
      const message = `Phase 1 cannot drive the artificial variables to zero (minimum total ${formatNumber(infeasibility)}), so no point satisfies every constraint: the LP is infeasible.`;
      snapshot('infeasible', {}, message);
      return finish('infeasible', message);
    }
    snapshot('phase1-complete', {}, 'Phase 1 done: the artificial variables sum to 0, so this basis is feasible. Drop the artificials and switch to the real objective.');

    // Drive zero-level artificials out of the basis, or drop redundant rows.
    for (let i = 0; i < rowCount(); i += 1) {
      if (cols[basis[i]].kind !== 'artificial') continue;
      tableau[i][n] = 0;
      let e = -1;
      for (let k = 0; k < n; k += 1) {
        if (cols[k].kind !== 'artificial' && Math.abs(tableau[i][k]) > tol) {
          e = k;
          break;
        }
      }
      if (e >= 0) {
        snapshot('drive-out', { entering: e, leavingRow: i, pivotValue: tableau[i][e], degeneratePivot: true }, `${columnName(basis[i])} is still basic at level 0; pivot it out with ${columnName(e)} (a degenerate pivot).`);
        degeneratePivots += 1;
        pivot(i, e);
      } else {
        const constraintName = model.constraints[rowConstraints[i]].name;
        snapshot('drop-row', { leavingRow: i }, `Row ${i + 1} (${constraintName}) is redundant: it is a combination of other rows, so it is dropped.`);
        tableau.splice(i, 1);
        basis.splice(i, 1);
        rowConstraints.splice(i, 1);
        i -= 1;
      }
    }

    // Remove artificial columns and install the phase-2 objective.
    const keep = cols.map((col, k) => (col.kind === 'artificial' ? -1 : k)).filter((k) => k >= 0);
    const remap = new Map(keep.map((k, idx) => [k, idx]));
    tableau = tableau.slice(0, -1).map((row) => [...keep.map((k) => row[k]), row[n]]);
    basis = basis.map((k) => remap.get(k) as number);
    cols = keep.map((k) => cols[k]);
    n = cols.length;
    phase = 2;
    setObjectiveRow();
  }

  // ---- Phase 2.
  const outcome = runPhase();
  if (outcome === 'unbounded') {
    const last = steps[steps.length - 1];
    return finish('unbounded', 'The objective is unbounded on the feasible region.', { ray: last?.ray ?? null });
  }
  if (outcome === 'cycle') return finish('cycle', 'Cycling detected in phase 2.');
  if (outcome === 'iteration-limit') return finish('iteration-limit', 'Iteration limit reached in phase 2.');

  // Optimal.
  const values = columnValues();
  const x = decisionPoint(values);
  const objective = clean(evaluateObjective(model, x));
  const obj = objectiveRow();
  const basic = new Set(basis);

  // Shadow prices from B^T y = c_B over the remaining rows (phase-2 columns are the structural columns).
  const costs = internalCosts();
  const bMatrix = rowConstraints.map((ci) => basis.map((k) => a0[ci][k]));
  const y = solveLinearSystem(transpose(bMatrix), basis.map((k) => costs[k])) ?? new Array<number>(basis.length).fill(0);
  const shadowPrices = new Array<number>(m0).fill(0);
  rowConstraints.forEach((ci, r) => {
    shadowPrices[ci] = clean(senseSign * flips[ci] * y[r]);
  });

  const reducedCosts = model.variables.map((_, j) => clean(-senseSign * obj[posCol[j]]));

  let alternativeOptima = false;
  for (let k = 0; k < n && !alternativeOptima; k += 1) {
    if (basic.has(k) || Math.abs(obj[k]) > tol) continue;
    const col = cols[k];
    if (col.kind === 'decision' && col.part) {
      const partner = col.part === 'pos' ? negCol[col.source] : posCol[col.source];
      if (basic.has(partner)) continue;
    }
    const { leaving, ratios } = ratioTest(k);
    if (leaving === -1 || (ratios[leaving] as number) > tol) alternativeOptima = true;
  }

  const message = `Optimal: no reduced cost is negative, so no adjacent vertex is better. Objective ${formatNumber(objective)}${alternativeOptima ? '; other optimal solutions exist' : ''}.`;
  snapshot('optimal', {}, message);
  return finish('optimal', message, {
    x,
    objective,
    shadowPrices,
    reducedCosts,
    slacks: model.constraints.map((c) => clean(constraintSlack(c, x))),
    alternativeOptima,
  });
}

/** Convenience: solve without recording intermediate steps. */
export function solveLp(model: LpModel, options: Omit<SimplexOptions, 'recordSteps'> = {}): SimplexResult {
  return solveSimplex(model, { ...options, recordSteps: false });
}
