/**
 * Parser for small, textbook-style LP models:
 *
 *   max 3x + 2y
 *   s.t. x + y <= 4
 *        x + 3y <= 6
 *        x, y >= 0
 *
 * Grammar (one statement per line; `#` or `//` start a comment):
 * - Objective: `max|maximize|min|minimize [z =|name:] <linear expression>`
 *   (exactly one; a constant term is allowed).
 * - `s.t.`, `st`, `subject to`, `such that` may prefix the first constraint or
 *   stand alone. A bare `bounds` header is ignored; `end` stops parsing.
 * - Constraint: `[name:] <expr> (<=|>=|=) <expr>`; variables may appear on
 *   both sides. `≤ ≥ =< => ==` are accepted. Chains such as `0 <= x <= 4`
 *   split into two statements. Strict `<`/`>` are rejected.
 * - Sign declarations: `x, y >= 0` (the default) and `free x, y` or `x free`.
 *   A comma list with any other bound (`x, y <= 10`) becomes one constraint
 *   per variable. A single-variable bound such as `x <= 3` is a constraint.
 * - Integrality: `int x, y` (also `integer`, `general`, `gen`); `bin x` adds
 *   `x <= 1` as well.
 * - Terms: `3x`, `3 x`, `3*x`, `-x`, `1.5y`, `x/2`, `3/2 x`. Identifiers are
 *   `[A-Za-z_][A-Za-z0-9_]*`. No parentheses, exponents or products of
 *   variables (the model must stay linear). `− × ·` are normalized.
 *
 * Variables are ordered by first appearance, so in 2D models the first
 * variable is the horizontal axis.
 */

import type { ConstraintOp, LpConstraintInput, LpModel, Sense, VariableSign } from './model';
import { createLpModel } from './model';

export interface LpParseIssue {
  /** 1-based line number. */
  line: number;
  /** 1-based column in the original line. */
  column: number;
  message: string;
}

export type LpParseResult =
  | { ok: true; model: LpModel; warnings: LpParseIssue[] }
  | { ok: false; errors: LpParseIssue[]; warnings: LpParseIssue[] };

export interface LpParseOptions {
  /** Reject models with more variables than this (default 30). */
  maxVariables?: number;
  /** Reject models with more constraints than this (default 60). */
  maxConstraints?: number;
}

type RelOp = '<=' | '>=' | '=' | '<' | '>';
type TokenType = 'num' | 'ident' | '+' | '-' | '*' | '/' | 'rel' | ',' | ':' | 'paren' | 'unknown';

interface Token {
  type: TokenType;
  text: string;
  col: number;
  value?: number;
  rel?: RelOp;
}

class LineError extends Error {
  constructor(
    message: string,
    public readonly col: number,
  ) {
    super(message);
  }
}

function tokenize(line: string, from: number): Token[] {
  const tokens: Token[] = [];
  let i = from;
  while (i < line.length) {
    const ch = line[i];
    const col = i + 1;
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    const numMatch = /^(?:\d+\.?\d*|\.\d+)/.exec(line.slice(i));
    if (numMatch) {
      tokens.push({ type: 'num', text: numMatch[0], col, value: Number(numMatch[0]) });
      i += numMatch[0].length;
      continue;
    }
    const identMatch = /^[A-Za-z_][A-Za-z0-9_]*/.exec(line.slice(i));
    if (identMatch) {
      tokens.push({ type: 'ident', text: identMatch[0], col });
      i += identMatch[0].length;
      continue;
    }
    const two = line.slice(i, i + 2);
    if (two === '<=' || two === '=<') {
      tokens.push({ type: 'rel', text: two, col, rel: '<=' });
      i += 2;
      continue;
    }
    if (two === '>=' || two === '=>') {
      tokens.push({ type: 'rel', text: two, col, rel: '>=' });
      i += 2;
      continue;
    }
    if (two === '==') {
      tokens.push({ type: 'rel', text: two, col, rel: '=' });
      i += 2;
      continue;
    }
    if (ch === '<' || ch === '>' || ch === '=') {
      tokens.push({ type: 'rel', text: ch, col, rel: ch });
      i += 1;
      continue;
    }
    if (ch === '≤' || ch === '⩽' || ch === '≦') {
      tokens.push({ type: 'rel', text: ch, col, rel: '<=' });
      i += 1;
      continue;
    }
    if (ch === '≥' || ch === '⩾' || ch === '≧') {
      tokens.push({ type: 'rel', text: ch, col, rel: '>=' });
      i += 1;
      continue;
    }
    if (ch === '+') tokens.push({ type: '+', text: ch, col });
    else if (ch === '-' || ch === '−' || ch === '–') tokens.push({ type: '-', text: ch, col });
    else if (ch === '*' || ch === '×' || ch === '·' || ch === '⋅') tokens.push({ type: '*', text: ch, col });
    else if (ch === '/') tokens.push({ type: '/', text: ch, col });
    else if (ch === ',') tokens.push({ type: ',', text: ch, col });
    else if (ch === ':') tokens.push({ type: ':', text: ch, col });
    else if (ch === '(' || ch === ')' || ch === '[' || ch === ']') tokens.push({ type: 'paren', text: ch, col });
    else tokens.push({ type: 'unknown', text: ch, col });
    i += 1;
  }
  return tokens;
}

