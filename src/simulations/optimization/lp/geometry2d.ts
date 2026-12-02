/**
 * Geometry of two-variable LPs: half-planes, the feasible polygon, basic
 * solutions (pairwise line intersections), objective contours and a viewport.
 *
 * Coordinates: `x` is `model.variables[0]`, `y` is `model.variables[1]`.
 */

import type { LpModel } from './model';
import { solveLp } from './simplex';

export interface Point2 {
  x: number;
  y: number;
}

export interface Bounds2 {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export type HalfPlaneSource = { kind: 'constraint'; index: number } | { kind: 'sign'; variable: 0 | 1 };

/** The closed half-plane a·x + b·y <= c. */
export interface HalfPlane2 {
  a: number;
  b: number;
  c: number;
  /** Human label, e.g. `x + 3y ≤ 6` or `x ≥ 0`. */
  label: string;
  source: HalfPlaneSource;
  /** Half of an equality constraint (its partner has the opposite sign). */
  equality: boolean;
}

/** A boundary line a·x + b·y = c (one per constraint and sign restriction). */
export interface BoundaryLine2 {
  a: number;
  b: number;
  c: number;
  label: string;
  source: HalfPlaneSource;
}

export interface BasicSolution2 {
  point: Point2;
  /** Indices into `boundaryLines(model)` of the two lines that meet here. */
  lines: [number, number];
  feasible: boolean;
}

export interface FeasibleRegion2 {
  /** Polygon vertices in counter-clockwise order, clipped to `bounds`. Empty when infeasible within the view. */
  vertices: Point2[];
  /** The region (within bounds) has no interior: a segment or a point. */
  degenerate: boolean;
  /** The polygon touches the viewport edge somewhere, i.e. the region continues beyond the view. */
  clippedByView: boolean;
}

const GEOM_TOL = 1e-9;

export function assertTwoVariables(model: LpModel): void {
  if (model.variables.length !== 2) {
    throw new Error(`2D geometry needs exactly two variables; this model has ${model.variables.length}`);
  }
}

function fmt(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(3)));
}

function lineLabel(a: number, b: number, vars: readonly string[]): string {
  const term = (coef: number, name: string, first: boolean) => {
    if (coef === 0) return '';
    const abs = Math.abs(coef);
    const body = abs === 1 ? name : `${fmt(abs)}${name}`;
    if (first) return coef < 0 ? `−${body}` : body;
    return coef < 0 ? ` − ${body}` : ` + ${body}`;
  };
  const left = term(a, vars[0], true);
  const right = term(b, vars[1], left === '');
  return `${left}${right}` || '0';
}

/** One boundary line per constraint (in order), then `x = 0` / `y = 0` for nonnegative variables. */
export function boundaryLines(model: LpModel): BoundaryLine2[] {
  assertTwoVariables(model);
  const lines: BoundaryLine2[] = model.constraints.map((c, index) => {
    const op = c.op === '<=' ? '≤' : c.op === '>=' ? '≥' : '=';
    return {
      a: c.coefficients[0],
      b: c.coefficients[1],
      c: c.rhs,
      label: `${lineLabel(c.coefficients[0], c.coefficients[1], model.variables)} ${op} ${fmt(c.rhs).replace('-', '−')}`,
      source: { kind: 'constraint', index },
    };
  });
  ([0, 1] as const).forEach((variable) => {
    if (model.signs[variable] !== 'nonneg') return;
    lines.push({
      a: variable === 0 ? 1 : 0,
      b: variable === 1 ? 1 : 0,
      c: 0,
      label: `${model.variables[variable]} ≥ 0`,
      source: { kind: 'sign', variable },
    });
  });
  return lines;
}

/** Half-planes a·x + b·y <= c describing the feasible region (equalities give two). */
export function modelHalfPlanes(model: LpModel): HalfPlane2[] {
  assertTwoVariables(model);
  const lines = boundaryLines(model);
  const planes: HalfPlane2[] = [];
  lines.forEach((line) => {
    if (line.source.kind === 'sign') {
      planes.push({ a: -line.a, b: -line.b, c: 0, label: line.label, source: line.source, equality: false });
      return;
    }
    const op = model.constraints[line.source.index].op;
    if (op === '<=' || op === '=') planes.push({ a: line.a, b: line.b, c: line.c, label: line.label, source: line.source, equality: op === '=' });
    if (op === '>=' || op === '=') planes.push({ a: -line.a, b: -line.b, c: -line.c, label: line.label, source: line.source, equality: op === '=' });
  });
  return planes;
}

