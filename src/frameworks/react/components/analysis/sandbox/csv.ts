import { dsvFormat } from 'd3';

/**
 * Local, dependency-light parsing of delimited text and JSON tables for the
 * analysis sandbox. Pure functions (no DOM): everything a visitor loads stays
 * in the browser.
 *
 * Delimited text follows RFC 4180 (quoted fields, doubled quotes, embedded
 * delimiters and newlines) via d3-dsv's `parseRows`; this module adds
 * delimiter sniffing, BOM/blank-line handling, header repair and ragged-row
 * normalisation so a messy export still loads with readable warnings.
 */

export type Delimiter = ',' | ';' | '\t' | '|';

export const DELIMITERS: ReadonlyArray<Delimiter> = [',', ';', '\t', '|'];

export const DELIMITER_NAMES: Record<Delimiter, string> = {
  ',': 'comma',
  ';': 'semicolon',
  '\t': 'tab',
  '|': 'pipe',
};

/** Header + rectangular string cells, before type inference. */
export interface RawTable {
  header: string[];
  rows: string[][];
  /** Visitor-readable notes about repairs made while parsing. */
  warnings: string[];
  /** Delimiter used (`null` for JSON). */
  delimiter: Delimiter | null;
}

export class TableParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TableParseError';
  }
}

/** Remove a UTF-8 byte-order mark. */
export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/**
 * Count delimiter characters outside double-quoted sections, per line, for the
 * first `maxLines` logical lines (a quoted newline does not end a line).
 */
function countsPerLine(text: string, delimiter: Delimiter, maxLines: number): number[] {
  const counts: number[] = [];
  let inQuotes = false;
  let current = 0;
  let lineHasContent = false;
  for (let i = 0; i < text.length && counts.length < maxLines; i += 1) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      lineHasContent = true;
    } else if (!inQuotes && (ch === '\n' || ch === '\r')) {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      if (lineHasContent) counts.push(current);
      current = 0;
      lineHasContent = false;
    } else {
      if (!inQuotes && ch === delimiter) current += 1;
      lineHasContent = true;
    }
  }
  if (lineHasContent && counts.length < maxLines) counts.push(current);
  return counts;
}

/**
 * Guess the delimiter: the candidate that appears on the header line and most
 * consistently (same count) across the first lines wins; ties prefer the
 * order comma, semicolon, tab, pipe. Falls back to comma (single column).
 */
