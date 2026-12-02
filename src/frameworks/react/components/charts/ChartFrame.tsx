import React from 'react';
import type { ReactNode } from 'react';
import type { ChartCommonProps } from './types';

export interface ChartFrameProps extends ChartCommonProps {
  ids: { title: string; summary: string; hint: string; table: string };
  /** Generated summary used unless `summary` overrides it. */
  autoSummary: string;
  isEmpty: boolean;
  /** Legend (rendered above the plot). */
  legend?: ReactNode;
  /** Table-view twin of the chart (usually a ChartDataTable). */
  table: ReactNode;
  /** Keyboard instructions for the focusable plot (screen-reader only). */
  hint?: string;
  /**
   * Live-region text: the active mark after a KEYBOARD step. Pass '' for
   * pointer hover so screen readers are not spammed while the mouse moves.
   */
  announcement?: string;
  /** The plot itself (typically a ResponsiveContainer). */
  children: ReactNode;
}

/**
 * Shared chrome for every chart: caption (title + description), legend,
 * plot, visible text summary, a polite live region and a `<details>` data
 * table. The SVG inside should use `role="img"`,
 * `aria-labelledby={ids.title}` and `aria-describedby={`${ids.summary} ${ids.hint}`}`.
 */
export function ChartFrame({
  ids,
  title,
  description,
  hideTitle,
  summary,
  autoSummary,
  className = '',
  isEmpty,
  emptyMessage = 'No data to plot.',
  legend,
  table,
  hint,
  announcement,
  footer,
  children,
}: ChartFrameProps) {
  return (
    <figure className={`chart-frame m-0 flex min-w-0 flex-col gap-2 ${className}`} data-chart-empty={isEmpty ? 'true' : undefined}>
      <figcaption className={hideTitle ? 'sr-only' : 'flex flex-col gap-0.5'}>
        <span id={ids.title} className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {title}
        </span>
        {description ? <span className="text-xs text-slate-600 dark:text-slate-400">{description}</span> : null}
      </figcaption>
      {!isEmpty && legend ? legend : null}
      {isEmpty ? (
        <div
          role="status"
          className="flex min-h-[120px] items-center justify-center rounded-md border border-dashed border-slate-300 p-4 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-400"
        >
          {emptyMessage}
        </div>
      ) : (
        children
      )}
      <p id={ids.summary} className="text-xs text-slate-600 dark:text-slate-400">
        {summary ?? (isEmpty ? emptyMessage : autoSummary)}
      </p>
      {hint && !isEmpty ? (
        <p id={ids.hint} className="sr-only">
          {hint}
        </p>
      ) : null}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement ?? ''}
      </div>
      {!isEmpty ? (
        <details className="group text-sm">
          <summary className="cursor-pointer select-none rounded text-xs font-medium text-slate-700 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 dark:text-slate-300">
            Show data table
          </summary>
          <div className="mt-2">{table}</div>
        </details>
      ) : null}
      {footer ? <div className="text-xs text-slate-600 dark:text-slate-400">{footer}</div> : null}
    </figure>
  );
}

/** Tailwind classes for the focusable plot SVG (visible focus ring, no default outline). */
export const PLOT_SVG_CLASS =
  'block max-w-none touch-pan-y select-none rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950';
