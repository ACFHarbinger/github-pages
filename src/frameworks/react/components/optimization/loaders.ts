'use client';

/**
 * Client-side trampoline for the OR demo loaders.
 *
 * `src/demos/registry/or.ts` is imported by server components (`/lab`, `/lab/[id]`).
 * Next's client-entry pass follows `import()` from the server graph into every
 * `'use client'` module it reaches and adds those modules to the page's initial
 * JS, so pointing the registry straight at the demo components pulled all seven
 * demos (~170 kB) into `/lab`'s first load. Making this small module the
 * client boundary stops that walk here: the server only sees a client reference,
 * and the `import()` calls below become real async chunks in the browser.
 */
export const loadTspVrp = () => import('./routing/TspVrpDemo');
export const loadKnapsackDp = () => import('./knapsack/KnapsackDpDemo');
export const loadSchedulingGantt = () => import('./scheduling/SchedulingGanttDemo');
export const loadSimplex2D = () => import('./simplex/Simplex2DDemo');
export const loadBranchAndBound = () => import('./bnb/BranchAndBoundDemo');
export const loadDualityExplorer = () => import('./duality/DualityExplorerDemo');
export const loadLpSolverWasm = () => import('./wasm/LpSolverWasmDemo');
