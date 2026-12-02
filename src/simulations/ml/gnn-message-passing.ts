/**
 * Message passing on small graphs, without learned weights (W = I, linear),
 * so what you see is the propagation operator alone: each layer replaces a
 * node's features with an aggregate over itself and its neighbours.
 *
 * Aggregators: mean, sum and element-wise max over N(i) ∪ {i}, and the GCN
 * propagation rule D^-1/2 (A + I) D^-1/2 H of Kipf & Welling (2017).
 * Repeating mean/GCN layers drives node features toward each other
 * ("over-smoothing", Li, Han & Wu 2018); `featureSpread` measures it.
 *
 * Pure and deterministic: no React, no DOM, no Math.random.
 */
import type { Mat, Vec } from './linalg';
import { createRng } from './rng';

export interface Graph {
  id: GraphKind;
  name: string;
  n: number;
  /** Undirected edges [a, b] with a < b, no duplicates or self-loops. */
  edges: [number, number][];
  /** Layout in the unit square, [x, y] per node. */
  positions: [number, number][];
  /** Optional human-readable node names. */
  labels?: string[];
  /** Optional group per node (e.g. the karate club split). */
  groups?: number[];
  groupNames?: string[];
}

export type GraphKind = 'path' | 'star' | 'grid' | 'karate';
export const GRAPH_KINDS: readonly GraphKind[] = ['path', 'star', 'grid', 'karate'];

export type Aggregation = 'mean' | 'sum' | 'max' | 'gcn';
export const AGGREGATIONS: readonly Aggregation[] = ['mean', 'sum', 'max', 'gcn'];

