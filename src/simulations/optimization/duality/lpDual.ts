/**
 * LP duality: build the dual of an `LpModel`, solve both sides with the
 * shared simplex, and check strong duality and complementary slackness.
 *
 * Sign conventions (standard textbook table, e.g. Bertsimas & Tsitsiklis,
 * "Introduction to Linear Optimization", section 4.2):
 *
 *   primal max c·x            dual min b·y
 *   row i  a_i·x <= b_i   ->  y_i >= 0
 *   row i  a_i·x >= b_i   ->  y_i <= 0
 *   row i  a_i·x  = b_i   ->  y_i free
 *   x_j >= 0              ->  (A^T y)_j >= c_j
 *   x_j free              ->  (A^T y)_j  = c_j
 *
 *   primal min c·x            dual max b·y
 *   row i  a_i·x >= b_i   ->  y_i >= 0
 *   row i  a_i·x <= b_i   ->  y_i <= 0
 *   row i  a_i·x  = b_i   ->  y_i free
 *   x_j >= 0              ->  (A^T y)_j <= c_j
 *   x_j free              ->  (A^T y)_j  = c_j
 *
 * With these signs the dual optimum y equals the primal shadow prices
 * (d optimum / d b_i), which is what `solveSimplex` reports.
 *
 * `LpModel` only knows `nonneg` and `free` variables, so a dual variable with
 * y_i <= 0 is solved as a free variable plus an extra row `y_i <= 0`.
 */

import { approxEqual } from '../format';
import { createLpModel } from '../lp/model';
import type { ConstraintOp, LpModel } from '../lp/model';
import { solveLp } from '../lp/simplex';
import type { SimplexResult } from '../lp/simplex';

export type DualSign = '>= 0' | '<= 0' | 'free';

export interface DualProblem {
  /** Solvable `LpModel` of the dual (y <= 0 variables are free plus a sign row at the end). */
  model: LpModel;
  /** Dual variable names, one per primal constraint (`y1`, ...). */
  variables: string[];
  /** Sign restriction of each dual variable. */
  signs: DualSign[];
  /** Dual constraint per primal variable: coefficients over y, op, rhs c_j. */
  constraints: { primalVariable: string; coefficients: number[]; op: ConstraintOp; rhs: number }[];
  sense: 'max' | 'min';
  /** Dual objective coefficients (= primal rhs b). */
  objective: number[];
  objectiveConstant: number;
}

/**
 * The dual of `primal`, or null when the primal has no constraints (the dual
 * would have no variables; this is reported to the visitor instead).
 */
export function buildDual(primal: LpModel): DualProblem | null {
  const m = primal.constraints.length;
  if (m === 0) return null;
  const isMax = primal.sense === 'max';
  const variables = primal.constraints.map((_, i) => `y${i + 1}`);
  const signs: DualSign[] = primal.constraints.map((c) => {
    if (c.op === '=') return 'free';
    const natural = isMax ? c.op === '<=' : c.op === '>=';
    return natural ? '>= 0' : '<= 0';
  });
  const constraints = primal.variables.map((name, j) => ({
    primalVariable: name,
    coefficients: primal.constraints.map((c) => c.coefficients[j]),
    op: (primal.signs[j] === 'free' ? '=' : isMax ? '>=' : '<=') as ConstraintOp,
    rhs: primal.objective[j],
  }));
  const objective = primal.constraints.map((c) => c.rhs);
  const signRows = signs
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s === '<= 0')
    .map(({ i }) => ({
      name: `${variables[i]} <= 0`,
      coefficients: variables.map((_, k) => (k === i ? 1 : 0)),
      op: '<=' as ConstraintOp,
      rhs: 0,
    }));
  const model = createLpModel({
    sense: isMax ? 'min' : 'max',
    variables,
    objective,
    objectiveConstant: primal.objectiveConstant,
    constraints: [
      ...constraints.map((c) => ({ name: `dual_${c.primalVariable}`, coefficients: c.coefficients, op: c.op, rhs: c.rhs })),
      ...signRows,
    ],
    signs: signs.map((s) => (s === '>= 0' ? 'nonneg' : 'free')),
  });
  return { model, variables, signs, constraints, sense: isMax ? 'min' : 'max', objective, objectiveConstant: primal.objectiveConstant };
}

export interface SlacknessRow {
  /** Constraint name (primal rows) or variable name (primal variables). */
  name: string;
  /** Primal slack (rows) or primal value x_j (variables). */
  primal: number;
  /** Dual value y_i (rows) or dual slack (A^T y - c)_j (variables). */
  dual: number;
  product: number;
  holds: boolean;
}

