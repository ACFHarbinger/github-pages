import React, { type ReactNode } from 'react';

export interface ReadoutItem {
  label: string;
  value: ReactNode;
}

export interface ReadoutProps {
  items: readonly ReadoutItem[];
  /** Optional sentence after the metrics, e.g. "Converged after 41 steps." */
  note?: ReactNode;
  className?: string;
}

/**
 * The visible text summary of a demo's state: a compact definition list of
 * metrics. Values use tabular figures so they don't jitter while playing.
 */
export default function Readout({ items, note, className = '' }: ReadoutProps) {
  return (
    <div className={className}>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
        {items.map((item) => (
          <div key={item.label} className="min-w-0">
            <dt className="truncate text-xs text-slate-500 dark:text-slate-400">{item.label}</dt>
            <dd className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">{item.value}</dd>
          </div>
        ))}
      </dl>
      {note ? <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{note}</p> : null}
    </div>
  );
}
