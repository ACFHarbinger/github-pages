/**
 * Linear-program model: plain, serializable data shared by the parser, the
 * tableau simplex, the 2D geometry helpers, branch and bound, duality and the
 * WASM solver adapter.
 *
 *   sense  c·x + objectiveConstant
 *   s.t.   constraints[i].coefficients · x  (<= | >= | =)  constraints[i].rhs
 *          x_j >= 0 when signs[j] === 'nonneg' (the default), free otherwise
 *          x_j integer when integer[j] (ignored by the LP simplex; used by B&B)
 *
 * Variable bounds other than x >= 0 (e.g. x <= 3) are ordinary constraints,
 * so they appear in the tableau and in the 2D picture.
 */

export type Sense = 'max' | 'min';
export type ConstraintOp = '<=' | '>=' | '=';
export type VariableSign = 'nonneg' | 'free';

export interface LpConstraint {
  /** Display name, unique within a model (`c1`, `c2`, … by default). */
  readonly name: string;
  /** One coefficient per model variable. */
  readonly coefficients: readonly number[];
  readonly op: ConstraintOp;
  readonly rhs: number;
}

export interface LpModel {
  readonly sense: Sense;
  /** Variable names in column order (first appearance in parsed text). */
  readonly variables: readonly string[];
  /** Objective coefficient per variable. */
  readonly objective: readonly number[];
  readonly objectiveConstant: number;
  readonly constraints: readonly LpConstraint[];
  /** Sign restriction per variable. */
  readonly signs: readonly VariableSign[];
  /** Integrality flag per variable. */
  readonly integer: readonly boolean[];
}

export interface LpConstraintInput {
  name?: string;
  coefficients: readonly number[];
  op: ConstraintOp;
  rhs: number;
}

export interface LpModelInput {
  sense: Sense;
  variables: readonly string[];
  objective: readonly number[];
  constraints?: readonly LpConstraintInput[];
  objectiveConstant?: number;
  signs?: readonly VariableSign[];
  integer?: readonly boolean[];
}

function defaultConstraintName(index: number, taken: ReadonlySet<string>): string {
  let k = index + 1;
  let name = `c${k}`;
  while (taken.has(name)) {
    k += 1;
    name = `c${k}`;
  }
  return name;
}

function assertFinite(values: readonly number[], what: string): void {
  if (values.some((v) => !Number.isFinite(v))) throw new Error(`${what} must be finite numbers`);
}

/**
 * Build a validated model. Fills defaults (nonneg signs, continuous
 * variables, objectiveConstant 0, constraint names c1..cm) and throws on
 * length mismatches or non-finite numbers.
 */
export function createLpModel(input: LpModelInput): LpModel {
  const n = input.variables.length;
  if (n === 0) throw new Error('An LP needs at least one variable');
  if (new Set(input.variables).size !== n) throw new Error('Variable names must be unique');
  if (input.objective.length !== n) throw new Error('Objective length must match the variables');
  assertFinite(input.objective, 'Objective coefficients');
  const signs = input.signs ?? input.variables.map(() => 'nonneg' as const);
  const integer = input.integer ?? input.variables.map(() => false);
  if (signs.length !== n || integer.length !== n) throw new Error('signs/integer length must match the variables');
  const taken = new Set<string>();
  const constraints = (input.constraints ?? []).map((c, i) => {
    if (c.coefficients.length !== n) throw new Error(`Constraint ${i + 1} has ${c.coefficients.length} coefficients, expected ${n}`);
    assertFinite(c.coefficients, `Constraint ${i + 1} coefficients`);
    if (!Number.isFinite(c.rhs)) throw new Error(`Constraint ${i + 1} right-hand side must be finite`);
    const name = c.name && !taken.has(c.name) ? c.name : defaultConstraintName(i, taken);
    taken.add(name);
    return { name, coefficients: [...c.coefficients], op: c.op, rhs: c.rhs };
  });
  const objectiveConstant = input.objectiveConstant ?? 0;
  if (!Number.isFinite(objectiveConstant)) throw new Error('Objective constant must be finite');
  return {
    sense: input.sense,
    variables: [...input.variables],
    objective: [...input.objective],
    objectiveConstant,
    constraints,
    signs: [...signs],
    integer: [...integer],
  };
}

/** New model with one more constraint appended (used by branch and bound). */
export function addConstraint(model: LpModel, constraint: LpConstraintInput): LpModel {
  return createLpModel({ ...model, constraints: [...model.constraints, constraint] });
}

/** Convenience: append the bound `x_j op value` as a constraint named e.g. `x <= 2`. */
export function addVariableBound(model: LpModel, variable: number, op: ConstraintOp, value: number, name?: string): LpModel {
  const coefficients = model.variables.map((_, j) => (j === variable ? 1 : 0));
  return addConstraint(model, {
    name: name ?? `${model.variables[variable]} ${op} ${formatCoefficientValue(value)}`,
    coefficients,
    op,
    rhs: value,
  });
}

