// @vitest-environment node
import { readFileSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  cleanText,
  convertNotebook,
  indexEntry,
  pngSize,
  redactPaths,
  sanitizeHtml,
  stripAnsi,
} from '@/scripts/notebooks/convert.mjs';
import type { NotebookCell, NotebookDoc, NotebookOutput } from '@/src/frameworks/react/components/analysis/notebooks/types';

const fixture = JSON.parse(readFileSync(path.join(__dirname, 'fixtures/sample.ipynb'), 'utf8'));
const entry = { name: 'sample', title: 'Sample', description: 'Fixture', imageAlt: { '1-2': 'A one-pixel test image.' } };

async function convert() {
  const { doc, images } = await convertNotebook(fixture, entry);
  return { doc: doc as unknown as NotebookDoc, images };
}

const codeCell = (doc: NotebookDoc) => doc.cells.find((c): c is Extract<NotebookCell, { type: 'code' }> => c.type === 'code')!;
const outputsOf = (doc: NotebookDoc, type: NotebookOutput['type']) => codeCell(doc).outputs.filter((o) => o.type === type);

describe('notebook text helpers', () => {
  it('strips ANSI codes and redacts local paths', () => {
    expect(stripAnsi('\u001b[0;31mErr\u001b[0m')).toBe('Err');
    expect(redactPaths('/home/bob/x.py and /Users/eve/y and C:\\Users\\Kim\\z')).toBe('~/x.py and ~/y and ~\\z');
    expect(redactPaths('/tmp/ipykernel_14744/2017093661.py:10')).toBe('<ipython-input>:10');
    const long = cleanText('x'.repeat(30), 10);
    expect(long.truncated).toBe(true);
    expect(long.text).toMatch(/^x{10}\n… \[output truncated: 20 more characters\]$/);
  });

  it('reads PNG dimensions and rejects non-PNG data', () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
    expect(pngSize(png)).toEqual({ width: 1, height: 1 });
    expect(pngSize(Buffer.from('not a png at all, really not'))).toBeNull();
  });

  it('sanitizes HTML: no scripts, handlers, styles or javascript/data URLs', async () => {
    const html = await sanitizeHtml('<p onclick="x()" style="color:red">hi<script>alert(1)</script><a href="javascript:alert(1)">a</a><img src="data:image/png;base64,AA"></p>');
    expect(html).not.toMatch(/script|onclick|style=|javascript:|data:/);
    expect(html).toContain('hi');
  });
});

describe('convertNotebook (fixture)', () => {
  it('renders Markdown cells to sanitized HTML with GFM tables', async () => {
    const { doc } = await convert();
    const md = doc.cells[0];
    expect(md.type).toBe('markdown');
    const html = (md as Extract<NotebookCell, { type: 'markdown' }>).html;
    expect(html).toContain('<h1>Fixture</h1>');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<table>');
    expect(html).toContain('href="https://example.org"');
    expect(html).not.toMatch(/<script|onerror|javascript:/);
  });

  it('keeps code as plain source plus color tokens, with paths redacted', async () => {
    const { doc } = await convert();
    const cell = codeCell(doc);
    expect(cell.index).toBe(1);
    expect(cell.executionCount).toBe(3);
    expect(cell.source).toBe("import numpy as np\nprint(open('~/data.csv'))");
    expect(cell.tokens).toHaveLength(2);
    expect(cell.tokens.flat().map(([t]) => t).join('')).toBe(cell.source.replace('\n', ''));
    cell.tokens.flat().forEach(([, color]) => color === undefined || expect(color).toMatch(/^#[0-9a-f]{3,8}$/i));
  });

  it('cleans stream output and keeps stderr separate', async () => {
    const { doc } = await convert();
    const streams = outputsOf(doc, 'stream') as Extract<NotebookOutput, { type: 'stream' }>[];
    expect(streams[0]).toMatchObject({ name: 'stdout', text: 'red saved to ~/project/out.png\n' });
    expect(streams[1]).toMatchObject({ name: 'stderr', text: '<ipython-input>:1: Warning\n' });
  });

  it('writes PNG outputs as files with dimensions and alt text, and drops undecodable images', async () => {
    const { doc, images } = await convert();
    expect(images).toHaveLength(1);
    expect(images[0].file).toBe('1-2.png');
    expect(outputsOf(doc, 'image')[0]).toEqual({ type: 'image', src: '/data/notebooks/sample/1-2.png', alt: 'A one-pixel test image.', width: 1, height: 1 });
    const omitted = outputsOf(doc, 'omitted') as Extract<NotebookOutput, { type: 'omitted' }>[];
    expect(omitted.map((o) => o.reason)).toEqual([
      expect.stringContaining('application/vnd.jupyter.widget-view+json'),
      'An image output could not be decoded and was left out.',
    ]);
  });

  it('sanitizes HTML outputs and keeps plain-text results and errors', async () => {
    const { doc } = await convert();
    const html = (outputsOf(doc, 'html')[0] as Extract<NotebookOutput, { type: 'html' }>).html;
    expect(html).toContain('<table>');
    expect(html).not.toMatch(/onclick|<script|style=|javascript:|data:image/);
    expect(outputsOf(doc, 'text')).toEqual([{ type: 'text', text: '42' }]);
    expect(outputsOf(doc, 'error')[0]).toEqual({
      type: 'error',
      ename: 'ValueError',
      evalue: 'bad value',
      traceback: 'ValueError Traceback\nFile ~/lib.py:3',
    });
  });

  it('records stats, always marks the notebook as a draft, and is deterministic', async () => {
    const { doc } = await convert();
    expect(doc.status).toBe('draft');
    expect(doc.stats).toEqual({ cells: 4, codeCells: 2, markdownCells: 1, outputs: 8, images: 1, errors: 1, dropped: 2 });
    expect(doc.cells[3]).toEqual({ type: 'raw', text: 'raw text' });
    expect(indexEntry(doc)).toEqual({ name: 'sample', title: 'Sample', description: 'Fixture', status: 'draft', stats: doc.stats });
    const again = await convert();
    expect(JSON.stringify(again.doc)).toBe(JSON.stringify(doc));
  });

  it('rejects non-notebooks, old formats and unsafe names', async () => {
    await expect(convertNotebook({}, entry)).rejects.toThrow(/no cells array/);
    await expect(convertNotebook({ nbformat: 3, cells: [] }, entry)).rejects.toThrow(/nbformat 3/);
    await expect(convertNotebook({ cells: [] }, { ...entry, name: '../evil' })).rejects.toThrow(/kebab-case/);
  });
});
