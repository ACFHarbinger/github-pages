import React from 'react';
import os from 'os';
import path from 'path';
import { readFileSync } from 'fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import NotebookViewer from '@/src/frameworks/react/components/analysis/notebooks/NotebookViewer';
import { NotebookDocument } from '@/src/frameworks/react/components/analysis/notebooks/NotebookDocument';
import { listNotebooks, loadNotebook } from '@/src/frameworks/react/components/analysis/notebooks/load';
import type { NotebookDoc, NotebookIndexEntry } from '@/src/frameworks/react/components/analysis/notebooks/types';
import NotebookPage, { generateMetadata, generateStaticParams } from '@/app/lab/notebooks/[name]/page';
import NotebooksIndexPage, { metadata as indexMetadata } from '@/app/lab/notebooks/page';
import { vizLoaders } from '@/src/demos/registry/viz';
import { vizMeta } from '@/src/demos/meta/viz';

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));

const stats = { cells: 3, codeCells: 2, markdownCells: 1, outputs: 2, images: 1, errors: 1, dropped: 0 };
const entries: NotebookIndexEntry[] = [
  { name: 'graphs', title: 'Graph notebook', description: 'Knowledge graphs.', status: 'draft', stats },
  { name: 'bandits', title: 'Bandit notebook', description: 'Exploration.', status: 'draft', stats: { ...stats, errors: 0 } },
];

const doc: NotebookDoc = {
  name: 'graphs',
  title: 'Graph notebook',
  description: 'Knowledge graphs.',
  status: 'draft',
  draftReason: 'Outputs pending author review.',
  sourcePath: 'notebooks/graphs.ipynb',
  language: 'python',
  codeTheme: 'github-dark',
  stats,
  cells: [
    { type: 'markdown', html: '<h2>Intro</h2><p>Hello <strong>world</strong></p>' },
    {
      type: 'code',
      index: 1,
      executionCount: 7,
      source: 'print(1)\nx = 2',
      tokens: [[['print', '#79B8FF'], ['(1)']], [['x = 2']]],
      outputs: [
        { type: 'stream', name: 'stdout', text: '1\n' },
        { type: 'image', src: '/data/notebooks/graphs/1-1.png', alt: 'A tiny chart.', width: 10, height: 5 },
        { type: 'error', ename: 'KeyError', evalue: "'k'", traceback: 'Traceback line' },
        { type: 'omitted', reason: 'A widget is not shown on the web.' },
      ],
    },
  ],
};

