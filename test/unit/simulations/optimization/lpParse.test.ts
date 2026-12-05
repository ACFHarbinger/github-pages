import { describe, expect, it } from 'vitest';
import { parseLp } from '@/src/simulations/optimization/lp/parse';
import type { LpModel } from '@/src/simulations/optimization/lp/model';
import {
  addConstraint,
  addVariableBound,
  constraintSlack,
  createLpModel,
  evaluateObjective,
  formatConstraint,
  formatLinearExpression,
  formatLp,
  isFeasiblePoint,
  violatedConstraints,
} from '@/src/simulations/optimization/lp/model';

function parseOk(text: string): LpModel {
  const result = parseLp(text);
  if (!result.ok) throw new Error(`expected ok, got ${JSON.stringify(result.errors)}`);
  return result.model;
}

function parseErrors(text: string) {
  const result = parseLp(text);
  if (result.ok) throw new Error('expected errors');
  return result.errors;
}

describe('parseLp', () => {
  it('parses the canonical textbook example', () => {
    const model = parseOk('max 3x + 2y\ns.t. x + y <= 4\n x + 3y <= 6\n x, y >= 0');
    expect(model.sense).toBe('max');
    expect(model.variables).toEqual(['x', 'y']);
    expect(model.objective).toEqual([3, 2]);
    expect(model.constraints).toEqual([
      { name: 'c1', coefficients: [1, 1], op: '<=', rhs: 4 },
      { name: 'c2', coefficients: [1, 3], op: '<=', rhs: 6 },
    ]);
    expect(model.signs).toEqual(['nonneg', 'nonneg']);
    expect(model.integer).toEqual([false, false]);
  });

  it('accepts keyword variants, labels, unicode and comments', () => {
    const model = parseOk([
      '# production plan',
      'Maximize z = 3x1 + 5x2  // Wyndor',
      'subject to',
      'plant1: x1 ≤ 4',
      '2x2 ≤ 12',
      '3·x1 + 2*x2 ≤ 18',
      'x1, x2 ≥ 0',
      'end',
      'this line is ignored',
    ].join('\n'));
    expect(model.variables).toEqual(['x1', 'x2']);
    expect(model.objective).toEqual([3, 5]);
    expect(model.constraints.map((c) => c.name)).toEqual(['plant1', 'c2', 'c3']);
    expect(model.constraints[2].coefficients).toEqual([3, 2]);
  });

  it('moves variables and constants across the relation', () => {
    const model = parseOk('min 2x + 3y + 1\nst x + 2 >= 7 - y\n y = x');
    expect(model.sense).toBe('min');
    expect(model.objectiveConstant).toBe(1);
    expect(model.constraints[0]).toMatchObject({ coefficients: [1, 1], op: '>=', rhs: 5 });
    expect(model.constraints[1]).toMatchObject({ coefficients: [-1, 1], op: '=', rhs: 0 });
  });

  it('handles fractions, decimals, repeated terms and implicit products', () => {
    const model = parseOk('max 3/2 x + .5y - x\ns.t. x/2 + 2 y + y <= 1.25');
    expect(model.objective).toEqual([0.5, 0.5]);
    expect(model.constraints[0].coefficients).toEqual([0.5, 3]);
    expect(model.constraints[0].rhs).toBe(1.25);
  });

  it('turns single-variable bounds into constraints but x >= 0 into a sign declaration', () => {
    const model = parseOk('max x + y\ns.t. x <= 3\n0 <= y <= 2\nx >= 0');
    expect(model.constraints).toHaveLength(2);
    expect(model.constraints[0]).toMatchObject({ coefficients: [1, 0], op: '<=', rhs: 3 });
    expect(model.constraints[1]).toMatchObject({ coefficients: [0, 1], op: '<=', rhs: 2 });
  });

  it('expands comma-list bounds into one constraint per variable', () => {
    const model = parseOk('max x + y\nx, y <= 10');
    expect(model.constraints.map((c) => [c.coefficients, c.op, c.rhs])).toEqual([
      [[1, 0], '<=', 10],
      [[0, 1], '<=', 10],
    ]);
  });

  it('reads free, int and bin declarations', () => {
    const model = parseOk('min x + y + z\ns.t. x + y + z >= 1\nfree x\ny free\nint z\nbin y');
    expect(model.signs).toEqual(['free', 'free', 'nonneg']);
    expect(model.integer).toEqual([false, true, true]);
    expect(model.constraints[1]).toMatchObject({ name: 'y_bin', coefficients: [0, 1, 0], op: '<=', rhs: 1 });
  });

  it('reports a missing objective', () => {
    const errors = parseErrors('x + y <= 4');
    expect(errors[0].message).toMatch(/objective/i);
  });

  it.each([
    ['max 3x + 2y\ns.t. x + y < 4', 2, /Strict/],
    ['max 3x + 2y\ns.t. x * y <= 4', 2, /not linear/],
    ['max 3x + 2y\ns.t. 2(x + y) <= 4', 2, /Parentheses/],
    ['max 3x + 2y\ns.t. x + y', 2, /relation/],
    ['max 3x + 2y\ns.t. x + y <= ', 2, /Missing expression/],
    ['max 3x + 2y\ns.t. x + y <= 4 <= 5 <= 6', 2, /two relations/],
    ['max 3x + 2y\nmin x', 2, /one objective/],
    ['max 3x + 2y\ns.t. x + y <= 4 $', 2, /Unexpected/],
    ['max 3x + 2y\ns.t. 3 <= 4', 2, /no variables/],
    ['max x\ns.t. x / y <= 4', 2, /division by a number/i],
    ['max x\ns.t. x 3 <= 4', 2, /coefficient before/],
    ['max x\nfree x\nx >= 0', 3, /both free/],
    ['max x\nint x +', 2, /list of variable names/],
    ['max x\na: x <= 1\na: x <= 2', 3, /already used/],
  ])('reports errors with line numbers: %s', (text, line, pattern) => {
    const errors = parseErrors(text);
    expect(errors.some((e) => e.line === line && pattern.test(e.message))).toBe(true);
  });

  it('reports the column of the offending token', () => {
    const errors = parseErrors('max x\ns.t. x + y < 4');
    expect(errors[0]).toMatchObject({ line: 2, column: 12 });
  });

  it('collects errors from several lines at once', () => {
    const errors = parseErrors('max x\nx < 1\ny > 2');
    expect(errors.map((e) => e.line)).toEqual([2, 3]);
  });

  it('enforces size limits', () => {
    const tooWide = parseLp('max a + b + c\ns.t. a + b + c <= 1', { maxVariables: 2 });
    expect(tooWide.ok).toBe(false);
    if (!tooWide.ok) expect(tooWide.errors[0].message).toMatch(/Too many variables/);
    const tooTall = parseLp('max a\ns.t. a <= 1\na <= 2\na <= 3', { maxConstraints: 2 });
    expect(tooTall.ok).toBe(false);
    expect(parseLp('max a + b + c\ns.t. a + b + c <= 1').ok).toBe(true);
  });

  it('warns about unused variables and a constant objective', () => {
    const result = parseLp('max 0x\ns.t. x <= 1\nint z');
    expect(result.ok).toBe(true);
    expect(result.warnings.map((w) => w.message).join(' ')).toMatch(/"z" does not appear/);
    expect(result.warnings.map((w) => w.message).join(' ')).toMatch(/constant/);
  });

  it('round-trips through formatLp', () => {
    const text = 'min 2x - y + 4\ns.t. lim: x + y >= 1\n x - 3y <= -2\n x + y = 5\nfree y\nint x';
    const model = parseOk(text);
    expect(parseOk(formatLp(model))).toEqual(model);
  });
});