export interface DualityReport {
  primal: SimplexResult;
  dual: DualProblem | null;
  dualResult: SimplexResult | null;
  /** Dual variable values from the dual solve (null unless optimal). */
  y: number[] | null;
  /** Strong duality: both optimal and equal objectives. */
  strongDuality: boolean;
  /** Gap primal - dual (0 at optimality). */
  gap: number | null;
  /** The dual solution agrees with the primal shadow prices (when the dual optimum is unique this always holds). */
  shadowPricesMatch: boolean;
  /** Complementary slackness for each primal constraint: slack_i * y_i = 0. */
  rowSlackness: SlacknessRow[];
  /** For each primal variable: x_j * (A^T y - c)_j = 0. */
  variableSlackness: SlacknessRow[];
  message: string;
}

const statusWord: Record<string, string> = {
  optimal: 'has an optimum',
  infeasible: 'is infeasible',
  unbounded: 'is unbounded',
  cycle: 'cycled',
  'iteration-limit': 'hit the iteration limit',
};

/**
 * Solve the primal and its dual, and check strong duality plus complementary
 * slackness (using the primal shadow prices as y, the dual values `solveSimplex`
 * computes from the optimal basis).
 */
export function analyzeDuality(primal: LpModel): DualityReport {
  const p = solveLp(primal);
  const dual = buildDual(primal);
  const d = dual ? solveLp(dual.model) : null;
  const yDual = d && d.status === 'optimal' && d.x ? d.x : null;
  const y = p.status === 'optimal' ? p.shadowPrices : null;
  let strongDuality = false;
  let gap: number | null = null;
  if (p.status === 'optimal' && d && d.status === 'optimal' && p.objective !== null && d.objective !== null) {
    gap = p.objective - d.objective;
    strongDuality = approxEqual(p.objective, d.objective, 1e-6);
  }
  let shadowPricesMatch = false;
  if (y && dual && p.objective !== null) {
    // y must be dual feasible and reach the primal optimum.
    const dualObjective = dual.objective.reduce((s, b, i) => s + b * y[i], dual.objectiveConstant);
    const feasible = dual.constraints.every((c) => {
      const lhs = c.coefficients.reduce((s, a, i) => s + a * y[i], 0);
      return c.op === '>=' ? lhs >= c.rhs - 1e-7 : c.op === '<=' ? lhs <= c.rhs + 1e-7 : Math.abs(lhs - c.rhs) <= 1e-7;
    });
    const signsOk = dual.signs.every((s, i) => (s === '>= 0' ? y[i] >= -1e-9 : s === '<= 0' ? y[i] <= 1e-9 : true));
    shadowPricesMatch = feasible && signsOk && approxEqual(dualObjective, p.objective, 1e-6);
  }

  const rowSlackness: SlacknessRow[] = [];
  const variableSlackness: SlacknessRow[] = [];
  if (p.status === 'optimal' && p.x && p.slacks && y && dual) {
    primal.constraints.forEach((c, i) => {
      const slack = p.slacks![i];
      const product = slack * y[i];
      rowSlackness.push({ name: c.name, primal: slack, dual: y[i], product, holds: Math.abs(product) <= 1e-6 });
    });
    dual.constraints.forEach((c, j) => {
      const dualSlack = c.coefficients.reduce((s, a, i) => s + a * y[i], 0) - c.rhs;
      const product = p.x![j] * dualSlack;
      variableSlackness.push({ name: c.primalVariable, primal: p.x![j], dual: dualSlack, product, holds: Math.abs(product) <= 1e-6 });
    });
  }

  let message: string;
  if (!dual) message = 'The primal has no constraints, so its dual has no variables; add a constraint to see the dual.';
  else if (strongDuality) message = 'Both problems have optima with equal values: strong duality holds, and complementary slackness pairs every slack constraint with a zero dual value.';
  else
    message = `The primal ${statusWord[p.status] ?? p.status} and the dual ${statusWord[d!.status] ?? d!.status}. ${
      p.status === 'unbounded'
        ? 'An unbounded primal forces an infeasible dual (weak duality).'
        : p.status === 'infeasible' && d!.status === 'unbounded'
          ? 'An infeasible primal with a feasible dual makes the dual unbounded.'
          : p.status === 'infeasible' && d!.status === 'infeasible'
            ? 'Both can be infeasible at once.'
            : ''
    }`.trim();

  return { primal: p, dual, dualResult: d, y: y ?? yDual, strongDuality, gap, shadowPricesMatch, rowSlackness, variableSlackness, message };
}
