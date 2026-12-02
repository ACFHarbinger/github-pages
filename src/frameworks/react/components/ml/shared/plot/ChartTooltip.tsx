import React, { type ReactNode } from 'react';

export interface TooltipRow {
  id: string;
  /** The value: the strong, high-contrast part. */
  value: string;
  /** Series or category name, secondary. */
  label: string;
  /** Line-key colour; omit for no key. */
  color?: string;
}

export interface ChartTooltipProps {
  /** Anchor position inside the (position: relative) chart container, in px. */
  x: number;
  y: number;
  /** Which side of the anchor the box sits on; flip near the right edge. */
  side?: 'left' | 'right';
  title?: ReactNode;
  rows: readonly TooltipRow[];
}

/**
 * Hover/focus readout. Enhancement only: every value it shows must also be
 * reachable through the summary or table view. Values lead, labels follow.
 */
export default function ChartTooltip({ x, y, side = 'right', title, rows }: ChartTooltipProps) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-10 min-w-[7rem] rounded-md border border-slate-200 bg-white/95 px-2 py-1.5 text-xs shadow-md dark:border-slate-700 dark:bg-slate-900/95"
      style={{ left: x, top: y, transform: side === 'left' ? 'translate(calc(-100% - 10px), -50%)' : 'translate(10px, -50%)' }}
    >
      {title ? <div className="mb-1 text-slate-500 dark:text-slate-400">{title}</div> : null}
      <ul className="flex flex-col gap-0.5">
        {rows.map((row) => (
          <li key={row.id} className="flex items-center gap-1.5 whitespace-nowrap">
            {row.color ? (
              <svg width={12} height={4} aria-hidden="true">
                <line x1={0} x2={12} y1={2} y2={2} stroke={row.color} strokeWidth={2} strokeLinecap="round" />
              </svg>
            ) : null}
            <strong className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">{row.value}</strong>
            <span className="text-slate-500 dark:text-slate-400">{row.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
