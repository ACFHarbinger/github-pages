import { csvFormatRows } from 'd3';
import { describe } from '@/src/utils/stats/descriptive';
import type { DataTable } from './infer';
import { parseTableText } from './csv';
import { inferTable } from './infer';

/** Files larger than this are refused before reading (everything stays in memory, on the device). */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export const ACCEPTED_EXTENSIONS = ['.csv', '.tsv', '.tab', '.txt', '.json'] as const;

/** Visitor-readable size, e.g. "12.4 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Reason a file is refused before reading, or `null` if it may be read. */
export function checkFile(file: { name: string; size: number }): string | null {
  if (file.size > MAX_FILE_BYTES) {
    return `“${file.name}” is ${formatBytes(file.size)}; the sandbox reads files up to ${formatBytes(MAX_FILE_BYTES)}.`;
  }
  if (file.size === 0) return `“${file.name}” is empty.`;
  const lower = file.name.toLowerCase();
  const dot = lower.lastIndexOf('.');
  const ext = dot >= 0 ? lower.slice(dot) : '';
  if (ext && !(ACCEPTED_EXTENSIONS as ReadonlyArray<string>).includes(ext)) {
    return `“${file.name}” is not a CSV, TSV or JSON file.`;
  }
  return null;
}

/** Read a File as text with FileReader (never uploaded anywhere). */
export function readFileText(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('The file could not be read.'));
    reader.readAsText(file);
  });
}

/** Parse + infer in one step (throws TableParseError on unusable input). */
export function loadTable(text: string, fileName: string, displayName = fileName): DataTable {
  return inferTable(parseTableText(text, fileName), displayName);
}

export interface SummaryRow {
  name: string;
  kind: string;
  count: number;
  missing: number;
  distinct: number;
  mean: number | null;
  std: number | null;
  min: number | null;
  median: number | null;
  max: number | null;
  top: string | null;
}

/** Per-column summary (pandas `describe(include='all')`-like). */
export function summarize(table: DataTable): SummaryRow[] {
  return table.columns.map((c) => {
    const base = { name: c.name, kind: c.kind, count: table.rowCount - c.missing, missing: c.missing, distinct: c.distinct };
    if (c.kind === 'numeric') {
      const d = describe(c.numbers);
      const nn = (v: number) => (Number.isFinite(v) ? v : null);
      return { ...base, mean: nn(d.mean), std: nn(d.std), min: nn(d.min), median: nn(d.median), max: nn(d.max), top: null };
    }
    return { ...base, mean: null, std: null, min: null, median: null, max: null, top: c.top ? `${c.top.value} (${c.top.count})` : null };
  });
}

/**
 * Spreadsheet-safe cell: text that a spreadsheet would read as a formula
 * (leading = + - @ tab or CR) is prefixed with an apostrophe. Numbers pass through.
 */
export function safeCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  return /^[=+\-@\t\r]/.test(value) && !/^[+-]?(\d|\.\d)/.test(value) ? `'${value}` : value;
}

/** RFC 4180 CSV text from a header and rows. */
export function toCsv(header: ReadonlyArray<string>, rows: ReadonlyArray<ReadonlyArray<string | number | null | undefined>>): string {
  return csvFormatRows([header.map((h) => safeCell(h)), ...rows.map((r) => r.map((v) => safeCell(v)))]);
}

export function summaryCsv(rows: ReadonlyArray<SummaryRow>): string {
  return toCsv(
    ['column', 'type', 'count', 'missing', 'distinct', 'mean', 'std', 'min', 'median', 'max', 'most_frequent'],
    rows.map((r) => [r.name, r.kind, r.count, r.missing, r.distinct, r.mean, r.std, r.min, r.median, r.max, r.top]),
  );
}

/** File-name-safe slug for exports. */
export function exportName(base: string, suffix: string): string {
  const stem = base.replace(/\.[a-z0-9]+$/i, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'data';
  return `${stem}-${suffix}.csv`;
}