/** Left-hand side a·x of a constraint. */
export function constraintActivity(constraint: LpConstraint, x: readonly number[]): number {
  let sum = 0;
  for (let j = 0; j < x.length; j += 1) sum += constraint.coefficients[j] * x[j];
  return sum;
}

/**
 * Signed slack: >= 0 when the constraint holds (rhs - lhs for `<=`,
 * lhs - rhs for `>=`, -|lhs - rhs| for `=`).
 */
export function constraintSlack(constraint: LpConstraint, x: readonly number[]): number {
  const lhs = constraintActivity(constraint, x);
  if (constraint.op === '<=') return constraint.rhs - lhs;
  if (constraint.op === '>=') return lhs - constraint.rhs;
  return -Math.abs(lhs - constraint.rhs);
}

/** Objective value c·x + constant. */
export function evaluateObjective(model: LpModel, x: readonly number[]): number {
  let sum = model.objectiveConstant;
  for (let j = 0; j < x.length; j += 1) sum += model.objective[j] * x[j];
  return sum;
}

/** Indices of constraints (and, as `-(j+1)`, sign restrictions) violated by `x`. */
export function violatedConstraints(model: LpModel, x: readonly number[], tol = 1e-7): number[] {
  const out: number[] = [];
  model.constraints.forEach((c, i) => {
    if (constraintSlack(c, x) < -tol * Math.max(1, Math.abs(c.rhs))) out.push(i);
  });
  model.signs.forEach((sign, j) => {
    if (sign === 'nonneg' && x[j] < -tol) out.push(-(j + 1));
  });
  return out;
}

export function isFeasiblePoint(model: LpModel, x: readonly number[], tol = 1e-7): boolean {
  return violatedConstraints(model, x, tol).length === 0;
}

function formatCoefficientValue(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return String(Number(value.toPrecision(12)));
}

/** Operator glyph: ASCII (`<=`) or typographic (`≤`). */
export function opSymbol(op: ConstraintOp, unicode = false): string {
  if (!unicode) return op;
  return op === '<=' ? '≤' : op === '>=' ? '≥' : '=';
}

/**
 * Format a linear expression: `3x + 2y`, `-x + 0.5y`, `0`. Zero terms are
 * dropped. With `unicode`, minus signs use U+2212.
 */
export function formatLinearExpression(
  coefficients: readonly number[],
  variables: readonly string[],
  options: { unicode?: boolean; constant?: number } = {},
): string {
  const minus = options.unicode ? '−' : '-';
  const parts: string[] = [];
  coefficients.forEach((raw, j) => {
    if (raw === 0) return;
    const abs = Math.abs(raw);
    const body = abs === 1 ? variables[j] : `${formatCoefficientValue(abs)}${variables[j]}`;
    if (parts.length === 0) parts.push(raw < 0 ? `${minus}${body}` : body);
    else parts.push(raw < 0 ? ` ${minus} ${body}` : ` + ${body}`);
  });
  const constant = options.constant ?? 0;
  if (constant !== 0) {
    const abs = formatCoefficientValue(Math.abs(constant));
    if (parts.length === 0) parts.push(constant < 0 ? `${minus}${abs}` : abs);
    else parts.push(constant < 0 ? ` ${minus} ${abs}` : ` + ${abs}`);
  }
  return parts.length ? parts.join('') : '0';
}

/** `x + 3y <= 6` (or `x + 3y ≤ 6` with `unicode`). */
export function formatConstraint(constraint: LpConstraint, variables: readonly string[], unicode = false): string {
  const minus = unicode ? '−' : '-';
  const rhs = formatCoefficientValue(constraint.rhs).replace('-', minus);
  return `${formatLinearExpression(constraint.coefficients, variables, { unicode })} ${opSymbol(constraint.op, unicode)} ${rhs}`;
}

/**
 * Serialize to the text format `parseLp` reads, so `parseLp(formatLp(m))`
 * round-trips. Constraint names are written only when they differ from the
 * defaults.
 */
export function formatLp(model: LpModel): string {
  const lines: string[] = [];
  lines.push(`${model.sense} ${formatLinearExpression(model.objective, model.variables, { constant: model.objectiveConstant })}`);
  model.constraints.forEach((c, i) => {
    const body = formatConstraint(c, model.variables);
    const prefix = c.name === `c${i + 1}` ? '' : `${c.name.replace(/[^A-Za-z0-9_]/g, '_')}: `;
    lines.push(`${i === 0 ? 's.t. ' : '     '}${prefix}${body}`);
  });
  const nonneg = model.variables.filter((_, j) => model.signs[j] === 'nonneg');
  const free = model.variables.filter((_, j) => model.signs[j] === 'free');
  const ints = model.variables.filter((_, j) => model.integer[j]);
  if (nonneg.length) lines.push(`${nonneg.join(', ')} >= 0`);
  if (free.length) lines.push(`free ${free.join(', ')}`);
  if (ints.length) lines.push(`int ${ints.join(', ')}`);
  return lines.join('\n');
}