interface LinearExpr {
  coefficients: Map<string, number>;
  constant: number;
  /** Variable names in order of appearance within this expression. */
  names: string[];
}

function parseExpression(tokens: Token[], endCol: number): LinearExpr {
  if (tokens.length === 0) throw new LineError('Missing expression', endCol);
  const coefficients = new Map<string, number>();
  const names: string[] = [];
  let constant = 0;
  let pos = 0;
  const peek = () => tokens[pos];

  while (pos < tokens.length) {
    let sign = 1;
    while (peek() && (peek().type === '+' || peek().type === '-')) {
      if (peek().type === '-') sign = -sign;
      pos += 1;
    }
    let coef = 1;
    let variable: string | null = null;
    let sawFactor = false;
    let lastWasNumber = false;
    for (;;) {
      const tok = peek();
      if (!tok) break;
      if (tok.type === 'num') {
        if (lastWasNumber) throw new LineError(`Two numbers in a row near "${tok.text}"`, tok.col);
        if (variable !== null) throw new LineError('Write the coefficient before the variable (e.g. "3x")', tok.col);
        coef *= tok.value as number;
        sawFactor = true;
        lastWasNumber = true;
        pos += 1;
      } else if (tok.type === 'ident') {
        if (variable !== null) {
          throw new LineError(`"${variable}" times "${tok.text}" is not linear`, tok.col);
        }
        variable = tok.text;
        sawFactor = true;
        lastWasNumber = false;
        pos += 1;
      } else if (tok.type === 'paren') {
        throw new LineError('Parentheses are not supported; expand the expression', tok.col);
      } else {
        break;
      }
      const after = peek();
      if (after?.type === '*') {
        pos += 1;
        const operand = peek();
        if (!operand || (operand.type !== 'num' && operand.type !== 'ident')) {
          throw new LineError('Expected a number or variable after "*"', operand?.col ?? after.col + 1);
        }
        lastWasNumber = false;
      } else if (after?.type === '/') {
        pos += 1;
        const divisor = peek();
        if (!divisor || divisor.type !== 'num') {
          throw new LineError('Only division by a number is allowed', divisor?.col ?? after.col + 1);
        }
        if (divisor.value === 0) throw new LineError('Division by zero', divisor.col);
        coef /= divisor.value as number;
        pos += 1;
        lastWasNumber = true;
      } else if (!after || (after.type !== 'num' && after.type !== 'ident')) {
        break;
      }
    }
    if (!sawFactor) {
      const tok = peek();
      if (!tok) throw new LineError('Expression ends with an operator', endCol);
      if (tok.type === 'paren') throw new LineError('Parentheses are not supported; expand the expression', tok.col);
      throw new LineError(`Unexpected "${tok.text}"`, tok.col);
    }
    if (variable === null) constant += sign * coef;
    else {
      if (!coefficients.has(variable)) names.push(variable);
      coefficients.set(variable, (coefficients.get(variable) ?? 0) + sign * coef);
    }
    const next = peek();
    if (!next) break;
    if (next.type !== '+' && next.type !== '-') {
      if (next.type === 'paren') throw new LineError('Parentheses are not supported; expand the expression', next.col);
      throw new LineError(`Unexpected "${next.text}"`, next.col);
    }
  }
  return { coefficients, constant, names };
}

/** `x, y, z` (commas or spaces) -> names, or null if anything else appears. */
function identList(tokens: Token[]): string[] | null {
  if (tokens.length === 0) return null;
  const names: string[] = [];
  let expectName = true;
  for (const tok of tokens) {
    if (tok.type === 'ident') {
      names.push(tok.text);
      expectName = false;
    } else if (tok.type === ',' && !expectName) {
      expectName = true;
    } else {
      return null;
    }
  }
  return expectName ? null : names;
}

