/**
 * TSP and capacitated VRP heuristics as step generators.
 *
 * Node 0 is the depot; nodes 1..n are customers. Every algorithm returns a
 * trace of `RoutingStep` snapshots so a UI can replay it. A route is a list of
 * customer node indices; it implicitly starts and (unless `open`) ends at the
 * depot. A TSP tour is a single route visiting every customer.
 *
 * Pure and deterministic: no React, no DOM; randomness only via `Rng`.
 */
import type { Rng } from '../rng';

export interface Point {
  x: number;
  y: number;
}

export interface Customer extends Point {
  /** Integer demand (CVRP); ignored by TSP. */
  demand: number;
}

export interface RoutingInstance {
  depot: Point;
  customers: Customer[];
  /** Vehicle capacity (CVRP). */
  capacity: number;
}

export type RoutingPhase = 'construct' | 'improve' | 'done';

export interface RoutingStep {
  routes: number[][];
  /** True while a construction path has not yet returned to the depot. */
  open: boolean;
  /** Total length of what is drawn (open paths do not include the return leg). */
  length: number;
  phase: RoutingPhase;
  /** Algorithm that produced this step. */
  algorithm: string;
  message: string;
  /** Nodes touched by this step's move (for highlighting). */
  highlight: number[];
}

export interface RoutingTrace {
  steps: RoutingStep[];
  /** Error message when the instance cannot be solved (empty steps). */
  error: string | null;
}

export const ROUTING_LIMITS = { maxCustomers: 40, minCustomers: 3 } as const;

const EPS = 1e-9;

/** Node coordinates with the depot at index 0. */
export function nodesOf(instance: RoutingInstance): Point[] {
  return [instance.depot, ...instance.customers];
}

export function distanceMatrix(points: readonly Point[]): number[][] {
  return points.map((a) => points.map((b) => Math.hypot(a.x - b.x, a.y - b.y)));
}

/** Length of a closed tour given as nodes [0, c1, c2, ...] (returns to tour[0]). */
export function closedLength(dist: number[][], tour: readonly number[]): number {
  let s = 0;
  for (let k = 0; k < tour.length; k += 1) s += dist[tour[k]][tour[(k + 1) % tour.length]];
  return s;
}

/** Length of a route of customers through the depot (closed unless `open`). */
export function routeLength(dist: number[][], route: readonly number[], open = false): number {
  if (route.length === 0) return 0;
  let s = dist[0][route[0]];
  for (let k = 1; k < route.length; k += 1) s += dist[route[k - 1]][route[k]];
  if (!open) s += dist[route[route.length - 1]][0];
  return s;
}

export function totalLength(dist: number[][], routes: readonly number[][], open = false): number {
  return routes.reduce((s, r) => s + routeLength(dist, r, open), 0);
}

export function routeLoad(instance: RoutingInstance, route: readonly number[]): number {
  return route.reduce((s, node) => s + instance.customers[node - 1].demand, 0);
}

function snapshot(dist: number[][], routes: number[][], phase: RoutingPhase, algorithm: string, message: string, highlight: number[] = [], open = false): RoutingStep {
  const copy = routes.map((r) => r.slice());
  return { routes: copy, open, length: totalLength(dist, copy, open), phase, algorithm, message, highlight };
}

function checkSize(instance: RoutingInstance): string | null {
  const n = instance.customers.length;
  if (n < ROUTING_LIMITS.minCustomers) return `Add at least ${ROUTING_LIMITS.minCustomers} customers.`;
  if (n > ROUTING_LIMITS.maxCustomers) return `Use at most ${ROUTING_LIMITS.maxCustomers} customers.`;
  return null;
}

// ---------------------------------------------------------------- TSP: construction