export function satisfiesHalfPlane(plane: Pick<HalfPlane2, 'a' | 'b' | 'c'>, p: Point2, tol = 1e-7): boolean {
  const scale = Math.max(1, Math.abs(plane.a), Math.abs(plane.b), Math.abs(plane.c));
  return plane.a * p.x + plane.b * p.y <= plane.c + tol * scale;
}

/** Is `p` feasible for the 2-variable model (all constraints and sign restrictions)? */
export function isFeasible2(model: LpModel, p: Point2, tol = 1e-7): boolean {
  return modelHalfPlanes(model).every((plane) => satisfiesHalfPlane(plane, p, tol));
}

export function boundsPolygon(bounds: Bounds2): Point2[] {
  return [
    { x: bounds.xMin, y: bounds.yMin },
    { x: bounds.xMax, y: bounds.yMin },
    { x: bounds.xMax, y: bounds.yMax },
    { x: bounds.xMin, y: bounds.yMax },
  ];
}

/** Sutherland-Hodgman: clip a convex polygon by one half-plane. */
export function clipPolygon(polygon: readonly Point2[], plane: Pick<HalfPlane2, 'a' | 'b' | 'c'>, tol = GEOM_TOL): Point2[] {
  if (polygon.length === 0) return [];
  const out: Point2[] = [];
  const value = (p: Point2) => plane.a * p.x + plane.b * p.y - plane.c;
  const scale = Math.max(1, Math.abs(plane.a), Math.abs(plane.b), Math.abs(plane.c));
  for (let i = 0; i < polygon.length; i += 1) {
    const current = polygon[i];
    const next = polygon[(i + 1) % polygon.length];
    const vc = value(current);
    const vn = value(next);
    const inC = vc <= tol * scale;
    const inN = vn <= tol * scale;
    if (inC) out.push(current);
    if (inC !== inN) {
      const t = vc / (vc - vn);
      out.push({ x: current.x + t * (next.x - current.x), y: current.y + t * (next.y - current.y) });
    }
  }
  return dedupePoints(out);
}

function dedupePoints(points: Point2[], tol = 1e-9): Point2[] {
  const out: Point2[] = [];
  for (const p of points) {
    const prev = out[out.length - 1];
    if (prev && Math.abs(prev.x - p.x) <= tol && Math.abs(prev.y - p.y) <= tol) continue;
    out.push(p);
  }
  if (out.length > 1) {
    const first = out[0];
    const last = out[out.length - 1];
    if (Math.abs(first.x - last.x) <= tol && Math.abs(first.y - last.y) <= tol) out.pop();
  }
  return out;
}

/** Signed area (positive for counter-clockwise). */
export function polygonArea(vertices: readonly Point2[]): number {
  let sum = 0;
  for (let i = 0; i < vertices.length; i += 1) {
    const p = vertices[i];
    const q = vertices[(i + 1) % vertices.length];
    sum += p.x * q.y - q.x * p.y;
  }
  return sum / 2;
}

export function polygonCentroid(vertices: readonly Point2[]): Point2 | null {
  if (vertices.length === 0) return null;
  const area = polygonArea(vertices);
  if (Math.abs(area) < 1e-12) {
    const sx = vertices.reduce((s, p) => s + p.x, 0);
    const sy = vertices.reduce((s, p) => s + p.y, 0);
    return { x: sx / vertices.length, y: sy / vertices.length };
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < vertices.length; i += 1) {
    const p = vertices[i];
    const q = vertices[(i + 1) % vertices.length];
    const cross = p.x * q.y - q.x * p.y;
    cx += (p.x + q.x) * cross;
    cy += (p.y + q.y) * cross;
  }
  return { x: cx / (6 * area), y: cy / (6 * area) };
}

