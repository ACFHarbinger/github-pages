import { readFileSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  BenchmarkDataError,
  bestInColumns,
  csvEscape,
  describeSort,
  filterRows,
  formatCell,
  parseUrlState,
  sanitizeStateForDataset,
  serializeUrlState,
  sortRows,
  toCsv,
  toggleSort,
  validateDataset,
  validateIndex,
  type BenchmarkColumn,
  type BenchmarkDataset,
} from '@/src/frameworks/react/components/analysis/benchmarks/table';

const SRC = 'https://example.org/table';
const cols: BenchmarkColumn[] = [
  { key: 'method', label: 'Method', type: 'text' },
  { key: 'family', label: 'Family', type: 'text' },
  { key: 'obj', label: 'Objective', type: 'number', decimals: 2, best: 'min' },
  { key: 'gap', label: 'Gap', type: 'number', decimals: 2, unit: '%', best: 'min' },
];
const rows = [
  { method: 'B', family: 'x', obj: 3.9, gap: 1.5, source: SRC },
  { method: 'A', family: 'y', obj: 3.84, gap: 0, source: SRC },
  { method: 'C', family: 'x', obj: null, gap: null, source: SRC },
  { method: 'D', family: 'y', obj: 3.84, gap: 0.08, source: SRC, note: 'quoted' },
];
const dataset: BenchmarkDataset = {
  id: 'fixture',
  title: 'Fixture',
  description: '',
  synthetic: true,
  verified: '2026-12-02',
  citation: { title: 'Fixture', url: SRC },
  columns: cols,
  rows,
};

describe('validateDataset', () => {
  it('accepts a well-formed dataset', () => {
    expect(validateDataset(JSON.parse(JSON.stringify(dataset))).id).toBe('fixture');
  });

  it('rejects rows without an https source', () => {
    const bad = { ...dataset, rows: [{ method: 'A', obj: 1 }] };
    expect(() => validateDataset(bad)).toThrow(BenchmarkDataError);
    const http = { ...dataset, rows: [{ method: 'A', obj: 1, source: 'http://example.org' }] };
    expect(() => validateDataset(http)).toThrow(/https source/);
  });

  it('rejects wrong cell types, reserved keys and best on text columns', () => {
    expect(() => validateDataset({ ...dataset, rows: [{ method: 'A', obj: '3', source: SRC }] })).toThrow(/finite number/);
    expect(() => validateDataset({ ...dataset, columns: [{ key: 'source', label: 'S', type: 'text' }] })).toThrow(/reserved/);
    expect(() => validateDataset({ ...dataset, columns: [{ key: 'm', label: 'M', type: 'text', best: 'min' }] })).toThrow(/best/);
    expect(() => validateDataset(null)).toThrow(/object/);
  });
});

