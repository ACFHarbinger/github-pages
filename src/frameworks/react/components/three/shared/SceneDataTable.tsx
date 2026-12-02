'use client';

import type { ReactNode } from 'react';
import { scenePanelClass } from './sceneUi';

export interface SceneDataColumn<Row> {
  key: string;
  label: string;
  /** Cell content; defaults to `String(row[key])`. */
  render?: (row: Row) => ReactNode;
  /** Right-align numbers. */
  numeric?: boolean;
}

export interface SceneDataTableProps<Row> {
  /** Visible caption saying what the table is the equivalent of. */
  caption: string;
  columns: ReadonlyArray<SceneDataColumn<Row>>;
  rows: readonly Row[];
  rowKey: (row: Row, index: number) => string;
  /** Highlighted row (`aria-current`), e.g. the selected layer or point. */
  activeKey?: string | null;
  /** Shown instead of an empty body. */
  emptyText?: string;
  /** Scroll after this height (Tailwind class, default `max-h-[24rem]`). */
  maxHeightClass?: string;
}

/**
 * Accessible table fallback for lane-3 scenes (LIGHT: no three.js). Use it as
 * `SceneShell`'s `fallback` when the scene's data is tabular (surface samples,
 * layer shapes, point statistics, nearest neighbours).
 */
export function SceneDataTable<Row>({
  caption,
  columns,
  rows,
  rowKey,
  activeKey,
  emptyText = 'No data to show.',
  maxHeightClass = 'max-h-[24rem]',
}: SceneDataTableProps<Row>) {
  return (
    <div className={`${scenePanelClass} ${maxHeightClass} overflow-auto`}>
      <table className="w-full border-collapse text-left text-sm">
        <caption className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{caption}</caption>
        <thead className="sticky top-0 bg-white/95 dark:bg-slate-900/95">
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={`border-b border-slate-200 px-3 py-2 font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200 ${column.numeric ? 'text-right' : ''}`}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-3 py-3 text-slate-500 dark:text-slate-400">
                {emptyText}
              </td>
            </tr>
          ) : (
            rows.map((row, index) => {
              const key = rowKey(row, index);
              const active = activeKey !== undefined && activeKey !== null && key === activeKey;
              return (
                <tr key={key} aria-current={active ? 'true' : undefined} className={active ? 'bg-sky-50 dark:bg-sky-950/40' : undefined}>
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={`border-b border-slate-100 px-3 py-1.5 text-slate-700 dark:border-slate-800 dark:text-slate-300 ${column.numeric ? 'text-right tabular-nums' : ''}`}
                    >
                      {column.render ? column.render(row) : String((row as Record<string, unknown>)[column.key] ?? '')}
                    </td>
                  ))}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