/** The feasible region of a 2-variable model intersected with `bounds`. */
export function feasibleRegion(model: LpModel, bounds: Bounds2): FeasibleRegion2 {
  let polygon = boundsPolygon(bounds);
  for (const plane of modelHalfPlanes(model)) {
    polygon = clipPolygon(polygon, plane);
    if (polygon.length === 0) break;
  }
  if (polygon.length && polygonArea(polygon) < 0) polygon.reverse();
  const spanX = bounds.xMax - bounds.xMin;
  const spanY = bounds.yMax - bounds.yMin;
  const edgeTol = 1e-9 * Math.max(1, spanX, spanY);
  const onEdge = (p: Point2) =>
    Math.abs(p.x - bounds.xMin) <= edgeTol ||
    Math.abs(p.x - bounds.xMax) <= edgeTol ||
    Math.abs(p.y - bounds.yMin) <= edgeTol ||
    Math.abs(p.y - bounds.yMax) <= edgeTol;
  const planes = modelHalfPlanes(model);
  // A vertex on the view edge that no constraint line passes through means the region was cut by the view.
  const clippedByView = polygon.some((p) => onEdge(p) && !planes.some((plane) => {
    const scale = Math.max(1, Math.abs(plane.a), Math.abs(plane.b), Math.abs(plane.c));
    return Math.abs(plane.a * p.x + plane.b * p.y - plane.c) <= 1e-7 * scale;
  })) || hasEdgeAlongView(polygon, onEdge);
  const area = Math.abs(polygonArea(polygon));
  return {
    vertices: polygon,
    degenerate: polygon.length > 0 && area <= 1e-9 * Math.max(1, spanX * spanY),
    clippedByView,
  };
}

function hasEdgeAlongView(polygon: Point2[], onEdge: (p: Point2) => boolean): boolean {
  for (let i = 0; i < polygon.length; i += 1) {
    const p = polygon[i];
    const q = polygon[(i + 1) % polygon.length];
    const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
    if (polygon.length > 1 && onEdge(mid) && onEdge(p) && onEdge(q)) return true;
  }
  return false;
}

/** Intersection of two lines, or null when parallel. */
export function intersectLines(l1: Pick<BoundaryLine2, 'a' | 'b' | 'c'>, l2: Pick<BoundaryLine2, 'a' | 'b' | 'c'>): Point2 | null {
  const det = l1.a * l2.b - l2.a * l1.b;
  const scale = Math.max(1, Math.abs(l1.a), Math.abs(l1.b), Math.abs(l2.a), Math.abs(l2.b));
  if (Math.abs(det) <= 1e-12 * scale * scale) return null;
  return {
    x: (l1.c * l2.b - l2.c * l1.b) / det,
    y: (l1.a * l2.c - l2.a * l1.c) / det,
  };
}

/**
 * All basic solutions: intersections of every pair of boundary lines, with
 * feasibility. Feasible ones are the vertices of the feasible region (the
 * basic feasible solutions the simplex method walks between). Coincident
 * points are merged (the first pair is kept), which happens at degenerate
 * vertices where three or more lines meet.
 */
export function basicSolutions(model: LpModel): BasicSolution2[] {
  const lines = boundaryLines(model);
  const out: BasicSolution2[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    for (let j = i + 1; j < lines.length; j += 1) {
      const point = intersectLines(lines[i], lines[j]);
      if (!point) continue;
      const clean = { x: Math.abs(point.x) < 1e-12 ? 0 : point.x, y: Math.abs(point.y) < 1e-12 ? 0 : point.y };
      const duplicate = out.some((s) => Math.abs(s.point.x - clean.x) <= 1e-9 * Math.max(1, Math.abs(clean.x)) && Math.abs(s.point.y - clean.y) <= 1e-9 * Math.max(1, Math.abs(clean.y)));
      if (duplicate) continue;
      out.push({ point: clean, lines: [i, j], feasible: isFeasible2(model, clean) });
    }
  }
  return out;
}

/** Vertices of the feasible region (feasible basic solutions). */
export function feasibleVertices(model: LpModel): Point2[] {
  return basicSolutions(model)
    .filter((s) => s.feasible)
    .map((s) => s.point);
}

