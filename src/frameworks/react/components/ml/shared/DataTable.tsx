import React, { type ReactNode } from 'react';

export interface DataTableColumn<Row> {
  key: string;
  header: string;
  /** Cell content; defaults to `String(row[key])`. */
  render?: (row: Row, index: number) => ReactNode;
  /** Right-align with tabular figures. */
  numeric?: boolean;
}

export interface DataTableProps<Row> {
  caption: string;
  columns: readonly DataTableColumn<Row>[];
  rows: readonly Row[];
  rowKey?: (row: Row, index: number) => string;
  /** Shown instead of the table when there are no rows. */
  emptyMessage?: string;
  /** Scroll vertically past this height (px). */
  maxHeight?: number;
}

/**
 * Table equivalent of a chart (the non-visual path to every plotted value).
 * The scroll container is focusable so keyboard users can scroll it.
 */
export default function DataTable<Row>({
  caption,
  columns,
  rows,
  rowKey,
  emptyMessage = 'No data yet.',
  maxHeight = 260,
}: DataTableProps<Row>) {
  if (rows.length === 0) {
    return (
      <div className="text-sm">
        <p className="font-medium">{caption}</p>
        <p className="text-slate-500 dark:text-slate-400">{emptyMessage}</p>
      </div>
    );
  }
  return (
    <div
      className="overflow-auto rounded-lg border border-slate-200 dark:border-slate-800"
      style={{ maxHeight }}
      tabIndex={0}
      role="region"
      aria-label={caption}
    >
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900">
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={`px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 ${col.numeric ? 'text-right' : ''}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={rowKey ? rowKey(row, i) : i} className="border-t border-slate-100 dark:border-slate-800">
              {columns.map((col) => (
                <td key={col.key} className={`px-3 py-1 ${col.numeric ? 'text-right tabular-nums' : ''}`}>
                  {col.render ? col.render(row, i) : String((row as Record<string, unknown>)[col.key] ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
