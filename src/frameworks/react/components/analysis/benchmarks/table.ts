/**
 * Pure logic for the benchmark-table demo: dataset validation, multi-column
 * sorting, text + numeric-range filtering, best-in-column detection, CSV
 * export and URL query-param (de)serialization. No DOM, no React.
 *
 * HOW TO ADD A BENCHMARK
 * ----------------------
 * 1. Find a published source that prints the numbers (official benchmark
 *    page, paper table on arXiv/DOI). Open it and copy every number by hand or
 *    with a script that reads that exact page. If you cannot verify a number at
 *    its URL, leave it out (use `null`), never estimate it.
 * 2. Write `public/data/benchmarks/<id>.json` following `BenchmarkDataset`:
 *    `columns` declares keys, labels, `type` ('text' | 'number'), optional
 *    `decimals`, `unit`, `best` ('min' | 'max' marks the best value per column
 *    when comparing methods makes sense) and `defaultHidden`.
 *    EVERY row needs `source` (an https URL where the row's numbers appear) and
 *    may add `sourceNote` (e.g. "Table 1") and `note`.
 *    Set `verified` to the date you checked the source, and fill `citation`.
 * 3. Illustrative numbers that are not from a source must set
 *    `"synthetic": true` (the table then shows a "Synthetic data" banner) and
 *    each row's `source` must point at the page that explains how they were made.
 * 4. Add `{ id, file, title }` to `public/data/benchmarks/index.json`.
 * 5. Run `npx vitest run test/unit/components/analysis/benchmarks`: the
 *    dataset test validates every file listed in the index.
 */

export type BenchmarkColumnType = 'text' | 'number';

export interface BenchmarkColumn {
  key: string;
  label: string;
  type: BenchmarkColumnType;
  /** Fixed decimals for numbers (default: up to 3 significant decimals). */
  decimals?: number;
  /** Unit suffix shown after numbers, e.g. '%'. */
  unit?: string;
  /** Marks the best value in this column (ties all count). Only for numbers. */
  best?: 'min' | 'max';
  /** Hidden until the visitor enables it in the column chooser. */
  defaultHidden?: boolean;
}

export type CellValue = string | number | null;

export interface BenchmarkRow {
  /** https URL where this row's numbers are published. Required. */
  source: string;
  sourceNote?: string;
  note?: string;
  [key: string]: CellValue | undefined;
}

export interface BenchmarkDataset {
  id: string;
  title: string;
  description: string;
  synthetic: boolean;
  /** YYYY-MM-DD the numbers were checked against the source. */
  verified: string;
  citation: { title: string; url: string };
  notes?: string[];
  columns: BenchmarkColumn[];
  rows: BenchmarkRow[];
}

export interface BenchmarkIndexEntry {
  id: string;
  file: string;
  title: string;
}

export interface BenchmarkIndex {
  datasets: BenchmarkIndexEntry[];
}

export class BenchmarkDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BenchmarkDataError';
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function isHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:';
  } catch {
    return false;
  }
}

const RESERVED_KEYS = new Set(['source', 'sourceNote', 'note']);

