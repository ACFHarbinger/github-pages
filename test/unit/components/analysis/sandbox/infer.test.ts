import { describe, expect, it } from 'vitest';
import { parseDelimited } from '@/src/frameworks/react/components/analysis/sandbox/csv';
import {
  MISSING_GROUP,
  completeRows,
  groupLabels,
  groupOrder,
  groupingColumns,
  inferColumn,
  inferTable,
  isMissingToken,
  numericColumns,
  parseNumber,
} from '@/src/frameworks/react/components/analysis/sandbox/infer';
import { checkFile, exportName, loadTable, safeCell, summarize, summaryCsv, toCsv, MAX_FILE_BYTES } from '@/src/frameworks/react/components/analysis/sandbox/analysis';
import { PENGUINS_CSV } from '@/src/frameworks/react/components/analysis/sandbox/penguinsData';
import { SAMPLE_DATASETS } from '@/src/frameworks/react/components/analysis/sandbox/samples';

describe('parseNumber / isMissingToken', () => {
  it('accepts plain decimals and rejects everything else', () => {
    expect(parseNumber(' 3.5 ')).toBe(3.5);
    expect(parseNumber('-2e3')).toBe(-2000);
    expect(parseNumber('.5')).toBe(0.5);
    expect(parseNumber('+7.')).toBe(7);
    for (const bad of ['1,234', '0x10', 'Infinity', '1e', '', 'abc', '3 kg']) expect(parseNumber(bad)).toBeNull();
  });

  it('treats NA-style tokens as missing, case-insensitively', () => {
    for (const t of ['', ' ', 'NA', 'n/a', 'NaN', 'null', 'None', '-', '?', '#N/A']) expect(isMissingToken(t)).toBe(true);
    expect(isMissingToken('0')).toBe(false);
  });
});

describe('inferColumn', () => {
  it('infers numeric columns and counts missing tokens', () => {
    const { column, warning } = inferColumn('x', ['1', 'NA', '2.5', '', '-3']);
    expect(column.kind).toBe('numeric');
    expect(column.numbers).toEqual([1, null, 2.5, null, -3]);
    expect(column.missing).toBe(2);
    expect(warning).toBeNull();
  });

  it('tolerates up to 5% junk in a numeric column and reports it', () => {
    const cells = [...Array.from({ length: 39 }, (_, i) => String(i)), 'oops'];
    const { column, warning } = inferColumn('v', cells);
    expect(column.kind).toBe('numeric');
    expect(column.missing).toBe(1);
    expect(warning).toMatch(/1 non-numeric cell was treated as missing/);
  });

  it('infers categorical (few distinct) vs text (mostly unique)', () => {
    expect(inferColumn('s', ['a', 'b', 'a', 'b', 'a', 'c']).column.kind).toBe('categorical');
    expect(inferColumn('b', ['true', 'false', 'true', 'true']).column.categories).toEqual(['true', 'false']);
    expect(inferColumn('id', ['u1', 'u2', 'u3', 'u4', 'u5']).column.kind).toBe('text');
    expect(inferColumn('d', ['2024-01-01', '2024-01-02', '2024-01-03']).column.kind).toBe('text');
  });

  it('marks an all-missing column as text with no distinct values', () => {
    const { column } = inferColumn('e', ['', 'NA', '']);
    expect(column.kind).toBe('text');
    expect(column.missing).toBe(3);
    expect(column.distinct).toBe(0);
  });
});