function normalizeEdges(n: number, edges: readonly (readonly [number, number])[]): [number, number][] {
  const seen = new Set<string>();
  const out: [number, number][] = [];
  for (const [u, v] of edges) {
    if (u === v || u < 0 || v < 0 || u >= n || v >= n) throw new RangeError(`invalid edge ${u}-${v}`);
    const a = Math.min(u, v);
    const b = Math.max(u, v);
    const key = `${a}-${b}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push([a, b]);
  }
  return out;
}

export function makePath(n = 6): Graph {
  const edges = Array.from({ length: n - 1 }, (_, i) => [i, i + 1] as [number, number]);
  const positions = Array.from({ length: n }, (_, i) => [0.06 + (0.88 * i) / Math.max(1, n - 1), i % 2 === 0 ? 0.42 : 0.58] as [number, number]);
  return { id: 'path', name: `Path (${n} nodes)`, n, edges: normalizeEdges(n, edges), positions };
}

export function makeStar(leaves = 7): Graph {
  const n = leaves + 1;
  const edges = Array.from({ length: leaves }, (_, i) => [0, i + 1] as [number, number]);
  const positions: [number, number][] = [[0.5, 0.5]];
  for (let i = 0; i < leaves; i += 1) {
    const a = (2 * Math.PI * i) / leaves - Math.PI / 2;
    positions.push([0.5 + 0.4 * Math.cos(a), 0.5 + 0.4 * Math.sin(a)]);
  }
  return { id: 'star', name: `Star (${leaves} leaves)`, n, edges: normalizeEdges(n, edges), positions };
}

export function makeGrid(rows = 4, cols = 5): Graph {
  const n = rows * cols;
  const edges: [number, number][] = [];
  const positions: [number, number][] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const i = r * cols + c;
      if (c + 1 < cols) edges.push([i, i + 1]);
      if (r + 1 < rows) edges.push([i, i + cols]);
      positions.push([0.08 + (0.84 * c) / Math.max(1, cols - 1), 0.08 + (0.84 * r) / Math.max(1, rows - 1)]);
    }
  }
  return { id: 'grid', name: `Grid (${rows}×${cols})`, n, edges: normalizeEdges(n, edges), positions };
}

/**
 * Zachary's karate club network: 34 members, 78 friendship ties.
 * W. W. Zachary (1977), "An Information Flow Model for Conflict and Fission
 * in Small Groups", Journal of Anthropological Research 33(4):452-473,
 * doi:10.1086/jar.33.4.3629752. Adjacency (0-indexed) transcribed from the
 * weighted matrix bundled with NetworkX (`karate_club_graph`, BSD-3-Clause),
 * verbatim. That matrix is not exactly symmetric (a few weights differ and the
 * 22-33 tie appears in only one triangle), so, like NetworkX, a tie exists
 * when either entry is non-zero. Only the presence of a tie is used here.
 */
export const KARATE_ADJACENCY: readonly string[] = [
  '0 4 5 3 3 3 3 2 2 0 2 3 2 3 0 0 0 2 0 2 0 2 0 0 0 0 0 0 0 0 0 2 0 0',
  '4 0 6 3 0 0 0 4 0 0 0 0 0 5 0 0 0 1 0 2 0 2 0 0 0 0 0 0 0 0 2 0 0 0',
  '5 6 0 3 0 0 0 4 5 1 0 0 0 3 0 0 0 0 0 0 0 0 0 0 0 0 0 2 2 0 0 0 3 0',
  '3 3 3 0 0 0 0 3 0 0 0 0 3 3 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0',
  '3 0 0 0 0 0 2 0 0 0 3 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0',
  '3 0 0 0 0 0 5 0 0 0 3 0 0 0 0 0 3 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0',
  '3 0 0 0 2 5 0 0 0 0 0 0 0 0 0 0 3 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0',
  '2 4 4 3 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0',
  '2 0 5 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 3 0 4 3',
  '0 0 1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2',
  '2 0 0 0 3 3 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0',
  '3 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0',
  '1 0 0 3 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0',
  '3 5 3 3 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 3',
  '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 3 2',
  '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 3 4',
  '0 0 0 0 0 3 3 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0',
  '2 1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0',
  '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 2',
  '2 2 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1',
  '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 3 1',
  '2 2 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0',
  '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2 0',
  '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 5 0 4 0 2 0 0 5 4',
  '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2 0 3 0 0 0 2 0 0',
  '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 5 2 0 0 0 0 0 0 7 0 0',
  '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 4 0 0 0 2',
  '0 0 2 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 4 3 0 0 0 0 0 0 0 0 4',
  '0 0 2 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2 0 2',
  '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 3 0 0 4 0 0 0 0 0 3 2',
  '0 2 0 0 0 0 0 0 3 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 3 3',
  '2 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2 7 0 0 2 0 0 0 4 4',
  '0 0 2 0 0 0 0 0 3 0 0 0 0 0 3 3 0 0 1 0 3 0 2 5 0 0 0 0 0 4 3 4 0 5',
  '0 0 0 0 0 0 0 0 4 2 0 0 0 3 2 4 0 0 2 1 1 0 3 4 0 0 2 4 2 2 3 4 5 0',
];

/** Members who joined the instructor's ("Mr. Hi") club after the split, per the NetworkX dataset; the rest joined the officer's. */
export const KARATE_MR_HI: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 16, 17, 19, 21];

/** Parse a whitespace-separated adjacency matrix into undirected edges [i, j], i < j (a tie if either entry is non-zero). */
export function edgesFromAdjacency(rows: readonly string[]): [number, number][] {
  const matrix = rows.map((row) => row.trim().split(/\s+/).map(Number));
  const edges: [number, number][] = [];
  matrix.forEach((row, i) => {
    row.forEach((w, j) => {
      if (j > i && (w !== 0 || (matrix[j]?.[i] ?? 0) !== 0)) edges.push([i, j]);
    });
  });
  return edges;
}

/**
 * Deterministic Fruchterman-Reingold layout in the unit square (seeded start,
 * linear cooling). Small graphs only: O(iterations * n^2).
 */
export function forceLayout(n: number, edges: readonly (readonly [number, number])[], { seed = 1, iterations = 300 } = {}): [number, number][] {
  if (n === 0) return [];
  const rng = createRng(seed);
  const pos = Array.from({ length: n }, () => [rng.uniform(0, 1), rng.uniform(0, 1)]);
  const k = Math.sqrt(1 / n);
  for (let it = 0; it < iterations; it += 1) {
    const t = 0.1 * (1 - it / iterations) + 0.002;
    const disp = pos.map(() => [0, 0]);
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        const dx = pos[i][0] - pos[j][0];
        const dy = pos[i][1] - pos[j][1];
        const d = Math.max(1e-4, Math.hypot(dx, dy));
        const f = (k * k) / d;
        disp[i][0] += (dx / d) * f;
        disp[i][1] += (dy / d) * f;
        disp[j][0] -= (dx / d) * f;
        disp[j][1] -= (dy / d) * f;
      }
    }
    for (const [a, b] of edges) {
      const dx = pos[a][0] - pos[b][0];
      const dy = pos[a][1] - pos[b][1];
      const d = Math.max(1e-4, Math.hypot(dx, dy));
      const f = (d * d) / k;
      disp[a][0] -= (dx / d) * f;
      disp[a][1] -= (dy / d) * f;
      disp[b][0] += (dx / d) * f;
      disp[b][1] += (dy / d) * f;
    }
    for (let i = 0; i < n; i += 1) {
      const d = Math.max(1e-9, Math.hypot(disp[i][0], disp[i][1]));
      const step = Math.min(d, t);
      pos[i][0] += (disp[i][0] / d) * step;
      pos[i][1] += (disp[i][1] / d) * step;
    }
  }
  // Fit into [0.06, 0.94]^2 keeping the aspect ratio.
  const xs = pos.map((p) => p[0]);
  const ys = pos.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const span = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY, 1e-9);
  const offX = (1 - (Math.max(...xs) - minX) / span) / 2;
  const offY = (1 - (Math.max(...ys) - minY) / span) / 2;
  return pos.map(([x, y]) => [0.06 + 0.88 * ((x - minX) / span + offX), 0.06 + 0.88 * ((y - minY) / span + offY)]);
}

let karateCache: Graph | null = null;

export function karateClub(): Graph {
  if (karateCache) return karateCache;
  const n = KARATE_ADJACENCY.length;
  const edges = normalizeEdges(n, edgesFromAdjacency(KARATE_ADJACENCY));
  const mrHi = new Set(KARATE_MR_HI);
  karateCache = {
    id: 'karate',
    name: "Zachary's karate club (34 members)",
    n,
    edges,
    positions: forceLayout(n, edges, { seed: 3, iterations: 300 }),
    labels: Array.from({ length: n }, (_, i) => `member ${i + 1}`),
    groups: Array.from({ length: n }, (_, i) => (mrHi.has(i) ? 0 : 1)),
    groupNames: ["Mr. Hi's club", "Officer's club"],
  };
  return karateCache;
}

export function makeGraph(kind: GraphKind): Graph {
  switch (kind) {
    case 'path':
      return makePath(6);
    case 'star':
      return makeStar(7);
    case 'grid':
      return makeGrid(4, 5);
    case 'karate':
      return karateClub();
    default:
      throw new RangeError(`unknown graph ${String(kind)}`);
  }
}

/** Sorted neighbour lists (without self-loops). */
export function neighbors(graph: Pick<Graph, 'n' | 'edges'>): number[][] {
  const out: number[][] = Array.from({ length: graph.n }, () => []);
  for (const [a, b] of graph.edges) {
    out[a].push(b);
    out[b].push(a);
  }
  return out.map((list) => list.sort((x, y) => x - y));
}

export function degrees(graph: Pick<Graph, 'n' | 'edges'>): number[] {
  return neighbors(graph).map((list) => list.length);
}

/** Seeded Gaussian node features, n x dim. */
export function initialFeatures(n: number, dim = 3, seed = 1): Mat {
  const rng = createRng(seed);
  return Array.from({ length: n }, () => Array.from({ length: dim }, () => rng.gaussian(0, 1)));
}

/** One message-passing layer (W = I, no nonlinearity) over N(i) ∪ {i}. */
export function messagePassingLayer(graph: Pick<Graph, 'n' | 'edges'>, features: Mat, aggregation: Aggregation): Mat {
  if (features.length !== graph.n) throw new RangeError(`features have ${features.length} rows, graph has ${graph.n} nodes`);
  const nbrs = neighbors(graph);
  const dim = features[0]?.length ?? 0;
  // Degrees with the self-loop, for GCN normalisation.
  const dHat = nbrs.map((list) => list.length + 1);
  return nbrs.map((list, i) => {
    const members = [i, ...list];
    const out: Vec = new Array<number>(dim).fill(aggregation === 'max' ? -Infinity : 0);
    for (const j of members) {
      const coeff = aggregation === 'gcn' ? 1 / Math.sqrt(dHat[i] * dHat[j]) : aggregation === 'mean' ? 1 / members.length : 1;
      for (let d = 0; d < dim; d += 1) {
        if (aggregation === 'max') out[d] = Math.max(out[d], features[j][d]);
        else out[d] += coeff * features[j][d];
      }
    }
    return out;
  });
}

/** Features after 0..layers layers: result[l] is H^(l). */
export function propagate(graph: Pick<Graph, 'n' | 'edges'>, features: Mat, aggregation: Aggregation, layers: number): Mat[] {
  const out: Mat[] = [features.map((row) => row.slice())];
  for (let l = 0; l < layers; l += 1) out.push(messagePassingLayer(graph, out[l], aggregation));
  return out;
}

/** Mean over feature dimensions of the variance across nodes. */
export function featureVariance(features: Mat): number {
  const n = features.length;
  const dim = features[0]?.length ?? 0;
  if (n === 0 || dim === 0) return NaN;
  let total = 0;
  for (let d = 0; d < dim; d += 1) {
    let mean = 0;
    for (const row of features) mean += row[d];
    mean /= n;
    let v = 0;
    for (const row of features) v += (row[d] - mean) ** 2;
    total += v / n;
  }
  return total / dim;
}

/**
 * Over-smoothing measure in [0, 1]: total variance across nodes of the
 * L2-normalised feature vectors (equals 1 - |mean unit vector|^2). It is
 * scale-free, so it also works when sum aggregation inflates magnitudes, and
 * it reaches 0 when every node's features point the same way.
 */
export function featureSpread(features: Mat): number {
  const n = features.length;
  if (n === 0) return NaN;
  const dim = features[0].length;
  const mean = new Array<number>(dim).fill(0);
  for (const row of features) {
    const norm = Math.hypot(...row);
    if (norm === 0) continue;
    for (let d = 0; d < dim; d += 1) mean[d] += row[d] / norm / n;
  }
  const zeroRows = features.filter((row) => Math.hypot(...row) === 0).length;
  const meanSq = mean.reduce((s, x) => s + x * x, 0);
  return Math.max(0, (n - zeroRows) / n - meanSq);
}