/** Nearest neighbour from the depot: repeatedly go to the closest unvisited customer. */
export function nearestNeighbourTrace(dist: number[][]): RoutingStep[] {
  const n = dist.length - 1;
  const visited = new Array<boolean>(n + 1).fill(false);
  visited[0] = true;
  const path: number[] = [];
  const steps: RoutingStep[] = [snapshot(dist, [path], 'construct', 'Nearest neighbour', 'Start at the depot.', [0], true)];
  let current = 0;
  for (let k = 0; k < n; k += 1) {
    let best = -1;
    for (let j = 1; j <= n; j += 1) if (!visited[j] && (best < 0 || dist[current][j] < dist[current][best] - EPS)) best = j;
    visited[best] = true;
    path.push(best);
    steps.push(snapshot(dist, [path], 'construct', 'Nearest neighbour', `Go to the nearest unvisited customer, ${best}.`, [current, best], true));
    current = best;
  }
  steps.push(snapshot(dist, [path], 'construct', 'Nearest neighbour', 'All customers visited; return to the depot.', [current, 0]));
  return steps;
}

/**
 * Cheapest insertion: start with depot + nearest customer, then repeatedly
 * insert the customer (at the position) that increases the tour length least.
 */
export function cheapestInsertionTrace(dist: number[][]): RoutingStep[] {
  const n = dist.length - 1;
  const inTour = new Array<boolean>(n + 1).fill(false);
  let first = 1;
  for (let j = 2; j <= n; j += 1) if (dist[0][j] < dist[0][first] - EPS) first = j;
  const tour = [first];
  inTour[first] = true;
  const steps: RoutingStep[] = [snapshot(dist, [tour], 'construct', 'Cheapest insertion', `Start with the depot and the nearest customer, ${first}.`, [0, first])];
  while (tour.length < n) {
    let bestNode = -1;
    let bestPos = 0;
    let bestCost = Infinity;
    const cycle = [0, ...tour];
    for (let j = 1; j <= n; j += 1) {
      if (inTour[j]) continue;
      for (let p = 0; p < cycle.length; p += 1) {
        const a = cycle[p];
        const b = cycle[(p + 1) % cycle.length];
        const cost = dist[a][j] + dist[j][b] - dist[a][b];
        if (cost < bestCost - EPS) {
          bestCost = cost;
          bestNode = j;
          bestPos = p;
        }
      }
    }
    tour.splice(bestPos, 0, bestNode);
    inTour[bestNode] = true;
    steps.push(
      snapshot(dist, [tour], 'construct', 'Cheapest insertion', `Insert customer ${bestNode} where it adds the least length (+${bestCost.toFixed(1)}).`, [bestNode]),
    );
  }
  return steps;
}

// ---------------------------------------------------------------- local search on one closed route

const asCycle = (route: readonly number[]) => [0, ...route];
const fromCycle = (cycle: readonly number[]) => cycle.slice(1);

/**
 * 2-opt on one route (through the depot): reverse a segment whenever that
 * shortens the route, first improvement, until no improving move remains.
 * Lengths are non-increasing by construction.
 */
export function twoOptRoute(dist: number[][], route: readonly number[], onImprove?: (route: number[], move: { a: number; b: number; gain: number }) => void, maxMoves = 500): number[] {
  const t = asCycle(route);
  const m = t.length;
  let moves = 0;
  let improved = true;
  while (improved && moves < maxMoves) {
    improved = false;
    for (let i = 1; i < m - 1 && moves < maxMoves; i += 1) {
      for (let j = i + 1; j < m && moves < maxMoves; j += 1) {
        const a = t[i - 1];
        const b = t[i];
        const c = t[j];
        const d = t[(j + 1) % m];
        const gain = dist[a][b] + dist[c][d] - dist[a][c] - dist[b][d];
        if (gain > 1e-7) {
          for (let lo = i, hi = j; lo < hi; lo += 1, hi -= 1) [t[lo], t[hi]] = [t[hi], t[lo]];
          moves += 1;
          improved = true;
          onImprove?.(fromCycle(t), { a: b, b: c, gain });
        }
      }
    }
  }
  return fromCycle(t);
}

/**
 * Or-opt on one route: move a chain of 1-3 consecutive customers to another
 * position whenever that shortens the route (first improvement).
 */
