/**
 * Turn a HiGHS one-shot solve result (npm `highs`, `highs.solve(text)`) into
 * plain table rows for the WASM solver demo. Pure and structural: it reads only
 * the documented fields (`Status`, `ObjectiveValue`, `Columns[name].Primal /
 * Dual / Type`, `Rows[i].Primal / Dual`), so tests can feed it plain objects.
 */

/** Minimal structural view of `HighsSolution` (all numeric fields optional, as for infeasible/error statuses). */
export interface HighsSolutionLike {
  Status: string;
  ObjectiveValue: number;
  Columns: Record<string, { Primal?: number; Dual?: number; Type?: string; Lower?: number | null; Upper?: number | null; Name?: string }>;
  Rows: Array<{ Primal?: number; Dual?: number; Lower?: number | null; Upper?: number | null; Name?: string }>;
}

export interface SolutionColumnRow {
  /** LP-file column name (`v1`, ...). */
  key: string;
  /** Display name (the visitor's variable name when known). */
  name: string;
  type: 'Integer' | 'Continuous';
  value: number | null;
  /** Reduced cost (LP only). */
  reducedCost: number | null;
}

export interface SolutionConstraintRow {
  name: string;
  activity: number | null;
  /** Shadow price (LP only). */
  dual: number | null;
}

export interface HighsSummary {
  status: string;
  /** True when HiGHS proved optimality. */
  optimal: boolean;
  /** Objective incl. `objectiveConstant` (null unless optimal). */
  objective: number | null;
  columns: SolutionColumnRow[];
  rows: SolutionConstraintRow[];
  /** Short visitor-facing sentence. */
  message: string;
}

export interface HighsSummaryOptions {
  /** LP-file column names in model order (from `toCplexLp`); default: Object.keys(Columns). */
  columns?: readonly string[];
  /** Display names for those columns (same order). */
  variableNames?: readonly string[];
  /** Display names per row (model order). */
  rowNames?: readonly string[];
  /** Added to `ObjectiveValue` (toCplexLp does not write the constant). */
  objectiveConstant?: number;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

const STATUS_MESSAGES: Record<string, string> = {
  Optimal: 'HiGHS proved this solution optimal.',
  Infeasible: 'HiGHS proved the model infeasible: no point satisfies every constraint.',
  Unbounded: 'HiGHS proved the model unbounded: the objective improves without limit.',
  'Primal infeasible or unbounded': 'HiGHS found the model infeasible or unbounded (presolve could not tell which).',
  Empty: 'The model has nothing to optimize.',
};

export function summarizeHighsSolution(solution: HighsSolutionLike, options: HighsSummaryOptions = {}): HighsSummary {
  const optimal = solution.Status === 'Optimal';
  const keys = options.columns ?? Object.keys(solution.Columns ?? {});
  const columns: SolutionColumnRow[] = keys.map((key, j) => {
    const col = solution.Columns?.[key] ?? {};
    return {
      key,
      name: options.variableNames?.[j] ?? col.Name ?? key,
      type: col.Type === 'Integer' ? 'Integer' : 'Continuous',
      value: optimal ? num(col.Primal) : null,
      reducedCost: optimal ? num(col.Dual) : null,
    };
  });
  const rows: SolutionConstraintRow[] = (solution.Rows ?? []).map((row, i) => ({
    name: options.rowNames?.[i] ?? row.Name ?? `r${i + 1}`,
    activity: optimal ? num(row.Primal) : null,
    dual: optimal ? num(row.Dual) : null,
  }));
  const objective = optimal && Number.isFinite(solution.ObjectiveValue) ? solution.ObjectiveValue + (options.objectiveConstant ?? 0) : null;
  return {
    status: solution.Status,
    optimal,
    objective,
    columns,
    rows,
    message: STATUS_MESSAGES[solution.Status] ?? `HiGHS stopped with status “${solution.Status}”.`,
  };
}
