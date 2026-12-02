/**
 * Serialize an `LpModel` to CPLEX LP format, the text format HiGHS
 * (`highs.solve(text)`) reads. Variables and rows get safe generated names
 * (`v1..vn`, `r1..rm`) so user names never clash with LP-format keywords or
 * number syntax; map results back by index with `columns` / `rows`.
 *
 * The objective constant is NOT written (LP-format support for constants
 * varies): add `model.objectiveConstant` to the solver's objective value.
 */

import type { LpModel } from './model';

export interface CplexLp {
  text: string;
  /** LP-file name of each model variable (`columns[j]` for `model.variables[j]`). */
  columns: string[];
  /** LP-file name of each constraint (`rows[i]` for `model.constraints[i]`). */
  rows: string[];
}

function num(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return String(Number(value.toPrecision(15)));
}

function expression(coefficients: readonly number[], columns: readonly string[]): string {
  const terms: string[] = [];
  coefficients.forEach((value, j) => {
    if (value === 0) return;
    const sign = value < 0 ? '-' : '+';
    const body = `${num(Math.abs(value))} ${columns[j]}`;
    terms.push(terms.length === 0 ? (value < 0 ? `- ${body}` : body) : `${sign} ${body}`);
  });
  // LP format needs at least one term; a zero coefficient on the first column is valid.
  return terms.length ? terms.join(' ') : `0 ${columns[0]}`;
}

export function toCplexLp(model: LpModel): CplexLp {
  const columns = model.variables.map((_, j) => `v${j + 1}`);
  const rows = model.constraints.map((_, i) => `r${i + 1}`);
  const lines: string[] = [];
  lines.push(model.sense === 'max' ? 'Maximize' : 'Minimize');
  lines.push(` obj: ${expression(model.objective, columns)}`);
  lines.push('Subject To');
  model.constraints.forEach((c, i) => {
    lines.push(` ${rows[i]}: ${expression(c.coefficients, columns)} ${c.op} ${num(c.rhs)}`);
  });
  const free = columns.filter((_, j) => model.signs[j] === 'free');
  if (free.length) {
    lines.push('Bounds');
    free.forEach((name) => lines.push(` ${name} free`));
  }
  const integers = columns.filter((_, j) => model.integer[j]);
  if (integers.length) {
    lines.push('General');
    lines.push(` ${integers.join(' ')}`);
  }
  lines.push('End');
  return { text: `${lines.join('\n')}\n`, columns, rows };
}