export function orOptRoute(dist: number[][], route: readonly number[], onImprove?: (route: number[], move: { nodes: number[]; gain: number }) => void, maxMoves = 500): number[] {
  let current = route.slice();
  let currentLength = routeLength(dist, current);
  let moves = 0;
  let improved = true;
  while (improved && moves < maxMoves) {
    improved = false;
    search: for (let len = 1; len <= 3; len += 1) {
      for (let i = 0; i + len <= current.length; i += 1) {
        const chain = current.slice(i, i + len);
        const rest = [...current.slice(0, i), ...current.slice(i + len)];
        for (let p = 0; p <= rest.length; p += 1) {
          if (p === i) continue;
          const candidate = [...rest.slice(0, p), ...chain, ...rest.slice(p)];
          const l = routeLength(dist, candidate);
          if (l < currentLength - 1e-7) {
            const gain = currentLength - l;
            current = candidate;
            currentLength = l;
            moves += 1;
            improved = true;
            onImprove?.(current.slice(), { nodes: chain, gain });
            break search;
          }
        }
      }
    }
  }
  return current;
}

// ---------------------------------------------------------------- TSP: improvement traces

export function twoOptTrace(dist: number[][], route: readonly number[]): RoutingStep[] {
  const steps: RoutingStep[] = [];
  const final = twoOptRoute(dist, route, (r, mv) => {
    steps.push(snapshot(dist, [r], 'improve', '2-opt', `Reverse the path between ${mv.a} and ${mv.b} (−${mv.gain.toFixed(1)}).`, [mv.a, mv.b]));
  });
  steps.push(snapshot(dist, [final], 'improve', '2-opt', steps.length ? 'No improving 2-opt move is left: the tour is 2-optimal.' : 'The tour is already 2-optimal.'));
  return steps;
}

export function orOptTrace(dist: number[][], route: readonly number[]): RoutingStep[] {
  const steps: RoutingStep[] = [];
  const final = orOptRoute(dist, route, (r, mv) => {
    steps.push(snapshot(dist, [r], 'improve', 'Or-opt', `Move chain ${mv.nodes.join('-')} to a better position (−${mv.gain.toFixed(1)}).`, mv.nodes));
  });
  steps.push(snapshot(dist, [final], 'improve', 'Or-opt', steps.length ? 'No improving chain move is left.' : 'No chain move improves the tour.'));
  return steps;
}

export interface AnnealingOptions {
  iterations?: number;
  /** Starting temperature as a multiple of the mean edge length (default 1). */
  startTemperature?: number;
  /** Geometric cooling factor per iteration (default chosen to reach ~0.1% of start). */
  cooling?: number;
  /** Max snapshots kept (default 300). */
  maxSteps?: number;
}

/**
 * Simulated annealing with random 2-opt moves and the Metropolis acceptance
 * rule. Records new best tours and periodic snapshots (bounded), and ends on
 * the best tour found.
 */
export function annealingTrace(dist: number[][], route: readonly number[], rng: Rng, options: AnnealingOptions = {}): RoutingStep[] {
  const iterations = options.iterations ?? 4000;
  const maxSteps = options.maxSteps ?? 300;
  const t = asCycle(route);
  const m = t.length;
  let length = closedLength(dist, t);
  let temperature = (options.startTemperature ?? 1) * (length / m);
  const cooling = options.cooling ?? Math.pow(1e-3, 1 / iterations);
  let best = t.slice();
  let bestLength = length;
  const steps: RoutingStep[] = [];
  const every = Math.max(1, Math.ceil(iterations / Math.max(1, maxSteps / 2)));
  if (m < 4) return [snapshot(dist, [fromCycle(t)], 'improve', 'Simulated annealing', 'Too few customers to anneal.')];
  for (let it = 1; it <= iterations; it += 1) {
    const i = rng.int(1, m - 2);
    const j = rng.int(i + 1, m - 1);
    const a = t[i - 1];
    const b = t[i];
    const c = t[j];
    const d = t[(j + 1) % m];
    const delta = dist[a][c] + dist[b][d] - dist[a][b] - dist[c][d];
    if (delta < 0 || rng.next() < Math.exp(-delta / Math.max(temperature, 1e-12))) {
      for (let lo = i, hi = j; lo < hi; lo += 1, hi -= 1) [t[lo], t[hi]] = [t[hi], t[lo]];
      length += delta;
      if (length < bestLength - 1e-7 && steps.length < maxSteps) {
        best = t.slice();
        bestLength = length;
        steps.push(snapshot(dist, [fromCycle(t)], 'improve', 'Simulated annealing', `Iteration ${it}: new best tour (temperature ${temperature.toFixed(2)}).`, [b, c]));
      } else if (length < bestLength - 1e-7) {
        best = t.slice();
        bestLength = length;
      }
    }
    if (it % every === 0 && steps.length < maxSteps) {
      steps.push(snapshot(dist, [fromCycle(t)], 'improve', 'Simulated annealing', `Iteration ${it}: current tour (temperature ${temperature.toFixed(2)}).`));
    }
    temperature *= cooling;
  }
  steps.push(snapshot(dist, [fromCycle(best)], 'improve', 'Simulated annealing', 'Cooling finished: keep the best tour seen.'));
  return steps;
}