function splitOnRelations(tokens: Token[]): { parts: Token[][]; rels: Token[] } {
  const parts: Token[][] = [[]];
  const rels: Token[] = [];
  for (const tok of tokens) {
    if (tok.type === 'rel') {
      rels.push(tok);
      parts.push([]);
    } else {
      parts[parts.length - 1].push(tok);
    }
  }
  return { parts, rels };
}

const OBJECTIVE_RE = /^(\s*)(maximize|maximise|maximum|max|minimize|minimise|minimum|min)\b\s*:?/i;
const SUBJECT_TO_RE = /^(\s*)(subject\s+to|such\s+that|s\.\s?t\.?|st(?=\s*:|\s+[A-Za-z0-9_.]|\s*$))\s*:?/i;
const INTEGER_RE = /^(\s*)(integers?|int|generals?|gen)\b\s*:?/i;
const BINARY_RE = /^(\s*)(binary|binaries|bin)\b\s*:?/i;
const FREE_PREFIX_RE = /^(\s*)free\b\s*:?/i;
const BOUNDS_RE = /^\s*bounds\s*:?\s*$/i;
const END_RE = /^\s*end\s*$/i;

function stripComment(line: string): string {
  const hash = line.indexOf('#');
  const slashes = line.indexOf('//');
  const cut = [hash, slashes].filter((i) => i >= 0);
  return cut.length ? line.slice(0, Math.min(...cut)) : line;
}

