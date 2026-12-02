/**
 * Deterministic 3D force-directed layout (Fruchterman-Reingold style).
 *
 * Fruchterman, T. M. J. and Reingold, E. M. (1991). "Graph drawing by
 * force-directed placement." Software: Practice and Experience 21(11),
 * 1129-1164. https://doi.org/10.1002/spe.4380211102
 *
 * Determinism: node and edge inputs are sorted by id before the simulation,
 * initial positions come from a seeded RNG, and the iteration count is fixed.
 * The same graph and seed therefore always produce the same positions, no
 * matter what order the caller passes nodes and edges in.
 *
 * Cost is O(n^2) per iteration (all-pairs repulsion). That is fine for the
 * few hundred nodes a site map has; larger graphs get fewer iterations.
 */

import { createRng } from './rng';
import type { Vec3 } from './vec3';

export interface LayoutNode {
  id: string;
}

export interface LayoutEdge {
  source: string;
  target: string;
  /** Spring strength multiplier (default 1). */
  weight?: number;
}

export interface ForceLayoutOptions {
  /** RNG seed for the initial placement (default 1). */
  seed?: number;
  /** Number of cooling steps. Default: 300, scaled down for graphs above 300 nodes. */
  iterations?: number;
  /** The result is centred and scaled to fit a ball of this radius (default 5). */
  radius?: number;
  /** Ideal edge length in internal units (default 1). Mostly affects the shape, since the result is rescaled. */
  linkDistance?: number;
  /** Repulsion multiplier (default 1). Higher values spread clusters apart. */
  repulsion?: number;
  /** Pull towards the origin that keeps disconnected components together (default 0.08). */
  gravity?: number;
  /** Optional node id pinned at the origin (for example the "core" topic). */
  anchor?: string;
}

export interface ForceLayoutResult {
  /** Node ids in the canonical (sorted) order used by the simulation. */
  ids: string[];
  /** Final position per node id, inside a ball of `radius`. */
  positions: Record<string, Vec3>;
  /** Iterations actually run. */
  iterations: number;
}

export const DEFAULT_LAYOUT_ITERATIONS = 300;

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Iteration count used when the caller does not pass one. */
export function defaultIterations(nodeCount: number): number {
  if (nodeCount <= 300) return DEFAULT_LAYOUT_ITERATIONS;
  return Math.max(60, Math.round(DEFAULT_LAYOUT_ITERATIONS * (300 / nodeCount) ** 2));
}

/**
 * Canonical undirected edge list: unknown endpoints and self-loops dropped,
 * duplicates merged (weights summed), sorted by endpoint ids.
 */
export function canonicalEdges(nodeIds: ReadonlySet<string>, edges: readonly LayoutEdge[]): Array<{ a: string; b: string; weight: number }> {
  const merged = new Map<string, { a: string; b: string; weight: number }>();
  for (const edge of edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target) || edge.source === edge.target) continue;
    const [a, b] = edge.source < edge.target ? [edge.source, edge.target] : [edge.target, edge.source];
    const key = `${a}\u0000${b}`;
    const weight = Number.isFinite(edge.weight) && (edge.weight as number) > 0 ? (edge.weight as number) : 1;
    const existing = merged.get(key);
    if (existing) existing.weight += weight;
    else merged.set(key, { a, b, weight });
  }
  return Array.from(merged.values()).sort((x, y) => compareStrings(x.a, y.a) || compareStrings(x.b, y.b));
}