/** Validates untrusted JSON and returns it typed; throws BenchmarkDataError. */
export function validateDataset(input: unknown): BenchmarkDataset {
  if (!isRecord(input)) throw new BenchmarkDataError('Dataset must be a JSON object.');
  const { id, title, description, synthetic, verified, citation, columns, rows, notes } = input;
  if (typeof id !== 'string' || !/^[a-z0-9-]+$/.test(id)) throw new BenchmarkDataError('Dataset id must be kebab-case.');
  if (typeof title !== 'string' || !title) throw new BenchmarkDataError(`${id}: missing title.`);
  if (typeof description !== 'string') throw new BenchmarkDataError(`${id}: missing description.`);
  if (typeof synthetic !== 'boolean') throw new BenchmarkDataError(`${id}: "synthetic" must be true or false.`);
  if (typeof verified !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(verified)) throw new BenchmarkDataError(`${id}: "verified" must be YYYY-MM-DD.`);
  if (!isRecord(citation) || typeof citation.title !== 'string' || !isHttpsUrl(citation.url)) {
    throw new BenchmarkDataError(`${id}: citation needs a title and an https url.`);
  }
  if (notes !== undefined && (!Array.isArray(notes) || notes.some((n) => typeof n !== 'string'))) {
    throw new BenchmarkDataError(`${id}: notes must be strings.`);
  }
  if (!Array.isArray(columns) || columns.length === 0) throw new BenchmarkDataError(`${id}: needs at least one column.`);
  const seen = new Set<string>();
  const cols: BenchmarkColumn[] = columns.map((c, i) => {
    if (!isRecord(c) || typeof c.key !== 'string' || typeof c.label !== 'string') {
      throw new BenchmarkDataError(`${id}: column ${i} needs key and label.`);
    }
    if (RESERVED_KEYS.has(c.key) || seen.has(c.key)) throw new BenchmarkDataError(`${id}: column key "${c.key}" is reserved or duplicated.`);
    seen.add(c.key);
    if (c.type !== 'text' && c.type !== 'number') throw new BenchmarkDataError(`${id}: column "${c.key}" has an unknown type.`);
    if (c.best !== undefined && (c.type !== 'number' || (c.best !== 'min' && c.best !== 'max'))) {
      throw new BenchmarkDataError(`${id}: column "${c.key}" best must be min/max on a number column.`);
    }
    return c as unknown as BenchmarkColumn;
  });
  if (!Array.isArray(rows)) throw new BenchmarkDataError(`${id}: rows must be an array.`);
  rows.forEach((r, i) => {
    if (!isRecord(r)) throw new BenchmarkDataError(`${id}: row ${i + 1} is not an object.`);
    if (!isHttpsUrl(r.source)) throw new BenchmarkDataError(`${id}: row ${i + 1} needs an https source URL.`);
    for (const col of cols) {
      const v = r[col.key];
      if (v === undefined || v === null) continue;
      if (col.type === 'number' && (typeof v !== 'number' || !Number.isFinite(v))) {
        throw new BenchmarkDataError(`${id}: row ${i + 1} column "${col.key}" must be a finite number or null.`);
      }
      if (col.type === 'text' && typeof v !== 'string') throw new BenchmarkDataError(`${id}: row ${i + 1} column "${col.key}" must be text.`);
    }
  });
  return input as unknown as BenchmarkDataset;
}

export function validateIndex(input: unknown): BenchmarkIndex {
  if (!isRecord(input) || !Array.isArray(input.datasets)) throw new BenchmarkDataError('Benchmark index must have a datasets array.');
  for (const d of input.datasets) {
    if (!isRecord(d) || typeof d.id !== 'string' || typeof d.title !== 'string' || typeof d.file !== 'string' || !/^[a-z0-9-]+\.json$/.test(d.file)) {
      throw new BenchmarkDataError('Each index entry needs id, title and a plain *.json file name.');
    }
  }
  return input as unknown as BenchmarkIndex;
}

// ---------------------------------------------------------------- sorting

export type SortDirection = 'asc' | 'desc';
export interface SortKey {
  key: string;
  dir: SortDirection;
}

/** Most sort keys kept at once (the most recently chosen key is primary). */
export const MAX_SORT_KEYS = 3;

/**
 * Clicking a header: if it is already the primary key its direction flips;
 * otherwise it becomes the primary key (ascending for text, the column's
 * "best" direction for numbers) and earlier keys become tie-breakers.
 */
