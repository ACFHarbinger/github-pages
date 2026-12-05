import React from 'react';

export interface DataTableColumn<Row> {
  /** Unique column key. */
  key: string;
  header: string;
  /** Cell text for a row. Return plain text; React escapes it. */
  value: (row: Row) => string;
  /** Right-align numeric columns (default: left). */
  numeric?: boolean;
}

export interface ChartDataTableProps<Row> {
  caption: string;
  columns: ReadonlyArray<DataTableColumn<Row>>;
  rows: ReadonlyArray<Row>;
  /** Render the first column as a row header (`<th scope="row">`). Default true. */
  rowHeader?: boolean;
  /** Cap on rendered rows (default 500); a note states how many were omitted. */
  maxRows?: number;
  id?: string;
  className?: string;
}

/**
 * The table-view twin of a chart: every value a chart encodes is readable
 * here without hover, color or vision. Used inside ChartFrame's `<details>`.
 */
export function ChartDataTable<Row>({
  caption,
  columns,
  rows,
  rowHeader = true,
  maxRows = 500,
  id,
  className = '',
}: ChartDataTableProps<Row>) {
  if (rows.length === 0) {
    return (
      <p id={id} className="text-sm text-slate-600 dark:text-slate-400">
        {caption}: no data to display.
      </p>
    );
  }
  const shown = rows.slice(0, maxRows);
  return (
    <div className={`relative max-h-80 overflow-auto rounded-md border border-slate-200 dark:border-slate-800 ${className}`}>
      <table id={id} className="w-full border-collapse text-left text-xs sm:text-sm">
        <caption className="px-2 py-1.5 text-left text-xs text-slate-600 dark:text-slate-400">
          {caption}
          {rows.length > shown.length ? ` (first ${shown.length} of ${rows.length} rows)` : null}
        </caption>
        <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900">
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={`whitespace-nowrap px-2 py-1.5 font-semibold text-slate-700 dark:text-slate-300 ${col.numeric ? 'text-right' : ''}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((row, i) => (
            <tr key={i} className="border-t border-slate-100 dark:border-slate-800">
              {columns.map((col, j) => {
                const text = col.value(row);
                const cls = `px-2 py-1 ${col.numeric ? 'text-right tabular-nums' : ''} text-slate-800 dark:text-slate-200`;
                return rowHeader && j === 0 ? (
                  <th key={col.key} scope="row" className={`${cls} font-medium`}>
                    {text}
                  </th>
                ) : (
                  <td key={col.key} className={cls}>
                    {text}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