/** Parse LP text into a validated `LpModel`, or line/column errors. */
export function parseLp(text: string, options: LpParseOptions = {}): LpParseResult {
  const maxVariables = options.maxVariables ?? 30;
  const maxConstraints = options.maxConstraints ?? 60;
  const errors: LpParseIssue[] = [];
  const warnings: LpParseIssue[] = [];
  const order: string[] = [];
  const firstSeen = new Map<string, { line: number; column: number }>();
  const register = (name: string, line: number, column: number) => {
    if (!firstSeen.has(name)) {
      firstSeen.set(name, { line, column });
      order.push(name);
    }
  };
  const used = new Set<string>();

  let sense: Sense | null = null;
  let objectiveLine = 0;
  let objective: LinearExpr | null = null;
  const constraints: Array<LpConstraintInput & { coefficientsByName: Map<string, number>; line: number }> = [];
  const free = new Map<string, number>();
  const nonnegDeclared = new Map<string, number>();
  const integer = new Set<string>();

  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const lineNo = index + 1;
    const line = stripComment(lines[index]);
    if (!line.trim()) continue;
    if (END_RE.test(line)) break;
    if (BOUNDS_RE.test(line)) continue;

    try {
      const objectiveMatch = OBJECTIVE_RE.exec(line);
      if (objectiveMatch) {
        if (sense !== null) throw new LineError(`Only one objective is allowed (first one is on line ${objectiveLine})`, objectiveMatch[1].length + 1);
        sense = objectiveMatch[2].toLowerCase().startsWith('max') ? 'max' : 'min';
        objectiveLine = lineNo;
        let tokens = tokenize(line, objectiveMatch[0].length);
        if (tokens.length >= 3 && tokens[0].type === 'ident' && (tokens[1].type === ':' || (tokens[1].type === 'rel' && tokens[1].rel === '='))) {
          tokens = tokens.slice(2);
        }
        const rel = tokens.find((t) => t.type === 'rel');
        if (rel) throw new LineError('The objective cannot contain a relation; put constraints on their own lines', rel.col);
        const bad = tokens.find((t) => t.type === ',' || t.type === ':' || t.type === 'unknown');
        if (bad) throw new LineError(`Unexpected "${bad.text}"`, bad.col);
        objective = parseExpression(tokens, line.length + 1);
        objective.names.forEach((name) => {
          const tok = tokens.find((t) => t.type === 'ident' && t.text === name);
          register(name, lineNo, tok?.col ?? 1);
          used.add(name);
        });
        continue;
      }

      let start = 0;
      const subjectTo = SUBJECT_TO_RE.exec(line);
      if (subjectTo) {
        start = subjectTo[0].length;
        if (!line.slice(start).trim()) continue;
      }

      if (!subjectTo) {
        const binary = BINARY_RE.exec(line);
        const integerMatch = binary ? null : INTEGER_RE.exec(line);
        const freeMatch = FREE_PREFIX_RE.exec(line);
        const declaration = binary ?? integerMatch ?? freeMatch;
        if (declaration) {
          const tokens = tokenize(line, declaration[0].length);
          const names = identList(tokens);
          if (!names) {
            const bad = tokens.find((t) => t.type !== 'ident' && t.type !== ',');
            throw new LineError('Expected a list of variable names', bad?.col ?? declaration[0].length + 1);
          }
          names.forEach((name) => {
            const tok = tokens.find((t) => t.type === 'ident' && t.text === name);
            register(name, lineNo, tok?.col ?? 1);
            if (declaration === freeMatch) free.set(name, lineNo);
            else integer.add(name);
            if (declaration === binary) {
              const coefficientsByName = new Map([[name, 1]]);
              constraints.push({ name: `${name}_bin`, coefficients: [], coefficientsByName, op: '<=', rhs: 1, line: lineNo });
              used.add(name);
            }
          });
          continue;
        }
      }

      let tokens = tokenize(line, start);
      // Postfix "x, y free".
      const last = tokens[tokens.length - 1];
      if (last?.type === 'ident' && last.text.toLowerCase() === 'free' && tokens.length > 1) {
        const names = identList(tokens.slice(0, -1));
        if (names) {
          names.forEach((name) => {
            const tok = tokens.find((t) => t.type === 'ident' && t.text === name);
            register(name, lineNo, tok?.col ?? 1);
            free.set(name, lineNo);
          });
          continue;
        }
      }

      let name: string | undefined;
      if (tokens.length >= 2 && tokens[0].type === 'ident' && tokens[1].type === ':') {
        name = tokens[0].text;
        tokens = tokens.slice(2);
      }
      const bad = tokens.find((t) => t.type === 'unknown' || t.type === ':');
      if (bad) throw new LineError(`Unexpected "${bad.text}"`, bad.col);
      const { parts, rels } = splitOnRelations(tokens);
      if (rels.length === 0) {
        if (sense === null && constraints.length === 0) {
          throw new LineError('Start with an objective line such as "max 3x + 2y"', (tokens[0]?.col ?? 1));
        }
        throw new LineError('Expected a relation: <=, >= or =', tokens[0]?.col ?? 1);
      }
      if (rels.length > 2) throw new LineError('At most two relations per line (e.g. 0 <= x <= 4)', rels[2].col);
      const strict = rels.find((r) => r.rel === '<' || r.rel === '>');
      if (strict) throw new LineError(`Strict "${strict.text}" is not allowed in an LP; use "${strict.text}="`, strict.col);

      const statements = rels.length === 1
        ? [{ lhs: parts[0], rel: rels[0], rhs: parts[1], name }]
        : [
            { lhs: parts[0], rel: rels[0], rhs: parts[1], name: name ? `${name}_a` : undefined },
            { lhs: parts[1], rel: rels[1], rhs: parts[2], name: name ? `${name}_b` : undefined },
          ];

      for (const statement of statements) {
        const op = statement.rel.rel as ConstraintOp;
        const lhsList = identList(statement.lhs);
        const rhsList = identList(statement.rhs);
        // Comma lists: "x, y >= 0" (sign declaration) or "x, y <= 10" (one bound each).
        const hasComma = statement.lhs.some((t) => t.type === ',') || statement.rhs.some((t) => t.type === ',');
        const listSide = lhsList && (hasComma || statement.lhs.length === 1) ? 'lhs' : rhsList && (hasComma || statement.rhs.length === 1) ? 'rhs' : null;
        if (listSide) {
          const names = (listSide === 'lhs' ? lhsList : rhsList) as string[];
          const otherTokens = listSide === 'lhs' ? statement.rhs : statement.lhs;
          const other = parseExpression(otherTokens, statement.rel.col + 1);
          const otherIsConstant = other.coefficients.size === 0;
          const normalizedOp: ConstraintOp = listSide === 'lhs' ? op : op === '<=' ? '>=' : op === '>=' ? '<=' : '=';
          if (otherIsConstant) {
            const listTokens = listSide === 'lhs' ? statement.lhs : statement.rhs;
            names.forEach((varName) => {
              const tok = listTokens.find((t) => t.type === 'ident' && t.text === varName);
              register(varName, lineNo, tok?.col ?? 1);
            });
            if (normalizedOp === '>=' && other.constant === 0) {
              names.forEach((varName) => nonnegDeclared.set(varName, lineNo));
              continue;
            }
            if (names.length > 1 || hasComma) {
              names.forEach((varName) => {
                used.add(varName);
                constraints.push({
                  name: undefined,
                  coefficients: [],
                  coefficientsByName: new Map([[varName, 1]]),
                  op: normalizedOp,
                  rhs: other.constant,
                  line: lineNo,
                });
              });
              continue;
            }
          } else if (hasComma) {
            const comma = [...statement.lhs, ...statement.rhs].find((t) => t.type === ',') as Token;
            throw new LineError('A comma list can only be compared with a number (e.g. "x, y >= 0")', comma.col);
          }
        }
        const comma = [...statement.lhs, ...statement.rhs].find((t) => t.type === ',');
        if (comma) throw new LineError('Unexpected ","', comma.col);

        const lhs = parseExpression(statement.lhs, statement.rel.col);
        const rhs = parseExpression(statement.rhs, line.length + 1);
        const coefficientsByName = new Map<string, number>();
        const allTokens = [...statement.lhs, ...statement.rhs];
        for (const [varName, value] of lhs.coefficients) coefficientsByName.set(varName, (coefficientsByName.get(varName) ?? 0) + value);
        for (const [varName, value] of rhs.coefficients) coefficientsByName.set(varName, (coefficientsByName.get(varName) ?? 0) - value);
        if (coefficientsByName.size === 0) throw new LineError('This constraint has no variables', statement.rel.col);
        [...lhs.names, ...rhs.names].forEach((varName) => {
          const tok = allTokens.find((t) => t.type === 'ident' && t.text === varName);
          register(varName, lineNo, tok?.col ?? 1);
          used.add(varName);
        });
        constraints.push({
          name: statement.name,
          coefficients: [],
          coefficientsByName,
          op,
          rhs: rhs.constant - lhs.constant,
          line: lineNo,
        });
      }
    } catch (error) {
      if (error instanceof LineError) errors.push({ line: lineNo, column: error.col, message: error.message });
      else throw error;
    }
  }

  if (sense === null || objective === null) {
    errors.unshift({ line: 1, column: 1, message: 'Missing objective: start with a line such as "max 3x + 2y"' });
  }
  for (const [varName, freeLine] of free) {
    const nonnegLine = nonnegDeclared.get(varName);
    if (nonnegLine !== undefined) {
      errors.push({ line: Math.max(freeLine, nonnegLine), column: 1, message: `"${varName}" is declared both free and >= 0` });
    }
  }
  if (order.length > maxVariables) {
    errors.push({ line: 1, column: 1, message: `Too many variables (${order.length}); this tool allows at most ${maxVariables}` });
  }
  if (constraints.length > maxConstraints) {
    errors.push({ line: 1, column: 1, message: `Too many constraints (${constraints.length}); this tool allows at most ${maxConstraints}` });
  }
  const names = new Map<string, number>();
  constraints.forEach((c) => {
    if (!c.name) return;
    const previous = names.get(c.name);
    if (previous !== undefined) errors.push({ line: c.line, column: 1, message: `Constraint name "${c.name}" is already used on line ${previous}` });
    else names.set(c.name, c.line);
  });
  if (errors.length || sense === null || objective === null) {
    errors.sort((a, b) => a.line - b.line || a.column - b.column);
    return { ok: false, errors, warnings };
  }

  for (const varName of order) {
    if (!used.has(varName)) {
      const seen = firstSeen.get(varName) as { line: number; column: number };
      warnings.push({ line: seen.line, column: seen.column, message: `"${varName}" does not appear in the objective or any constraint` });
    }
  }
  const objectiveExpr = objective as LinearExpr;
  if (order.every((varName) => (objectiveExpr.coefficients.get(varName) ?? 0) === 0)) {
    warnings.push({ line: objectiveLine, column: 1, message: 'The objective is constant, so every feasible point is optimal' });
  }

  const model = createLpModel({
    sense,
    variables: order,
    objective: order.map((varName) => objectiveExpr.coefficients.get(varName) ?? 0),
    objectiveConstant: objectiveExpr.constant,
    constraints: constraints.map((c) => ({
      name: c.name,
      coefficients: order.map((varName) => c.coefficientsByName.get(varName) ?? 0),
      op: c.op,
      rhs: c.rhs,
    })),
    signs: order.map((varName): VariableSign => (free.has(varName) ? 'free' : 'nonneg')),
    integer: order.map((varName) => integer.has(varName)),
  });
  return { ok: true, model, warnings };
}
