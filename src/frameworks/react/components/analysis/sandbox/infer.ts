import type { RawTable } from './csv';

/**
 * Column type inference for the analysis sandbox. Pure and deterministic.
 *
 * - `numeric`: at least 95% of the non-missing cells parse as plain decimal
 *   numbers (other cells become missing and are reported).
 * - `categorical`: few distinct values (≤ 50 and ≤ half the non-missing cells),
 *   e.g. species, island, sex, true/false.
 * - `text`: everything else (ids, free text, dates). Shown in the summary only.
 */

export type ColumnKind = 'numeric' | 'categorical' | 'text';

export interface DataColumn {
  name: string;
  kind: ColumnKind;
  /** Original cells (trimmed). */
  raw: string[];
  /** Parsed numbers for numeric columns (`null` = missing); empty for other kinds. */
  numbers: Array<number | null>;
  /** Missing cells (missing tokens, plus unparseable cells in numeric columns). */
  missing: number;
  /** Distinct non-missing values. */
  distinct: number;
  /** Categories in first-seen order (categorical columns only). */
  categories: string[];
  /** Most frequent non-missing value and its count. */
  top: { value: string; count: number } | null;
}

/** Optional defaults a sample dataset suggests to the views. */
export interface TableHints {
  /** Default regression target. */
  target?: string;
  /** Numeric columns left out of default predictor / projection choices (e.g. a year). */
  exclude?: ReadonlyArray<string>;
}

export interface DataTable {
  name: string;
  columns: DataColumn[];
  rowCount: number;
  warnings: string[];
  hints?: TableHints;
}

/** Cells read as missing (compared case-insensitively after trimming). */
export const MISSING_TOKENS: ReadonlyArray<string> = ['', 'na', 'n/a', 'nan', 'null', 'none', '-', '?', '#n/a'];
const MISSING = new Set(MISSING_TOKENS);

export function isMissingToken(cell: string): boolean {
  return MISSING.has(cell.trim().toLowerCase());
}

const NUMBER_RE = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

/** Parse a plain decimal number (no thousands separators, hex or `Infinity`); `null` if not one. */
export function parseNumber(cell: string): number | null {
  const t = cell.trim();
  if (!NUMBER_RE.test(t)) return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

export const NUMERIC_SHARE = 0.95;
export const MAX_CATEGORIES = 50;

/** Infer one column's kind and statistics from its cells. */
export function inferColumn(name: string, cells: ReadonlyArray<string>): { column: DataColumn; warning: string | null } {
  const raw = cells.map((c) => c.trim());
  const present = raw.filter((c) => !isMissingToken(c));
  const counts = new Map<string, number>();
  for (const c of present) counts.set(c, (counts.get(c) ?? 0) + 1);
  let top: DataColumn['top'] = null;
  counts.forEach((count, value) => {
    if (!top || count > top.count) top = { value, count };
  });
  const parsed = raw.map((c) => (isMissingToken(c) ? null : parseNumber(c)));
  const numericCount = parsed.filter((v) => v !== null).length;
  const base = { name, raw, distinct: counts.size, top };

  if (present.length > 0 && numericCount / present.length >= NUMERIC_SHARE) {
    const bad = present.length - numericCount;
    return {
      column: { ...base, kind: 'numeric', numbers: parsed, missing: raw.length - numericCount, categories: [] },
      warning: bad > 0 ? `“${name}”: ${bad} non-numeric ${bad === 1 ? 'cell was' : 'cells were'} treated as missing.` : null,
    };
  }
  const missing = raw.length - present.length;
  if (present.length > 0 && counts.size <= MAX_CATEGORIES && counts.size <= Math.max(2, present.length / 2)) {
    return { column: { ...base, kind: 'categorical', numbers: [], missing, categories: [...counts.keys()] }, warning: null };
  }
  return { column: { ...base, kind: 'text', numbers: [], missing, categories: [] }, warning: null };
}

/** Build a typed table from a parsed raw table. */
export function inferTable(rawTable: RawTable, name: string): DataTable {
  const warnings = [...rawTable.warnings];
  const columns = rawTable.header.map((header, j) => {
    const { column, warning } = inferColumn(
      header,
      rawTable.rows.map((r) => r[j] ?? ''),
    );
    if (warning) warnings.push(warning);
    return column;
  });
  return { name, columns, rowCount: rawTable.rows.length, warnings };
}

export function numericColumns(table: DataTable): DataColumn[] {
  return table.columns.filter((c) => c.kind === 'numeric');
}

/** Categorical columns with at most `maxGroups` categories (usable for color + shape encoding). */
export function groupingColumns(table: DataTable, maxGroups = 8): DataColumn[] {
  return table.columns.filter((c) => c.kind === 'categorical' && c.distinct >= 2 && groupOrder(c).length <= maxGroups);
}

export const MISSING_GROUP = '(missing)';

/** Fixed group order for a categorical column: categories in first-seen order, then "(missing)" if any. */
export function groupOrder(column: DataColumn): string[] {
  return column.missing > 0 ? [...column.categories, MISSING_GROUP] : [...column.categories];
}

export interface CompleteRows {
  /** n×k matrix of the requested columns, rows with any missing value dropped. */
  rows: number[][];
  /** Original row index of each kept row. */
  index: number[];
  /** Rows dropped for missing values. */
  dropped: number;
}

/** Listwise-complete numeric matrix for the given columns (by name). */
export function completeRows(table: DataTable, names: ReadonlyArray<string>): CompleteRows {
  const cols = names.map((n) => {
    const c = table.columns.find((col) => col.name === n);
    if (!c || c.kind !== 'numeric') throw new Error(`“${n}” is not a numeric column.`);
    return c.numbers;
  });
  const rows: number[][] = [];
  const index: number[] = [];
  for (let i = 0; i < table.rowCount; i += 1) {
    const row: number[] = [];
    let ok = true;
    for (const col of cols) {
      const v = col[i];
      if (v === null || v === undefined) {
        ok = false;
        break;
      }
      row.push(v);
    }
    if (ok) {
      rows.push(row);
      index.push(i);
    }
  }
  return { rows, index, dropped: table.rowCount - rows.length };
}

/** Group label of each row for a categorical column (missing → "(missing)"). */
export function groupLabels(table: DataTable, name: string | null): string[] | null {
  if (!name) return null;
  const c = table.columns.find((col) => col.name === name);
  if (!c) return null;
  return c.raw.map((v) => (isMissingToken(v) ? MISSING_GROUP : v));
}