describe('model helpers', () => {
  const model = createLpModel({
    sense: 'max',
    variables: ['x', 'y'],
    objective: [3, 2],
    objectiveConstant: 1,
    constraints: [
      { coefficients: [1, 1], op: '<=', rhs: 4 },
      { coefficients: [1, 3], op: '>=', rhs: 6 },
    ],
  });

  it('fills defaults and validates shapes', () => {
    expect(model.constraints.map((c) => c.name)).toEqual(['c1', 'c2']);
    expect(() => createLpModel({ sense: 'max', variables: [], objective: [] })).toThrow();
    expect(() => createLpModel({ sense: 'max', variables: ['x'], objective: [1, 2] })).toThrow();
    expect(() => createLpModel({ sense: 'max', variables: ['x'], objective: [Number.NaN] })).toThrow();
    expect(() => createLpModel({ sense: 'max', variables: ['x', 'x'], objective: [1, 1] })).toThrow();
  });

  it('evaluates objective, slacks and feasibility', () => {
    expect(evaluateObjective(model, [1, 2])).toBe(8);
    expect(constraintSlack(model.constraints[0], [1, 2])).toBe(1);
    expect(constraintSlack(model.constraints[1], [1, 2])).toBe(1);
    expect(isFeasiblePoint(model, [1, 2])).toBe(true);
    expect(violatedConstraints(model, [5, 0])).toEqual([0, 1]);
    expect(violatedConstraints(model, [-1, 3])).toEqual([-1]);
  });

  it('adds constraints and bounds immutably', () => {
    const next = addVariableBound(addConstraint(model, { coefficients: [1, 0], op: '<=', rhs: 2 }), 1, '>=', 1);
    expect(model.constraints).toHaveLength(2);
    expect(next.constraints).toHaveLength(4);
    expect(next.constraints[2].name).toBe('c3');
    expect(next.constraints[3]).toMatchObject({ name: 'y >= 1', coefficients: [0, 1], op: '>=', rhs: 1 });
  });

  it('formats expressions and constraints', () => {
    expect(formatLinearExpression([1, -2.5, 0], ['x', 'y', 'z'])).toBe('x - 2.5y');
    expect(formatLinearExpression([0, 0], ['x', 'y'])).toBe('0');
    expect(formatLinearExpression([-1, 1], ['x', 'y'], { unicode: true, constant: -3 })).toBe('−x + y − 3');
    expect(formatConstraint(model.constraints[1], model.variables, true)).toBe('x + 3y ≥ 6');
  });
});