// ---------------------------------------------------------------- CVRP

function checkDemands(instance: RoutingInstance): string | null {
  if (!(instance.capacity > 0)) return 'Vehicle capacity must be positive.';
  const k = instance.customers.findIndex((c) => !(c.demand >= 0) || c.demand > instance.capacity);
  if (k >= 0) return `Customer ${k + 1} needs ${instance.customers[k].demand}, more than the vehicle capacity ${instance.capacity}.`;
  return null;
}

/**
 * Clarke-Wright savings (parallel version): start with one route per
 * customer, then merge route ends in decreasing order of the saving
 * s(i,j) = d(0,i) + d(0,j) - d(i,j), whenever the merged load fits.
 */
export function clarkeWrightTrace(instance: RoutingInstance, dist: number[][]): RoutingStep[] {
  const n = instance.customers.length;
  let routes: number[][] = Array.from({ length: n }, (_, k) => [k + 1]);
  const steps: RoutingStep[] = [snapshot(dist, routes, 'construct', 'Savings', 'Start with one out-and-back route per customer.')];
  const savings: Array<{ i: number; j: number; s: number }> = [];
  for (let i = 1; i <= n; i += 1) for (let j = i + 1; j <= n; j += 1) savings.push({ i, j, s: dist[0][i] + dist[0][j] - dist[i][j] });
  savings.sort((p, q) => q.s - p.s || p.i - q.i || p.j - q.j);
  const load = (r: number[]) => routeLoad(instance, r);
  for (const { i, j, s } of savings) {
    if (s <= EPS) break;
    const ri = routes.findIndex((r) => r[0] === i || r[r.length - 1] === i);
    const rj = routes.findIndex((r) => r[0] === j || r[r.length - 1] === j);
    if (ri < 0 || rj < 0 || ri === rj) continue;
    if (load(routes[ri]) + load(routes[rj]) > instance.capacity + EPS) continue;
    // Orient so that route A ends with i and route B starts with j.
    let a = routes[ri].slice();
    let b = routes[rj].slice();
    if (a[a.length - 1] !== i) a = a.reverse();
    if (b[0] !== j) b = b.reverse();
    const merged = [...a, ...b];
    routes = routes.filter((_, k) => k !== ri && k !== rj);
    routes.push(merged);
    steps.push(snapshot(dist, routes, 'construct', 'Savings', `Join ${i} and ${j} (saving ${s.toFixed(1)}, load ${load(merged)}/${instance.capacity}).`, [i, j]));
  }
  return steps;
}

/**
 * Sweep: sort customers by polar angle around the depot and fill vehicles in
 * that order, starting a new route whenever the next customer does not fit.
 */
export function sweepTrace(instance: RoutingInstance, dist: number[][]): RoutingStep[] {
  const { depot, customers, capacity } = instance;
  const order = customers
    .map((c, k) => ({ node: k + 1, angle: Math.atan2(c.y - depot.y, c.x - depot.x) }))
    .sort((p, q) => p.angle - q.angle || p.node - q.node)
    .map((p) => p.node);
  const routes: number[][] = [[]];
  let load = 0;
  const steps: RoutingStep[] = [snapshot(dist, [], 'construct', 'Sweep', 'Sort customers by angle around the depot.')];
  for (const node of order) {
    const demand = customers[node - 1].demand;
    let message: string;
    if (load + demand > capacity + EPS) {
      routes.push([node]);
      load = demand;
      message = `Customer ${node} does not fit: start vehicle ${routes.length}.`;
    } else {
      routes[routes.length - 1].push(node);
      load += demand;
      message = `Add customer ${node} to vehicle ${routes.length} (load ${load}/${capacity}).`;
    }
    steps.push(snapshot(dist, routes, 'construct', 'Sweep', message, [node]));
  }
  return steps;
}