export function toggleSort(sort: readonly SortKey[], column: BenchmarkColumn): SortKey[] {
  const [first] = sort;
  if (first && first.key === column.key) {
    return [{ key: column.key, dir: first.dir === 'asc' ? 'desc' : 'asc' }, ...sort.slice(1)];
  }
  const dir: SortDirection = column.best === 'max' ? 'desc' : 'asc';
  return [{ key: column.key, dir }, ...sort.filter((s) => s.key !== column.key)].slice(0, MAX_SORT_KEYS);
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

function compareValues(a: CellValue | undefined, b: CellValue | undefined): number {
  const aMissing = a === null || a === undefined;
  const bMissing = b === null || b === undefined;
  if (aMissing || bMissing) return aMissing === bMissing ? 0 : aMissing ? 1 : -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return collator.compare(String(a), String(b));
}

/** Stable multi-key sort; missing values always sort last regardless of direction. */
export function sortRows<T extends BenchmarkRow>(rows: readonly T[], sort: readonly SortKey[]): T[] {
  const indexed = rows.map((row, i) => ({ row, i }));
  indexed.sort((x, y) => {
    for (const { key, dir } of sort) {
      const a = x.row[key];
      const b = y.row[key];
      const aMissing = a === null || a === undefined;
      const bMissing = b === null || b === undefined;
      if (aMissing || bMissing) {
        if (aMissing !== bMissing) return aMissing ? 1 : -1;
        continue;
      }
      const c = compareValues(a, b);
      if (c !== 0) return dir === 'asc' ? c : -c;
    }
    return x.i - y.i;
  });
  return indexed.map((e) => e.row);
}

// ---------------------------------------------------------------- filtering

export interface NumericRange {
  min?: number;
  max?: number;
}

export interface FilterState {
  /** Case-insensitive substring searched in every visible column (and notes). */
  query: string;
  ranges: Record<string, NumericRange>;
}

export function hasRange(r: NumericRange | undefined): boolean {
  return Boolean(r && (r.min !== undefined || r.max !== undefined));
}

export function filterRows<T extends BenchmarkRow>(rows: readonly T[], columns: readonly BenchmarkColumn[], filter: FilterState): T[] {
  const q = filter.query.trim().toLowerCase();
  const rangeEntries = Object.entries(filter.ranges).filter(([, r]) => hasRange(r));
  return rows.filter((row) => {
    for (const [key, r] of rangeEntries) {
      const v = row[key];
      if (typeof v !== 'number') return false;
      if (r.min !== undefined && v < r.min) return false;
      if (r.max !== undefined && v > r.max) return false;
    }
    if (!q) return true;
    const haystack = columns
      .map((c) => row[c.key])
      .concat(row.note ?? null)
      .filter((v): v is string | number => v !== null && v !== undefined)
      .map((v) => String(v).toLowerCase());
    return haystack.some((s) => s.includes(q));
  });
}

/** Indices (into `rows`) of the best value per `best` column; ties all win. */
export function bestInColumns(rows: readonly BenchmarkRow[], columns: readonly BenchmarkColumn[]): Record<string, Set<number>> {
  const out: Record<string, Set<number>> = {};
  for (const col of columns) {
    if (!col.best) continue;
    let best: number | null = null;
    rows.forEach((row) => {
      const v = row[col.key];
      if (typeof v !== 'number') return;
      if (best === null || (col.best === 'min' ? v < best : v > best)) best = v;
    });
    const winners = new Set<number>();
    if (best !== null) {
      rows.forEach((row, i) => {
        if (row[col.key] === best) winners.add(i);
      });
    }
    out[col.key] = winners;
  }
  return out;
}

// ---------------------------------------------------------------- formatting

const formatters = new Map<string, Intl.NumberFormat>();

export function formatCell(value: CellValue | undefined, column: BenchmarkColumn): string {
  if (value === null || value === undefined) return '';
  if (column.type === 'text' || typeof value !== 'number') return String(value);
  const cacheKey = String(column.decimals ?? 'auto');
  let fmt = formatters.get(cacheKey);
  if (!fmt) {
    fmt =
      column.decimals === undefined
        ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 })
        : new Intl.NumberFormat('en-US', { minimumFractionDigits: column.decimals, maximumFractionDigits: column.decimals });
    formatters.set(cacheKey, fmt);
  }
  return `${fmt.format(value)}${column.unit ?? ''}`;
}

// ---------------------------------------------------------------- CSV