describe('published datasets in public/data/benchmarks', () => {
  const dir = path.join(process.cwd(), 'public/data/benchmarks');
  const index = validateIndex(JSON.parse(readFileSync(path.join(dir, 'index.json'), 'utf8')));

  it('lists at least one dataset', () => {
    expect(index.datasets.length).toBeGreaterThan(0);
  });

  it.each(index.datasets.map((d) => [d.id, d.file]))('%s is valid, cites a source and links every row', (id, file) => {
    const ds = validateDataset(JSON.parse(readFileSync(path.join(dir, file), 'utf8')));
    expect(ds.id).toBe(id);
    expect(ds.rows.length).toBeGreaterThan(0);
    for (const row of ds.rows) expect(row.source).toMatch(/^https:\/\//);
  });

  it('keeps the spot-checked TSPLIB optimum for berlin52', () => {
    const ds = validateDataset(JSON.parse(readFileSync(path.join(dir, 'tsplib-symmetric.json'), 'utf8')));
    expect(ds.rows.find((r) => r.instance === 'berlin52')?.optimalLength).toBe(7542);
  });
});

describe('sorting', () => {
  it('toggleSort flips the primary key and pushes earlier keys back as tie-breakers', () => {
    let sort = toggleSort([], cols[2]);
    expect(sort).toEqual([{ key: 'obj', dir: 'asc' }]);
    sort = toggleSort(sort, cols[0]);
    expect(sort).toEqual([
      { key: 'method', dir: 'asc' },
      { key: 'obj', dir: 'asc' },
    ]);
    sort = toggleSort(sort, cols[0]);
    expect(sort[0]).toEqual({ key: 'method', dir: 'desc' });
    sort = toggleSort(toggleSort(sort, cols[1]), cols[3]);
    expect(sort.map((s) => s.key)).toEqual(['gap', 'family', 'method']);
  });

  it('sorts by several keys, stable, with missing values last in both directions', () => {
    const asc = sortRows(rows, [{ key: 'obj', dir: 'asc' }, { key: 'method', dir: 'desc' }]);
    expect(asc.map((r) => r.method)).toEqual(['D', 'A', 'B', 'C']);
    const desc = sortRows(rows, [{ key: 'obj', dir: 'desc' }]);
    expect(desc.map((r) => r.method)).toEqual(['B', 'A', 'D', 'C']);
    expect(sortRows(rows, []).map((r) => r.method)).toEqual(['B', 'A', 'C', 'D']);
  });

  it('describes the sort in words', () => {
    expect(describeSort([], cols)).toBe('source order');
    expect(describeSort([{ key: 'gap', dir: 'asc' }, { key: 'method', dir: 'desc' }], cols)).toBe('Gap ascending, then Method descending');
  });
});

describe('filtering and best values', () => {
  it('filters by case-insensitive text over visible columns and notes', () => {
    expect(filterRows(rows, cols, { query: 'Y', ranges: {} }).map((r) => r.method)).toEqual(['A', 'D']);
    expect(filterRows(rows, cols, { query: 'quoted', ranges: {} }).map((r) => r.method)).toEqual(['D']);
    expect(filterRows(rows, [cols[0]], { query: 'y', ranges: {} })).toHaveLength(0);
  });

  it('applies inclusive numeric ranges and drops rows with missing values', () => {
    expect(filterRows(rows, cols, { query: '', ranges: { gap: { min: 0, max: 0.1 } } }).map((r) => r.method)).toEqual(['A', 'D']);
    expect(filterRows(rows, cols, { query: '', ranges: { obj: { min: 3.85 } } }).map((r) => r.method)).toEqual(['B']);
    expect(filterRows(rows, cols, { query: '', ranges: { obj: {} } })).toHaveLength(4);
  });

  it('marks every tie for the best value per column', () => {
    const best = bestInColumns(rows, cols);
    expect([...best.obj]).toEqual([1, 3]);
    expect([...best.gap]).toEqual([1]);
    expect(best.method).toBeUndefined();
    expect([...bestInColumns([], cols).obj]).toEqual([]);
  });

  it('formats numbers with fixed decimals, grouping and units', () => {
    expect(formatCell(1234.5, { key: 'n', label: 'n', type: 'number', decimals: 0 })).toBe('1,235');
    expect(formatCell(0.08, cols[3])).toBe('0.08%');
    expect(formatCell(null, cols[3])).toBe('');
    expect(formatCell('x', cols[0])).toBe('x');
  });
});

describe('CSV export', () => {
  it('escapes quotes, commas and formula-looking text', () => {
    expect(csvEscape('a,b')).toBe('"a,b"');
    expect(csvEscape('say "hi"')).toBe('"say ""hi"""');
    expect(csvEscape('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvEscape(-1.5)).toBe('-1.5');
    expect(csvEscape(null)).toBe('');
  });

  it('writes a header with units plus source columns and raw values', () => {
    const csv = toCsv(rows.slice(0, 2), [cols[0], cols[3]]);
    expect(csv).toBe(`Method,Gap (%),Source,Source note\r\nB,1.5,${SRC},\r\nA,0,${SRC},\r\n`);
  });
});

describe('URL state', () => {
  it('round-trips through the query string and keeps unrelated params', () => {
    const state = {
      dataset: 'kool',
      query: 'AM sampling',
      sort: [{ key: 'gap', dir: 'asc' as const }, { key: 'method', dir: 'desc' as const }],
      columns: ['method', 'gap'],
      ranges: { gap: { min: 0, max: 2.5 }, obj: { max: 4 } },
    };
    const qs = serializeUrlState(state, '?theme=dark');
    expect(qs).toContain('theme=dark');
    expect(parseUrlState(qs)).toEqual(state);
  });

  it('ignores malformed params and drops unknown columns for a dataset', () => {
    const parsed = parseUrlState('?bts=gap:sideways,obj:desc&btr=gap:abc..;nope&btc=');
    expect(parsed.sort).toEqual([{ key: 'obj', dir: 'desc' }]);
    expect(parsed.ranges).toEqual({});
    expect(parsed.columns).toBeUndefined();
    const clean = sanitizeStateForDataset(
      { query: '', sort: [{ key: 'zzz', dir: 'asc' }], columns: ['zzz'], ranges: { method: { min: 1 }, gap: { min: 1 } } },
      dataset,
    );
    expect(clean).toEqual({ dataset: undefined, query: '', sort: [], columns: undefined, ranges: { gap: { min: 1 } } });
    expect(serializeUrlState({ query: ' ', sort: [], ranges: {} })).toBe('');
  });
});