/** 2-opt applied to each route in turn; never changes which customers a vehicle serves. */
export function routesTwoOptTrace(dist: number[][], start: readonly number[][]): RoutingStep[] {
  const routes = start.map((r) => r.slice());
  const steps: RoutingStep[] = [];
  routes.forEach((route, k) => {
    routes[k] = twoOptRoute(dist, route, (r, mv) => {
      routes[k] = r;
      steps.push(snapshot(dist, routes, 'improve', '2-opt per route', `Vehicle ${k + 1}: reverse between ${mv.a} and ${mv.b} (−${mv.gain.toFixed(1)}).`, [mv.a, mv.b]));
    });
  });
  steps.push(snapshot(dist, routes, 'done', '2-opt per route', steps.length ? 'Every route is now 2-optimal.' : 'Every route was already 2-optimal.'));
  return steps;
}

// ---------------------------------------------------------------- pipelines

export type TspConstruction = 'nearest' | 'insertion';
export type TspImprovement = 'none' | '2opt' | 'oropt' | '2opt+oropt' | 'anneal';
export type VrpConstruction = 'savings' | 'sweep';

function finalRoute(steps: RoutingStep[]): number[] {
  return steps[steps.length - 1].routes[0] ?? [];
}

/** Construction followed by optional improvement, as one trace. */
export function solveTsp(instance: RoutingInstance, construction: TspConstruction, improvement: TspImprovement, rng: Rng): RoutingTrace {
  const sizeError = checkSize(instance);
  if (sizeError) return { steps: [], error: sizeError };
  const dist = distanceMatrix(nodesOf(instance));
  const steps = construction === 'nearest' ? nearestNeighbourTrace(dist) : cheapestInsertionTrace(dist);
  let route = finalRoute(steps);
  const append = (more: RoutingStep[]) => {
    steps.push(...more);
    route = finalRoute(steps);
  };
  if (improvement === '2opt' || improvement === '2opt+oropt') append(twoOptTrace(dist, route));
  if (improvement === 'oropt' || improvement === '2opt+oropt') append(orOptTrace(dist, route));
  if (improvement === 'anneal') append(annealingTrace(dist, route, rng));
  const last = steps[steps.length - 1];
  steps[steps.length - 1] = { ...last, phase: 'done' };
  return { steps, error: null };
}

export function solveCvrp(instance: RoutingInstance, construction: VrpConstruction, improve: boolean): RoutingTrace {
  const sizeError = checkSize(instance) ?? checkDemands(instance);
  if (sizeError) return { steps: [], error: sizeError };
  const dist = distanceMatrix(nodesOf(instance));
  const steps = construction === 'savings' ? clarkeWrightTrace(instance, dist) : sweepTrace(instance, dist);
  if (improve) steps.push(...routesTwoOptTrace(dist, steps[steps.length - 1].routes));
  const last = steps[steps.length - 1];
  steps[steps.length - 1] = { ...last, phase: 'done' };
  return { steps, error: null };
}

// ---------------------------------------------------------------- instances

export type InstanceKind = 'uniform' | 'clustered';

/** Seeded instance on a 100 x 100 square with the depot at the centre. */
export function randomRoutingInstance(rng: Rng, n = 14, kind: InstanceKind = 'uniform', capacity = 30): RoutingInstance {
  const clamp = (v: number) => Math.max(2, Math.min(98, v));
  const centres = Array.from({ length: 3 }, () => ({ x: rng.float(15, 85), y: rng.float(15, 85) }));
  const customers: Customer[] = Array.from({ length: n }, () => {
    let p: Point;
    if (kind === 'clustered') {
      const c = rng.pick(centres);
      p = { x: clamp(rng.normal(c.x, 8)), y: clamp(rng.normal(c.y, 8)) };
    } else {
      p = { x: rng.float(2, 98), y: rng.float(2, 98) };
    }
    return { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, demand: rng.int(1, 9) };
  });
  return { depot: { x: 50, y: 50 }, customers, capacity };
}