describe('inferTable + helpers', () => {
  const table = inferTable(parseDelimited('a,b,g\n1,2,x\n2,NA,y\n3,6,x\n4,8,\n'), 't');

  it('types every column and keeps parse warnings', () => {
    expect(table.columns.map((c) => c.kind)).toEqual(['numeric', 'numeric', 'categorical']);
    expect(numericColumns(table).map((c) => c.name)).toEqual(['a', 'b']);
    expect(table.rowCount).toBe(4);
  });

  it('builds listwise-complete matrices', () => {
    const r = completeRows(table, ['a', 'b']);
    expect(r.rows).toEqual([
      [1, 2],
      [3, 6],
      [4, 8],
    ]);
    expect(r.index).toEqual([0, 2, 3]);
    expect(r.dropped).toBe(1);
    expect(() => completeRows(table, ['g'])).toThrow(/not a numeric column/);
  });

  it('labels groups with a stable order that includes (missing)', () => {
    const g = table.columns[2];
    expect(groupOrder(g)).toEqual(['x', 'y', MISSING_GROUP]);
    expect(groupLabels(table, 'g')).toEqual(['x', 'y', 'x', MISSING_GROUP]);
    expect(groupingColumns(table).map((c) => c.name)).toEqual(['g']);
  });

  it('summarizes columns and exports CSV', () => {
    const rows = summarize(table);
    expect(rows[0]).toMatchObject({ name: 'a', kind: 'numeric', count: 4, missing: 0, mean: 2.5, min: 1, max: 4 });
    expect(rows[2]).toMatchObject({ name: 'g', kind: 'categorical', top: 'x (2)', mean: null });
    const csv = summaryCsv(rows);
    expect(csv.split('\n')[0]).toBe('column,type,count,missing,distinct,mean,std,min,median,max,most_frequent');
    expect(csv.split('\n')).toHaveLength(4);
  });
});

describe('export and file guards', () => {
  it('neutralises spreadsheet formulas but keeps numbers and signed numerics', () => {
    expect(safeCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(safeCell('@cmd')).toBe("'@cmd");
    expect(safeCell('-x')).toBe("'-x");
    expect(safeCell('-1.5')).toBe('-1.5');
    expect(safeCell(-2)).toBe('-2');
    expect(safeCell(NaN)).toBe('');
    expect(toCsv(['a', 'b'], [['x,y', 1]])).toBe('a,b\n"x,y",1');
  });

  it('refuses oversized, empty and unsupported files before reading', () => {
    expect(checkFile({ name: 'big.csv', size: MAX_FILE_BYTES + 1 })).toMatch(/up to 10\.0 MB/);
    expect(checkFile({ name: 'e.csv', size: 0 })).toMatch(/empty/);
    expect(checkFile({ name: 'pic.png', size: 10 })).toMatch(/not a CSV/);
    expect(checkFile({ name: 'ok.json', size: 10 })).toBeNull();
    expect(checkFile({ name: 'noext', size: 10 })).toBeNull();
  });

  it('builds safe export file names', () => {
    expect(exportName('My Data (v2).csv', 'summary')).toBe('my-data-v2-summary.csv');
    expect(exportName('', 'pca')).toBe('data-pca.csv');
  });
});

describe('sample datasets', () => {
  it('parses Palmer Penguins with NA as missing (numeric columns stay numeric)', () => {
    const t = loadTable(PENGUINS_CSV, 'penguins.csv');
    expect(t.rowCount).toBe(344);
    const kinds = Object.fromEntries(t.columns.map((c) => [c.name, c.kind]));
    expect(kinds).toMatchObject({
      species: 'categorical',
      island: 'categorical',
      bill_length_mm: 'numeric',
      body_mass_g: 'numeric',
      sex: 'categorical',
      year: 'numeric',
    });
    expect(t.columns.find((c) => c.name === 'bill_length_mm')?.missing).toBe(2);
    expect(t.columns.find((c) => c.name === 'sex')?.missing).toBe(11);
  });

  it('loads every sample with a license and https sources', async () => {
    for (const s of SAMPLE_DATASETS) {
      const t = loadTable(await s.load(), s.fileName);
      expect(t.rowCount).toBeGreaterThan(0);
      expect(s.license).toBeTruthy();
      for (const src of s.sources) expect(src.url).toMatch(/^https:\/\//);
    }
  });
});