export function sniffDelimiter(text: string, maxLines = 20): Delimiter {
  let best: Delimiter = ',';
  let bestScore = -1;
  for (const d of DELIMITERS) {
    const counts = countsPerLine(text, d, maxLines);
    if (counts.length === 0 || counts[0] === 0) continue;
    const head = counts[0];
    const consistent = counts.filter((c) => c === head).length / counts.length;
    // Consistency dominates; more columns breaks near-ties.
    const score = consistent * 1000 + Math.min(head, 999);
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

/** Make header names non-empty and unique (`column 3`, `x (2)`). */
export function repairHeader(header: ReadonlyArray<string>, warnings: string[]): string[] {
  const used = new Set<string>();
  let filled = 0;
  let renamed = 0;
  const out = header.map((raw, i) => {
    let name = raw.trim();
    if (!name) {
      name = `column ${i + 1}`;
      filled += 1;
    }
    if (used.has(name)) {
      renamed += 1;
      let k = 2;
      while (used.has(`${name} (${k})`)) k += 1;
      name = `${name} (${k})`;
    }
    used.add(name);
    return name;
  });
  if (filled) warnings.push(`${filled} empty column ${filled === 1 ? 'name was' : 'names were'} filled in.`);
  if (renamed) warnings.push(`${renamed} duplicate column ${renamed === 1 ? 'name was' : 'names were'} renamed.`);
  return out;
}

export interface ParseDelimitedOptions {
  /** Force a delimiter instead of sniffing. */
  delimiter?: Delimiter;
}

/**
 * Parse delimited text whose first non-blank row is the header. Short rows are
 * padded with empty cells and long rows truncated (both reported); fully blank
 * rows are skipped. Throws `TableParseError` when there is no header or no data.
 */
export function parseDelimited(text: string, options: ParseDelimitedOptions = {}): RawTable {
  const clean = stripBom(text);
  if (!clean.trim()) throw new TableParseError('The file is empty.');
  const delimiter = options.delimiter ?? sniffDelimiter(clean);
  const all = dsvFormat(delimiter).parseRows(clean);
  const isBlank = (row: string[]) => row.every((c) => c.trim() === '');
  const nonBlank = all.filter((row) => !isBlank(row));
  if (nonBlank.length === 0) throw new TableParseError('The file is empty.');
  const warnings: string[] = [];
  const header = repairHeader(nonBlank[0], warnings);
  const width = header.length;
  let padded = 0;
  let truncated = 0;
  const rows = nonBlank.slice(1).map((row) => {
    if (row.length === width) return row;
    if (row.length < width) {
      padded += 1;
      return [...row, ...new Array<string>(width - row.length).fill('')];
    }
    truncated += 1;
    return row.slice(0, width);
  });
  if (rows.length === 0) throw new TableParseError('The file has a header row but no data rows.');
  if (padded) warnings.push(`${padded} short ${padded === 1 ? 'row was' : 'rows were'} padded with empty cells.`);
  if (truncated) warnings.push(`${truncated} long ${truncated === 1 ? 'row was' : 'rows were'} cut to ${width} columns.`);
  return { header, rows, warnings, delimiter };
}

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean' || typeof value === 'string') return String(value);
  return JSON.stringify(value);
}

/**
 * Parse a JSON table: an array of flat records (`[{a: 1, b: "x"}, …]`, keys
 * united in first-seen order) or a column object (`{a: [1, 2], b: ["x", "y"]}`).
 * Nested values are kept as JSON text.
 */
export function parseJsonTable(text: string): RawTable {
  let data: unknown;
  try {
    data = JSON.parse(stripBom(text));
  } catch (error) {
    throw new TableParseError(`The JSON could not be parsed (${error instanceof Error ? error.message : 'syntax error'}).`);
  }
  const warnings: string[] = [];
  if (Array.isArray(data)) {
    if (data.length === 0) throw new TableParseError('The JSON array is empty.');
    const records = data.filter((d): d is Record<string, unknown> => typeof d === 'object' && d !== null && !Array.isArray(d));
    if (records.length === 0) throw new TableParseError('Expected an array of objects, e.g. [{"x": 1, "y": 2}, …].');
    if (records.length < data.length) warnings.push(`${data.length - records.length} non-object entries were skipped.`);
    const keys: string[] = [];
    const seen = new Set<string>();
    for (const r of records) {
      for (const k of Object.keys(r)) {
        if (!seen.has(k)) {
          seen.add(k);
          keys.push(k);
        }
      }
    }
    if (keys.length === 0) throw new TableParseError('The JSON objects have no fields.');
    const header = repairHeader(keys, warnings);
    const rows = records.map((r) => keys.map((k) => cellToString(r[k])));
    return { header, rows, warnings, delimiter: null };
  }
  if (typeof data === 'object' && data !== null) {
    const entries = Object.entries(data as Record<string, unknown>).filter(([, v]) => Array.isArray(v)) as Array<[string, unknown[]]>;
    if (entries.length === 0) throw new TableParseError('Expected an array of objects or an object of equal-length arrays.');
    const length = Math.max(...entries.map(([, v]) => v.length));
    if (length === 0) throw new TableParseError('The JSON columns are empty.');
    if (entries.some(([, v]) => v.length !== length)) warnings.push('Columns had different lengths; missing cells were left empty.');
    const header = repairHeader(
      entries.map(([k]) => k),
      warnings,
    );
    const rows = Array.from({ length }, (_, i) => entries.map(([, v]) => cellToString(v[i])));
    return { header, rows, warnings, delimiter: null };
  }
  throw new TableParseError('Expected an array of objects or an object of equal-length arrays.');
}

/** Choose a parser from the file name (and content, for unknown extensions). */
export function parseTableText(text: string, fileName = ''): RawTable {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.json')) return parseJsonTable(text);
  if (lower.endsWith('.tsv') || lower.endsWith('.tab')) return parseDelimited(text, { delimiter: '\t' });
  const trimmed = stripBom(text).trimStart();
  if (!lower.endsWith('.csv') && (trimmed.startsWith('[') || trimmed.startsWith('{'))) return parseJsonTable(text);
  return parseDelimited(text);
}