/** RFC 4180 quoting, plus a leading apostrophe on text that a spreadsheet would run as a formula. */
export function csvEscape(value: CellValue | undefined): string {
  if (value === null || value === undefined) return '';
  let s = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV of the given rows and columns (raw numbers, unformatted) plus source columns. */
export function toCsv(rows: readonly BenchmarkRow[], columns: readonly BenchmarkColumn[]): string {
  const header = columns.map((c) => csvEscape(c.unit ? `${c.label} (${c.unit})` : c.label)).concat('Source', 'Source note');
  const lines = rows.map((row) =>
    columns
      .map((c) => csvEscape(row[c.key]))
      .concat(csvEscape(row.source), csvEscape(row.sourceNote ?? null))
      .join(','),
  );
  return [header.join(','), ...lines].join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------- URL state

export interface TableUrlState {
  dataset?: string;
  query: string;
  sort: SortKey[];
  /** Visible column keys, or undefined for the dataset defaults. */
  columns?: string[];
  ranges: Record<string, NumericRange>;
}

const P = { dataset: 'bt', query: 'btq', sort: 'bts', cols: 'btc', range: 'btr' } as const;

function parseNumber(s: string | undefined): number | undefined {
  if (s === undefined || s.trim() === '') return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * Reads table state from a query string. Params: `bt` dataset id, `btq`
 * search text, `bts` sort ("key:asc,key2:desc"), `btc` visible columns
 * ("a,b"), `btr` ranges ("key:min..max;key2:..max").
 */
export function parseUrlState(search: string): TableUrlState {
  const p = new URLSearchParams(search);
  const sort: SortKey[] = (p.get(P.sort) ?? '')
    .split(',')
    .map((part) => part.split(':'))
    .filter(([key, dir]) => key && (dir === 'asc' || dir === 'desc'))
    .map(([key, dir]) => ({ key, dir: dir as SortDirection }))
    .slice(0, MAX_SORT_KEYS);
  const ranges: Record<string, NumericRange> = {};
  for (const part of (p.get(P.range) ?? '').split(';')) {
    const m = /^([^:]+):([^.]*)\.\.(.*)$/.exec(part);
    if (!m) continue;
    const r = { min: parseNumber(m[2]), max: parseNumber(m[3]) };
    if (hasRange(r)) ranges[m[1]] = r;
  }
  const cols = p.get(P.cols);
  return {
    dataset: p.get(P.dataset) ?? undefined,
    query: p.get(P.query) ?? '',
    sort,
    columns: cols ? cols.split(',').filter(Boolean) : undefined,
    ranges,
  };
}

/** Writes table state into `search`, preserving unrelated params. Returns "?…" or "". */
export function serializeUrlState(state: TableUrlState, search = ''): string {
  const p = new URLSearchParams(search);
  const set = (k: string, v: string | undefined) => (v ? p.set(k, v) : p.delete(k));
  set(P.dataset, state.dataset);
  set(P.query, state.query.trim() || undefined);
  set(P.sort, state.sort.map((s) => `${s.key}:${s.dir}`).join(',') || undefined);
  set(P.cols, state.columns?.join(','));
  const ranges = Object.entries(state.ranges)
    .filter(([, r]) => hasRange(r))
    .map(([k, r]) => `${k}:${r.min ?? ''}..${r.max ?? ''}`)
    .join(';');
  set(P.range, ranges || undefined);
  const out = p.toString();
  return out ? `?${out}` : '';
}

/** Drops URL-state entries that refer to columns the dataset does not have. */
export function sanitizeStateForDataset(state: TableUrlState, dataset: BenchmarkDataset): TableUrlState {
  const keys = new Set(dataset.columns.map((c) => c.key));
  const numeric = new Set(dataset.columns.filter((c) => c.type === 'number').map((c) => c.key));
  const columns = state.columns?.filter((k) => keys.has(k));
  return {
    dataset: state.dataset,
    query: state.query,
    sort: state.sort.filter((s) => keys.has(s.key)),
    columns: columns && columns.length > 0 ? columns : undefined,
    ranges: Object.fromEntries(Object.entries(state.ranges).filter(([k]) => numeric.has(k))),
  };
}

export function defaultVisibleColumns(dataset: BenchmarkDataset): string[] {
  return dataset.columns.filter((c) => !c.defaultHidden).map((c) => c.key);
}

export function describeSort(sort: readonly SortKey[], columns: readonly BenchmarkColumn[]): string {
  if (sort.length === 0) return 'source order';
  const label = (k: string) => columns.find((c) => c.key === k)?.label ?? k;
  return sort.map((s, i) => `${i === 0 ? '' : 'then '}${label(s.key)} ${s.dir === 'asc' ? 'ascending' : 'descending'}`).join(', ');
}
