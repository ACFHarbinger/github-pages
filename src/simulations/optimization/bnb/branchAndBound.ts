/**
 * LP-based branch and bound for small integer programs, recorded as a trace
 * for the branch-and-bound demo.
 *
 * Each node is the root model plus the branching bounds on the path to it.
 * Processing a node solves its LP relaxation with the shared tableau simplex
 * and then:
 *   - prunes it as infeasible when the relaxation is infeasible,
 *   - prunes it by bound when the relaxation is no better than the incumbent,
 *   - records an integral solution (new incumbent if it improves),
 *   - otherwise branches on the most fractional integer variable
 *     (x <= floor(v) and x >= ceil(v)).
 *
 * Node selection: depth-first (down branch first), breadth-first, or best
 * bound (open node whose parent relaxation is best). Pure and deterministic:
 * ties are broken by node id.
 */

import { addVariableBound } from '../lp/model';
import type { LpModel } from '../lp/model';
import { solveLp } from '../lp/simplex';
import type { PivotRule } from '../lp/simplex';

export type BnbStrategy = 'dfs' | 'bfs' | 'best-bound';

export const BNB_STRATEGIES: readonly { id: BnbStrategy; label: string }[] = [
  { id: 'dfs', label: 'Depth-first' },
  { id: 'bfs', label: 'Breadth-first' },
  { id: 'best-bound', label: 'Best bound' },
];

/** Final verdict for a processed node. */
export type BnbNodeOutcome = 'branched' | 'pruned-infeasible' | 'pruned-bound' | 'integral' | 'unbounded';

export interface BnbBranch {
  variable: number;
  op: '<=' | '>=';
  value: number;
  /** e.g. `x ≤ 2`. */
  label: string;
}

export interface BnbNode {
  id: number;
  parent: number | null;
  depth: number;
  /** Bound added on the edge from the parent (null for the root). */
  branch: BnbBranch | null;
  /** Every branching bound from the root to this node. */
  path: BnbBranch[];
  /** Relaxation bound inherited from the parent (model sense), used by best-bound. */
  parentBound: number | null;
  /** Step at which the node was created (0 for the root). */
  createdAt: number;
  /** Step after which the node was processed (1-based), or null if never processed. */
  processedAt: number | null;
  outcome: BnbNodeOutcome | null;
  /** LP relaxation result (when processed). */
  lpStatus: 'optimal' | 'infeasible' | 'unbounded' | 'cycle' | 'iteration-limit' | null;
  lpX: number[] | null;
  lpObjective: number | null;
  /** Variable branched on (outcome `branched`). */
  branchVariable: number | null;
  /** Ids of the two children (outcome `branched`). */
  children: number[];
  /** This node's solution became the incumbent. */
  improvedIncumbent: boolean;
}

export interface BnbStep {
  /** 0 = before any node is processed; k = after processing k nodes. */
  index: number;
  /** Node processed in this step (null at step 0). */
  nodeId: number | null;
  /** Incumbent after this step. */
  incumbent: { x: number[]; objective: number; nodeId: number } | null;
  /**
   * Best possible value still reachable: the best of the incumbent and the
   * parent bounds of open nodes (model sense). null when nothing is known.
   */
  bestBound: number | null;
  /** Open (unprocessed) node ids after this step, in selection order. */
  open: number[];
  message: string;
}

export type BnbStatus = 'optimal' | 'infeasible' | 'unbounded' | 'node-limit';

export interface BnbResult {
  status: BnbStatus;
  strategy: BnbStrategy;
  nodes: BnbNode[];
  steps: BnbStep[];
  incumbent: { x: number[]; objective: number; nodeId: number } | null;
  /** Root relaxation value (null if the root LP is not optimal). */
  rootBound: number | null;
  message: string;
}

export interface BnbOptions {
  strategy?: BnbStrategy;
  /** Max nodes processed (default 200). */
  maxNodes?: number;
  /** Integrality tolerance (default 1e-6). */
  integralityTolerance?: number;
  rule?: PivotRule;
}

const fmt = (v: number) => {
  const r = Math.round(v * 1000) / 1000;
  return Object.is(r, -0) ? '0' : String(r);
};

