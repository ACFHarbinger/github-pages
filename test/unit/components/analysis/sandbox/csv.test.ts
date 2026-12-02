import { describe, expect, it } from 'vitest';
import {
  TableParseError,
  parseDelimited,
  parseJsonTable,
  parseTableText,
  repairHeader,
  sniffDelimiter,
} from '@/src/frameworks/react/components/analysis/sandbox/csv';

describe('sniffDelimiter', () => {
  it('detects comma, semicolon, tab and pipe', () => {
    expect(sniffDelimiter('a,b,c\n1,2,3')).toBe(',');
    expect(sniffDelimiter('a;b;c\n1,5;2,5;3')).toBe(';');
    expect(sniffDelimiter('a\tb\n1\t2')).toBe('\t');
    expect(sniffDelimiter('a|b|c\n1|2|3')).toBe('|');
  });

  it('ignores delimiters inside quoted fields (including quoted newlines)', () => {
    const text = 'name;note\n"Smith, J.";"a, b, c\nd, e"\n"Doe";"x"';
    expect(sniffDelimiter(text)).toBe(';');
  });

  it('falls back to comma for a single column', () => {
    expect(sniffDelimiter('value\n1\n2')).toBe(',');
  });
});

describe('parseDelimited', () => {
  it('handles quotes, doubled quotes, embedded delimiters and newlines', () => {
    const t = parseDelimited('id,text\n1,"hello, world"\n2,"she said ""hi"""\n3,"two\nlines"');
    expect(t.header).toEqual(['id', 'text']);
    expect(t.rows).toEqual([
      ['1', 'hello, world'],
      ['2', 'she said "hi"'],
      ['3', 'two\nlines'],
    ]);
    expect(t.delimiter).toBe(',');
    expect(t.warnings).toEqual([]);
  });

  it('strips a BOM, accepts CRLF and skips blank lines', () => {
    const t = parseDelimited('﻿a,b\r\n1,2\r\n\r\n3,4\r\n\r\n');
    expect(t.header).toEqual(['a', 'b']);
    expect(t.rows).toEqual([
      ['1', '2'],
      ['3', '4'],
    ]);
  });

  it('pads short rows and truncates long rows with warnings', () => {
    const t = parseDelimited('a,b,c\n1,2\n1,2,3,4\n5,6,7');
    expect(t.rows).toEqual([
      ['1', '2', ''],
      ['1', '2', '3'],
      ['5', '6', '7'],
    ]);
    expect(t.warnings.join(' ')).toMatch(/1 short row was padded/);
    expect(t.warnings.join(' ')).toMatch(/1 long row was cut to 3 columns/);
  });

  it('respects a forced delimiter', () => {
    const t = parseDelimited('a;b\n1;2', { delimiter: ',' });
    expect(t.header).toEqual(['a;b']);
  });

  it('throws readable errors for empty input and header-only files', () => {
    expect(() => parseDelimited('')).toThrow(TableParseError);
    expect(() => parseDelimited('  \n\n')).toThrow('The file is empty.');
    expect(() => parseDelimited('a,b,c\n')).toThrow(/no data rows/);
  });
});

describe('repairHeader', () => {
  it('fills empty names and dedupes repeated ones', () => {
    const warnings: string[] = [];
    expect(repairHeader(['x', '', 'x', 'x', ' y '], warnings)).toEqual(['x', 'column 2', 'x (2)', 'x (3)', 'y']);
    expect(warnings).toHaveLength(2);
  });

  it('does not collide with an existing "(2)" name', () => {
    expect(repairHeader(['a (2)', 'a', 'a'], [])).toEqual(['a (2)', 'a', 'a (3)']);
  });
});

describe('parseJsonTable', () => {
  it('reads an array of records and unites keys in first-seen order', () => {
    const t = parseJsonTable('[{"a":1,"b":"x"},{"b":"y","c":true},{"a":null,"d":{"k":1}}]');
    expect(t.header).toEqual(['a', 'b', 'c', 'd']);
    expect(t.rows).toEqual([
      ['1', 'x', '', ''],
      ['', 'y', 'true', ''],
      ['', '', '', '{"k":1}'],
    ]);
    expect(t.delimiter).toBeNull();
  });

  it('reads a column object and warns on unequal lengths', () => {
    const t = parseJsonTable('{"x":[1,2,3],"y":[4,5]}');
    expect(t.rows).toEqual([
      ['1', '4'],
      ['2', '5'],
      ['3', ''],
    ]);
    expect(t.warnings[0]).toMatch(/different lengths/);
  });

  it('rejects malformed or unsupported JSON with readable messages', () => {
    expect(() => parseJsonTable('{"a": [1,')).toThrow(/could not be parsed/);
    expect(() => parseJsonTable('[]')).toThrow(/empty/);
    expect(() => parseJsonTable('[1,2,3]')).toThrow(/array of objects/);
    expect(() => parseJsonTable('42')).toThrow(/array of objects/);
  });
});

describe('parseTableText', () => {
  it('routes by extension and content', () => {
    expect(parseTableText('[{"a":1}]', 'data.json').header).toEqual(['a']);
    expect(parseTableText('a\tb\n1\t2', 'data.tsv').header).toEqual(['a', 'b']);
    expect(parseTableText('[{"a":1}]', 'paste.txt').header).toEqual(['a']);
    expect(parseTableText('a,b\n1,2', 'data.csv').header).toEqual(['a', 'b']);
  });
});
