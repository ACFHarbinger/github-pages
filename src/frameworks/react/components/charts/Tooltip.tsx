import React from 'react';

export interface TooltipRow {
  /** Series / field name (secondary ink). */
  label: string;
  /** Formatted value (primary ink, leads). */
  value: string;
  /** Series color for the short line key; omit for plain rows. */
  color?: string;
}

export interface ChartTooltipProps {
  /** Anchor point in container px (the SVG's coordinate space). */
  x: number;
  y: number;
  /** Container size, used to flip the box away from the edges. */
  containerWidth: number;
  containerHeight: number;
  title?: string;
  rows: ReadonlyArray<TooltipRow>;
}

/**
 * Hover / keyboard-focus readout. Purely visual (aria-hidden): the same text
 * reaches screen readers through the chart's live region and table view, so
 * the tooltip enhances and never gates. Text is rendered as React children,
 * never as HTML, so labels from user files are safe.
 */
export function ChartTooltip({ x, y, containerWidth, containerHeight, title, rows }: ChartTooltipProps) {
  const flipX = x > containerWidth * 0.6;
  const flipY = y > containerHeight * 0.6;
  const style: React.CSSProperties = {
    left: flipX ? undefined : x + 12,
    right: flipX ? Math.max(0, containerWidth - x + 12) : undefined,
    top: flipY ? undefined : y + 12,
    bottom: flipY ? Math.max(0, containerHeight - y + 12) : undefined,
    maxWidth: Math.max(140, Math.min(260, containerWidth - 16)),
  };
  return (
    <div
      aria-hidden="true"
      data-testid="chart-tooltip"
      className="pointer-events-none absolute z-10 rounded-md border border-slate-200 bg-white/95 px-2.5 py-1.5 text-xs shadow-md dark:border-slate-700 dark:bg-slate-900/95"
      style={style}
    >
      {title ? <div className="mb-0.5 text-slate-600 dark:text-slate-400">{title}</div> : null}
      <dl className="grid grid-cols-[auto_1fr] items-center gap-x-2 gap-y-0.5">
        {rows.map((row, i) => (
          <React.Fragment key={`${row.label}-${i}`}>
            <dd className="m-0 font-semibold tabular-nums text-slate-900 dark:text-slate-100">{row.value}</dd>
            <dt className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
              {row.color ? <span aria-hidden="true" className="inline-block h-0.5 w-3 rounded" style={{ background: row.color }} /> : null}
              {row.label}
            </dt>
          </React.Fragment>
        ))}
      </dl>
    </div>
  );
}

/** Plain-text version of a tooltip, for the live region ("x 3: Series A 4.2, Series B 5.1"). */
export function tooltipText(title: string | undefined, rows: ReadonlyArray<TooltipRow>): string {
  const body = rows.map((r) => `${r.label} ${r.value}`).join(', ');
  return title ? `${title}: ${body}` : body;
}
