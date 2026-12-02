/**
 * Named LP / IP text presets shared by the simplex, branch-and-bound, duality
 * and WASM-solver demos. Every preset parses with `parseLp`; tests check the
 * stated outcome so the copy shown next to a preset is never wrong.
 *
 * Numbers are textbook-style toy instances (illustrative, not data). Where a
 * preset follows a well-known textbook example, `source` says which.
 */

export type LpPresetOutcome = 'optimal' | 'unbounded' | 'infeasible';

export interface LpPreset {
  /** Stable id, usable as the `preset` demo prop. */
  id: string;
  /** Short menu label. */
  label: string;
  /** One sentence on what the preset shows. */
  description: string;
  /** Model text in the `parseLp` format. */
  text: string;
  /** Expected LP-relaxation outcome (integrality ignored). */
  outcome: LpPresetOutcome;
  /** Optimal LP-relaxation value when `outcome` is `optimal`. */
  optimum?: number;
  /** Optimal integer value for presets with `int` variables. */
  integerOptimum?: number;
  /** Citation when the instance follows a published textbook example. */
  source?: { title: string; url: string };
}

const HILLIER_LIEBERMAN = {
  title: 'Hillier & Lieberman, Introduction to Operations Research (McGraw-Hill), Wyndor Glass Co. example',
  url: 'https://www.mheducation.com/highered/product/introduction-operations-research-hillier-lieberman/M9781259872990.html',
};

/** Two-variable LPs for the 2D simplex and duality demos. */
export const LP_PRESETS_2D: readonly LpPreset[] = [
  {
    id: 'canonical',
    label: 'Two resources',
    description: 'Two resource limits; the optimum sits on a single vertex.',
    text: 'max 3x + 2y\ns.t. x + y <= 4\n     x + 3y <= 6\nx, y >= 0',
    outcome: 'optimal',
    optimum: 12,
  },
  {
    id: 'wyndor',
    label: 'Wyndor Glass',
    description: 'The classic three-constraint product-mix example; the simplex walks two edges.',
    text: 'max 3x1 + 5x2\ns.t. plant1: x1 <= 4\n     plant2: 2x2 <= 12\n     plant3: 3x1 + 2x2 <= 18\nx1, x2 >= 0',
    outcome: 'optimal',
    optimum: 36,
    source: HILLIER_LIEBERMAN,
  },
  {
    id: 'diet',
    label: 'Minimum cost (two phases)',
    description: 'A minimization with >= rows: phase 1 must first find a feasible vertex.',
    text: 'min 2x + 3y\ns.t. x + y >= 4\n     x + 3y >= 6\nx, y >= 0',
    outcome: 'optimal',
    optimum: 9,
  },
  {
    id: 'degenerate',
    label: 'Degenerate vertex',
    description: 'Three constraint lines meet at the optimum, so a pivot can leave the objective unchanged.',
    text: 'max x + y\ns.t. x <= 1\n     y <= 1\n     x + y <= 2\nx, y >= 0',
    outcome: 'optimal',
    optimum: 2,
  },
  {
    id: 'multiple',
    label: 'Many optima',
    description: 'The objective is parallel to a constraint, so a whole edge is optimal.',
    text: 'max x + y\ns.t. x + y <= 4\n     x <= 3\nx, y >= 0',
    outcome: 'optimal',
    optimum: 4,
  },
  {
    id: 'unbounded',
    label: 'Unbounded',
    description: 'The feasible region is open in an improving direction, so no optimum exists.',
    text: 'max x + y\ns.t. x - y <= 1\n     -x + y <= 2\nx, y >= 0',
    outcome: 'unbounded',
  },
  {
    id: 'infeasible',
    label: 'Infeasible',
    description: 'The constraints contradict each other, so the feasible region is empty.',
    text: 'max x + y\ns.t. x + y <= 2\n     x + 2y >= 6\n     x <= 1\nx, y >= 0',
    outcome: 'infeasible',
  },
];

/** Small integer programs (two variables) for branch and bound. */
export const IP_PRESETS_2D: readonly LpPreset[] = [
  {
    id: 'ip-basic',
    label: 'Fractional relaxation',
    description: 'The LP optimum is fractional, so the tree must branch to find the integer optimum.',
    text: 'max 5x + 4y\ns.t. 6x + 4y <= 24\n     x + 2y <= 6\nx, y >= 0\nint x, y',
    outcome: 'optimal',
    optimum: 21,
    integerOptimum: 20,
  },
  {
    id: 'ip-gap',
    label: 'Large gap',
    description: 'The relaxation is loose: rounding its optimum is infeasible or far from the integer optimum.',
    text: 'max x + y\ns.t. -2x + 2y >= 1\n     -8x + 10y <= 13\nx, y >= 0\nint x, y',
    outcome: 'optimal',
    optimum: 8.5,
    integerOptimum: 3,
  },
  {
    id: 'ip-knapsack',
    label: 'Two-item knapsack',
    description: 'One capacity row and small upper bounds: a knapsack seen as an integer program.',
    text: 'max 8x + 11y\ns.t. 5x + 7y <= 23\n     x <= 3\n     y <= 3\nx, y >= 0\nint x, y',
    outcome: 'optimal',
    optimum: 256 / 7,
    integerOptimum: 35,
  },
];

export function findPreset(presets: readonly LpPreset[], id: string | undefined): LpPreset | undefined {
  return id ? presets.find((p) => p.id === id) : undefined;
}