/** The part of the line a·x + b·y = c inside `bounds`, or null if it misses the view. */
export function clipLine(line: Pick<BoundaryLine2, 'a' | 'b' | 'c'>, bounds: Bounds2): [Point2, Point2] | null {
  const { a, b, c } = line;
  if (Math.abs(a) < 1e-15 && Math.abs(b) < 1e-15) return null;
  const candidates: Point2[] = [];
  if (Math.abs(b) > 1e-15) {
    for (const x of [bounds.xMin, bounds.xMax]) {
      const y = (c - a * x) / b;
      if (y >= bounds.yMin - 1e-9 && y <= bounds.yMax + 1e-9) candidates.push({ x, y });
    }
  }
  if (Math.abs(a) > 1e-15) {
    for (const y of [bounds.yMin, bounds.yMax]) {
      const x = (c - b * y) / a;
      if (x >= bounds.xMin - 1e-9 && x <= bounds.xMax + 1e-9) candidates.push({ x, y });
    }
  }
  if (candidates.length < 2) return null;
  let best: [Point2, Point2] = [candidates[0], candidates[1]];
  let bestDist = -1;
  for (let i = 0; i < candidates.length; i += 1) {
    for (let j = i + 1; j < candidates.length; j += 1) {
      const d = (candidates[i].x - candidates[j].x) ** 2 + (candidates[i].y - candidates[j].y) ** 2;
      if (d > bestDist) {
        bestDist = d;
        best = [candidates[i], candidates[j]];
      }
    }
  }
  return bestDist > 0 ? best : null;
}

/** Iso-objective line c1·x + c2·y = value, clipped to `bounds`. */
export function objectiveContour(objective: readonly number[], value: number, bounds: Bounds2): [Point2, Point2] | null {
  return clipLine({ a: objective[0], b: objective[1], c: value }, bounds);
}

/** Which axis directions the feasible region extends in without limit (four small LPs). */
export interface UnboundedDirections2 {
  xMin: boolean;
  xMax: boolean;
  yMin: boolean;
  yMax: boolean;
}

export function unboundedDirections(model: LpModel): UnboundedDirections2 {
  assertTwoVariables(model);
  const probe = (objective: [number, number]) =>
    solveLp({ ...model, sense: 'max', objective, objectiveConstant: 0 }).status === 'unbounded';
  return { xMax: probe([1, 0]), xMin: probe([-1, 0]), yMax: probe([0, 1]), yMin: probe([0, -1]) };
}

/** Exact boundedness test. Infeasible regions count as bounded. */
export function isRegionBounded(model: LpModel): boolean {
  const d = unboundedDirections(model);
  return !(d.xMin || d.xMax || d.yMin || d.yMax);
}

/**
 * A comfortable viewport: covers the origin and the feasible vertices (or
 * every basic solution when there are none), adds axis intercepts when the
 * region is unbounded or empty, pads each side, and leaves extra room on the
 * sides where the region is unbounded so the reader sees it continue.
 */
export function suggestBounds(model: LpModel, options: { padding?: number; minSpan?: number } = {}): Bounds2 {
  const padding = options.padding ?? 0.15;
  const minSpan = options.minSpan ?? 2;
  const solutions = basicSolutions(model);
  const feasible = solutions.filter((s) => s.feasible).map((s) => s.point);
  const points: Point2[] = [{ x: 0, y: 0 }, ...(feasible.length ? feasible : solutions.map((s) => s.point))];
  const open = unboundedDirections(model);
  if (feasible.length === 0 || open.xMin || open.xMax || open.yMin || open.yMax) {
    boundaryLines(model).forEach((line) => {
      if (line.source.kind !== 'constraint') return;
      if (Math.abs(line.a) > 1e-12) points.push({ x: line.c / line.a, y: 0 });
      if (Math.abs(line.b) > 1e-12) points.push({ x: 0, y: line.c / line.b });
    });
  }
  const finite = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) < 1e6 && Math.abs(p.y) < 1e6);
  let xMin = Math.min(...finite.map((p) => p.x));
  let xMax = Math.max(...finite.map((p) => p.x));
  let yMin = Math.min(...finite.map((p) => p.y));
  let yMax = Math.max(...finite.map((p) => p.y));
  const widen = (lo: number, hi: number): [number, number] => {
    const span = hi - lo;
    if (span >= minSpan) return [lo, hi];
    const extra = (minSpan - span) / 2;
    return [lo - extra, hi + extra];
  };
  [xMin, xMax] = widen(xMin, xMax);
  [yMin, yMax] = widen(yMin, yMax);
  const spanX = xMax - xMin;
  const spanY = yMax - yMin;
  if (open.xMax) xMax += 0.5 * spanX;
  if (open.xMin) xMin -= 0.5 * spanX;
  if (open.yMax) yMax += 0.5 * spanY;
  if (open.yMin) yMin -= 0.5 * spanY;
  return {
    xMin: xMin - padding * spanX,
    xMax: xMax + padding * spanX,
    yMin: yMin - padding * spanY,
    yMax: yMax + padding * spanY,
  };
}
