/**
 * Shared Tailwind class strings and colour roles for the optimization demos,
 * so every tool's controls look and behave alike (visible focus ring, 40px
 * touch targets, dark variants).
 */

/** CSS-variable colour roles defined in `orTheme.module.css` (only valid inside `<DemoFrame>`). */
export const OR_COLORS = {
  surface: 'var(--or-surface)',
  surface2: 'var(--or-surface-2)',
  ink: 'var(--or-ink)',
  ink2: 'var(--or-ink-2)',
  grid: 'var(--or-grid)',
  axis: 'var(--or-axis)',
  feasible: 'var(--or-feasible)',
  feasibleEdge: 'var(--or-feasible-edge)',
  current: 'var(--or-current)',
  optimal: 'var(--or-optimal)',
  infeasible: 'var(--or-infeasible)',
  warning: 'var(--or-warning)',
} as const;

/**
 * Categorical series colours in fixed order (slot 1 first). Assign by entity
 * (e.g. vehicle k always gets `seriesColor(k)`), never by rank. More than 8
 * entities: fold the rest into "other" rather than cycling.
 */
export const OR_SERIES = [1, 2, 3, 4, 5, 6, 7, 8].map((k) => `var(--or-series-${k})`) as readonly string[];

/** Colour for entity index `i` (0-based); indices >= 8 get the neutral axis ink. */
export function seriesColor(i: number): string {
  return i >= 0 && i < OR_SERIES.length ? OR_SERIES[i] : OR_COLORS.axis;
}

const focus =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400';

export const buttonClass = `inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 ${focus}`;

export const primaryButtonClass = `inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border border-blue-700 bg-blue-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 dark:border-blue-500 dark:bg-blue-600 dark:hover:bg-blue-500 ${focus}`;

export const selectClass = `min-h-[40px] rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 ${focus}`;

export const inputClass = selectClass;

export const labelClass = 'flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300';

/** Small stat line in summaries: "Objective 12". */
export const statClass = 'tabular-nums';

/** Compact table used for tableaux, DP tables and schedules. */
export const tableClass =
  'w-full border-collapse text-xs tabular-nums [&_caption]:mb-1 [&_caption]:text-left [&_caption]:text-xs [&_caption]:text-slate-600 dark:[&_caption]:text-slate-300 [&_td]:border [&_td]:border-slate-200 [&_td]:px-1.5 [&_td]:py-1 [&_td]:text-right dark:[&_td]:border-slate-700 [&_th]:border [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:px-1.5 [&_th]:py-1 [&_th]:font-semibold dark:[&_th]:border-slate-700 dark:[&_th]:bg-slate-800';