/** Most fractional integer variable (fraction closest to 1/2), ties by lowest index; -1 if integral. */
export function mostFractionalVariable(model: LpModel, x: readonly number[], tol = 1e-6): number {
  let best = -1;
  let bestScore = -1;
  x.forEach((v, j) => {
    if (!model.integer[j]) return;
    const frac = v - Math.floor(v);
    if (frac <= tol || frac >= 1 - tol) return;
    const score = 0.5 - Math.abs(frac - 0.5);
    if (score > bestScore + 1e-12) {
      best = j;
      bestScore = score;
    }
  });
  return best;
}

/** Round near-integers (within tol) for integer variables so reported solutions are exact. */
function snap(model: LpModel, x: readonly number[], tol: number): number[] {
  return x.map((v, j) => (model.integer[j] && Math.abs(v - Math.round(v)) <= tol ? Math.round(v) : v));
}

/** Apply a node's branching path to the root model. */
export function nodeModel(root: LpModel, path: readonly BnbBranch[]): LpModel {
  return path.reduce((m, b) => addVariableBound(m, b.variable, b.op, b.value, b.label), root);
}

export function solveBranchAndBound(root: LpModel, options: BnbOptions = {}): BnbResult {
  const strategy = options.strategy ?? 'dfs';
  const maxNodes = options.maxNodes ?? 200;
  const tol = options.integralityTolerance ?? 1e-6;
  const sign = root.sense === 'max' ? 1 : -1;
  /** Larger is better in this internal score. */
  const score = (v: number) => sign * v;
  const better = (a: number, b: number) => score(a) > score(b) + 1e-9;

  const nodes: BnbNode[] = [];
  const steps: BnbStep[] = [];
  let open: number[] = [];
  let incumbent: BnbResult['incumbent'] = null;
  let rootBound: number | null = null;

  const makeNode = (parent: BnbNode | null, branch: BnbBranch | null, createdAt: number): BnbNode => {
    const node: BnbNode = {
      id: nodes.length,
      parent: parent ? parent.id : null,
      depth: parent ? parent.depth + 1 : 0,
      branch,
      path: parent && branch ? [...parent.path, branch] : [],
      parentBound: parent ? parent.lpObjective : null,
      createdAt,
      processedAt: null,
      outcome: null,
      lpStatus: null,
      lpX: null,
      lpObjective: null,
      branchVariable: null,
      children: [],
      improvedIncumbent: false,
    };
    nodes.push(node);
    return node;
  };

  const orderOpen = () => {
    if (strategy === 'best-bound') {
      open = [...open].sort((a, b) => {
        const ba = nodes[a].parentBound;
        const bb = nodes[b].parentBound;
        const sa = ba === null ? Infinity : score(ba);
        const sb = bb === null ? Infinity : score(bb);
        return sb - sa || a - b;
      });
    }
  };

  const bestBound = (): number | null => {
    let best: number | null = incumbent ? incumbent.objective : null;
    for (const id of open) {
      const b = nodes[id].parentBound ?? rootBound;
      if (b === null) return null;
      if (best === null || better(b, best)) best = b;
    }
    return best;
  };

  const rootNode = makeNode(null, null, 0);
  open.push(rootNode.id);
  steps.push({ index: 0, nodeId: null, incumbent: null, bestBound: null, open: [...open], message: 'Start: the root node is the LP relaxation of the integer program.' });

  let status: BnbStatus = 'optimal';
  let processed = 0;

  while (open.length) {
    if (processed >= maxNodes) {
      status = 'node-limit';
      break;
    }
    orderOpen();
    const id = strategy === 'dfs' ? open.pop()! : open.shift()!;
    const node = nodes[id];
    processed += 1;
    node.processedAt = processed;
    const lp = solveLp(nodeModel(root, node.path), { rule: options.rule });
    node.lpStatus = lp.status;
    const where = node.branch ? `Node ${node.id} (${node.path.map((b) => b.label).join(', ')})` : 'Root node';
    let message: string;
    if (lp.status === 'infeasible') {
      node.outcome = 'pruned-infeasible';
      message = `${where}: the relaxation is infeasible, so prune it.`;
    } else if (lp.status !== 'optimal' || lp.x === null || lp.objective === null) {
      node.outcome = 'unbounded';
      status = 'unbounded';
      message = `${where}: the relaxation is ${lp.status === 'unbounded' ? 'unbounded' : `not solved (${lp.status})`}, so the bound is useless; this tool stops here.`;
      steps.push({ index: steps.length, nodeId: id, incumbent, bestBound: null, open: [...open], message });
      break;
    } else {
      const x = snap(root, lp.x, tol);
      node.lpX = x;
      node.lpObjective = lp.objective;
      if (id === 0) rootBound = lp.objective;
      const lpText = `relaxation ${fmt(lp.objective)} at (${x.map(fmt).join(', ')})`;
      if (incumbent && !better(lp.objective, incumbent.objective)) {
        node.outcome = 'pruned-bound';
        message = `${where}: ${lpText} is no better than the incumbent ${fmt(incumbent.objective)}, so prune by bound.`;
      } else {
        const j = mostFractionalVariable(root, x, tol);
        if (j < 0) {
          node.outcome = 'integral';
          node.improvedIncumbent = true;
          incumbent = { x, objective: lp.objective, nodeId: id };
          message = `${where}: ${lpText} is integral, so it becomes the new incumbent.`;
        } else {
          node.outcome = 'branched';
          node.branchVariable = j;
          const v = x[j];
          const name = root.variables[j];
          const down: BnbBranch = { variable: j, op: '<=', value: Math.floor(v), label: `${name} ≤ ${Math.floor(v)}` };
          const up: BnbBranch = { variable: j, op: '>=', value: Math.ceil(v), label: `${name} ≥ ${Math.ceil(v)}` };
          const a = makeNode(node, down, processed);
          const b = makeNode(node, up, processed);
          node.children = [a.id, b.id];
          // DFS pops from the end: push up first so the down branch is explored first.
          if (strategy === 'dfs') open.push(b.id, a.id);
          else open.push(a.id, b.id);
          message = `${where}: ${lpText}; ${name} = ${fmt(v)} is the most fractional, so branch on ${down.label} and ${up.label}.`;
        }
      }
    }
    orderOpen();
    steps.push({ index: steps.length, nodeId: id, incumbent, bestBound: bestBound(), open: [...open], message });
  }

  let message: string;
  if (status === 'unbounded') message = 'A relaxation is unbounded; add bounds so every relaxation has an optimum.';
  else if (status === 'node-limit') message = `Stopped after ${maxNodes} nodes (node limit).`;
  else if (!incumbent) {
    status = 'infeasible';
    message = 'Every branch was pruned without an integral solution: the integer program is infeasible.';
  } else {
    message = `Optimal integer solution (${incumbent.x.map(fmt).join(', ')}) with objective ${fmt(incumbent.objective)} after ${processed} nodes.`;
  }
  const last = steps[steps.length - 1];
  if (last && status !== 'unbounded') steps[steps.length - 1] = { ...last, bestBound: incumbent ? incumbent.objective : last.bestBound, message: `${last.message} ${message}` };
  return { status, strategy, nodes, steps, incumbent, rootBound, message };
}

/** Status of a node as seen at playback step `step`. */
export type BnbNodeView = 'hidden' | 'open' | BnbNodeOutcome;

export function nodeStateAt(node: BnbNode, step: number): BnbNodeView {
  if (node.createdAt > step) return 'hidden';
  if (node.processedAt === null || node.processedAt > step) return 'open';
  return node.outcome ?? 'open';
}

/** Integer lattice points (x, y) in a box, for 2-variable IPs. */
export function latticePoints(xMin: number, xMax: number, yMin: number, yMax: number, limit = 2000): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let x = Math.ceil(xMin) || 0; x <= Math.floor(xMax); x += 1) {
    for (let y = Math.ceil(yMin) || 0; y <= Math.floor(yMax); y += 1) {
      out.push({ x, y });
      if (out.length >= limit) return out;
    }
  }
  return out;
}