function mockFetch(body: unknown, status = 200) {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('notebook-viewer demo', () => {
  it('lists exported notebooks as drafts with links and counts', async () => {
    const fetchMock = mockFetch({ notebooks: entries });
    render(<NotebookViewer mode="embed" />);
    expect(screen.getByText(/Loading notebooks/)).toBeInTheDocument();
    const list = await screen.findByRole('list', { name: 'Exported notebooks' });
    expect(fetchMock).toHaveBeenCalledWith('/data/notebooks/index.json', expect.anything());
    expect(screen.getByRole('heading', { name: 'Notebook results viewer' })).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent(/Draft:.*pending review/);
    expect(within(list).getByRole('link', { name: 'Graph notebook' })).toHaveAttribute('href', '/lab/notebooks/graphs');
    expect(within(list).getAllByText('Draft')).toHaveLength(2);
    expect(within(list).getByText('Recorded errors')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('2 notebooks available.');
  });

  it('filters the list from the keyboard-usable search box and shows an empty match', async () => {
    mockFetch({ notebooks: entries });
    render(<NotebookViewer mode="full" />);
    await screen.findByRole('list', { name: 'Exported notebooks' });
    fireEvent.change(screen.getByLabelText('Filter notebooks'), { target: { value: 'explor' } });
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveTextContent('1 notebook of 2 match “explor”.');
    fireEvent.change(screen.getByLabelText('Filter notebooks'), { target: { value: 'zzz' } });
    expect(screen.getByText('No notebooks match that filter.')).toBeInTheDocument();
  });

  it('shows empty and error states', async () => {
    mockFetch({ notebooks: [] });
    const { unmount } = render(<NotebookViewer mode="embed" />);
    expect(await screen.findByText('No notebooks have been exported yet.')).toBeInTheDocument();
    unmount();
    mockFetch({}, 500);
    render(<NotebookViewer mode="embed" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('HTTP 500');
  });

  it('is registered with a lazy loader and real references', async () => {
    const mod = await vizLoaders['notebook-viewer']!();
    expect(mod.default).toBe(NotebookViewer);
    vizMeta['notebook-viewer']?.references?.forEach((r) => expect(r.url).toMatch(/^https:\/\//));
  });
});

describe('NotebookDocument', () => {
  it('renders markdown, collapsible highlighted code, outputs, figures and errors', () => {
    const { container } = render(<NotebookDocument doc={doc} />);
    expect(screen.getByRole('heading', { name: 'Intro' })).toBeInTheDocument();
    const cell = screen.getByRole('group', { name: 'Code cell 1' });
    const details = cell.querySelector('details')!;
    expect(details.open).toBe(false);
    expect(within(cell).getByText('Code cell 1 (2 lines)')).toBeInTheDocument();
    expect(within(cell).getByText('In [7]')).toBeInTheDocument();
    const token = within(cell).getByText('print');
    expect(token).toHaveStyle({ color: '#79B8FF' });
    expect(screen.getByLabelText('Code cell 1 source').tagName).toBe('PRE');
    expect(screen.getByLabelText('Code cell 1 text output')).toHaveTextContent('1');
    const img = screen.getByRole('img', { name: 'A tiny chart.' });
    expect(img).toHaveAttribute('src', '/data/notebooks/graphs/1-1.png');
    expect(img).toHaveAttribute('width', '10');
    expect(screen.getByText(/Error recorded when the notebook ran:/).parentElement).toHaveTextContent("KeyError: 'k'");
    expect(screen.getByText('A widget is not shown on the web.')).toBeInTheDocument();
    expect(container.querySelector('script')).toBeNull();
  });

  it('handles a notebook without cells', () => {
    render(<NotebookDocument doc={{ ...doc, cells: [], stats: { ...stats, cells: 0 } }} />);
    expect(screen.getByText('This notebook has no cells.')).toBeInTheDocument();
  });
});

describe('notebook routes and loaders', () => {
  it('returns empty results when nothing was exported', () => {
    const missing = path.join(os.tmpdir(), 'no-such-notebook-dir');
    expect(listNotebooks(missing)).toEqual({ notebooks: [] });
    expect(loadNotebook('graphs', missing)).toBeNull();
    expect(loadNotebook('../secrets')).toBeNull();
  });

  it('exports knowledge-graphs as a draft without local paths', () => {
    const { notebooks } = listNotebooks();
    expect(notebooks.map((n) => n.name)).toContain('knowledge-graphs');
    notebooks.forEach((n) => expect(n.status).toBe('draft'));
    const raw = readFileSync(path.join(process.cwd(), 'public/data/notebooks/knowledge-graphs.json'), 'utf8');
    expect(raw).not.toMatch(/\/home\/|\/Users\/|ipykernel_\d+|\u001b\[/);
    expect(loadNotebook('knowledge-graphs')?.status).toBe('draft');
  });

  it('prerenders each notebook page with a draft banner and noindex', async () => {
    expect(generateStaticParams()).toContainEqual({ name: 'knowledge-graphs' });
    const meta = await generateMetadata({ params: Promise.resolve({ name: 'knowledge-graphs' }) });
    expect(meta.robots).toEqual({ index: false, follow: true });
    render(await NotebookPage({ params: Promise.resolve({ name: 'knowledge-graphs' }) }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Research knowledge graph');
    expect(screen.getByRole('note')).toHaveTextContent(/^Draft:.*pending author review/);
    expect(screen.getAllByRole('img').length).toBeGreaterThan(0);
    await expect(NotebookPage({ params: Promise.resolve({ name: 'unknown' }) })).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('lists notebooks on the noindex index page', () => {
    expect(indexMetadata.robots).toEqual({ index: false, follow: true });
    render(<NotebooksIndexPage />);
    expect(screen.getByRole('link', { name: /Research knowledge graph/ })).toHaveAttribute('href', '/lab/notebooks/knowledge-graphs');
  });
});
