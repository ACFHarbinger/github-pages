import type { DemoId, DemoLoader } from '../types';

/**
 * Lane 5 (operations research tools) demo loaders. Owned exclusively by that lane.
 *
 * Every entry MUST be a dynamic import so the demo is code-split. The imports go
 * through the `'use client'` trampoline in `optimization/loaders.ts` rather than
 * straight at the demo components: this registry is also imported by the `/lab`
 * server components, and a direct `import()` of a client component from the
 * server graph would put every demo into those pages' initial JS.
 */
const loaders = () => import('@/src/frameworks/react/components/optimization/loaders');

export const orLoaders: Partial<Record<DemoId, DemoLoader>> = {
  // unit routing-knap-sched
  'tsp-vrp': () => loaders().then((m) => m.loadTspVrp()),
  'knapsack-dp': () => loaders().then((m) => m.loadKnapsackDp()),
  'scheduling-gantt': () => loaders().then((m) => m.loadSchedulingGantt()),
  // unit lp-bnb-duality
  'simplex-2d': () => loaders().then((m) => m.loadSimplex2D()),
  'branch-and-bound': () => loaders().then((m) => m.loadBranchAndBound()),
  'duality-explorer': () => loaders().then((m) => m.loadDualityExplorer()),
  // Optional WASM demo: HiGHS is vendored under public/wasm/highs and fetched only after a click.
  'lp-solver-wasm': () => loaders().then((m) => m.loadLpSolverWasm()),
};