export function forceLayout3d(nodes: readonly LayoutNode[], edges: readonly LayoutEdge[], options: ForceLayoutOptions = {}): ForceLayoutResult {
  const ids = Array.from(new Set(nodes.map((node) => node.id))).sort(compareStrings);
  const n = ids.length;
  const radius = options.radius ?? 5;
  if (n === 0) return { ids, positions: {}, iterations: 0 };
  if (n === 1) return { ids, positions: { [ids[0]]: [0, 0, 0] }, iterations: 0 };

  const index = new Map(ids.map((id, i) => [id, i] as const));
  const links = canonicalEdges(new Set(ids), edges).map((edge) => ({
    a: index.get(edge.a) as number,
    b: index.get(edge.b) as number,
    weight: edge.weight,
  }));

  const k = options.linkDistance ?? 1;
  const repulsion = options.repulsion ?? 1;
  const gravity = options.gravity ?? 0.08;
  const iterations = Math.max(0, Math.floor(options.iterations ?? defaultIterations(n)));
  const anchorIndex = options.anchor !== undefined ? index.get(options.anchor) : undefined;
  const rng = createRng(options.seed ?? 1);

  const spread = k * Math.cbrt(n);
  const pos = new Float64Array(n * 3);
  for (let i = 0; i < n; i += 1) {
    const [x, y, z] = rng.inBall();
    pos[i * 3] = x * spread;
    pos[i * 3 + 1] = y * spread;
    pos[i * 3 + 2] = z * spread;
  }
  if (anchorIndex !== undefined) pos.fill(0, anchorIndex * 3, anchorIndex * 3 + 3);

  const disp = new Float64Array(n * 3);
  const startTemperature = spread * 0.5;
  const minTemperature = startTemperature * 0.01;
  const k2 = k * k * repulsion;

  for (let iter = 0; iter < iterations; iter += 1) {
    disp.fill(0);

    // Repulsion between every pair.
    for (let i = 0; i < n; i += 1) {
      const ix = i * 3;
      for (let j = i + 1; j < n; j += 1) {
        const jx = j * 3;
        let dx = pos[ix] - pos[jx];
        let dy = pos[ix + 1] - pos[jx + 1];
        let dz = pos[ix + 2] - pos[jx + 2];
        let dist2 = dx * dx + dy * dy + dz * dz;
        if (dist2 < 1e-12) {
          // Coincident nodes: push apart along a deterministic direction.
          const angle = ((i * 7919 + j * 104729) % 360) * (Math.PI / 180);
          dx = Math.cos(angle) * 1e-3;
          dy = Math.sin(angle) * 1e-3;
          dz = 1e-3;
          dist2 = dx * dx + dy * dy + dz * dz;
        }
        const force = k2 / dist2; // (k^2 / d) / d: magnitude over distance, multiplied by the delta below
        disp[ix] += dx * force;
        disp[ix + 1] += dy * force;
        disp[ix + 2] += dz * force;
        disp[jx] -= dx * force;
        disp[jx + 1] -= dy * force;
        disp[jx + 2] -= dz * force;
      }
    }

    // Spring attraction along edges.
    for (const link of links) {
      const ax = link.a * 3;
      const bx = link.b * 3;
      const dx = pos[ax] - pos[bx];
      const dy = pos[ax + 1] - pos[bx + 1];
      const dz = pos[ax + 2] - pos[bx + 2];
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist < 1e-9) continue;
      const force = (dist / k) * link.weight; // (d^2 / k) / d
      disp[ax] -= dx * force;
      disp[ax + 1] -= dy * force;
      disp[ax + 2] -= dz * force;
      disp[bx] += dx * force;
      disp[bx + 1] += dy * force;
      disp[bx + 2] += dz * force;
    }

    // Gravity, then a displacement capped by the current temperature.
    const temperature = Math.max(minTemperature, startTemperature * (1 - iter / iterations));
    for (let i = 0; i < n; i += 1) {
      if (i === anchorIndex) continue;
      const ix = i * 3;
      disp[ix] -= gravity * pos[ix] * k;
      disp[ix + 1] -= gravity * pos[ix + 1] * k;
      disp[ix + 2] -= gravity * pos[ix + 2] * k;
      const len = Math.sqrt(disp[ix] * disp[ix] + disp[ix + 1] * disp[ix + 1] + disp[ix + 2] * disp[ix + 2]);
      if (len < 1e-12) continue;
      const step = Math.min(len, temperature) / len;
      pos[ix] += disp[ix] * step;
      pos[ix + 1] += disp[ix + 1] * step;
      pos[ix + 2] += disp[ix + 2] * step;
    }
  }

  // Centre (unless anchored) and fit inside the requested radius.
  if (anchorIndex === undefined) {
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let i = 0; i < n; i += 1) {
      cx += pos[i * 3];
      cy += pos[i * 3 + 1];
      cz += pos[i * 3 + 2];
    }
    cx /= n;
    cy /= n;
    cz /= n;
    for (let i = 0; i < n; i += 1) {
      pos[i * 3] -= cx;
      pos[i * 3 + 1] -= cy;
      pos[i * 3 + 2] -= cz;
    }
  }
  let maxRadius = 0;
  for (let i = 0; i < n; i += 1) {
    const r = Math.sqrt(pos[i * 3] ** 2 + pos[i * 3 + 1] ** 2 + pos[i * 3 + 2] ** 2);
    if (r > maxRadius) maxRadius = r;
  }
  const fit = maxRadius > 1e-9 ? radius / maxRadius : 1;

  const positions: Record<string, Vec3> = {};
  for (let i = 0; i < n; i += 1) {
    positions[ids[i]] = [pos[i * 3] * fit, pos[i * 3 + 1] * fit, pos[i * 3 + 2] * fit];
  }
  return { ids, positions, iterations };
}
