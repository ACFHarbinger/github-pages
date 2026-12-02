import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import BenchmarkTable from '@/src/frameworks/react/components/analysis/benchmarks/BenchmarkTable';
import { vizLoaders } from '@/src/demos/registry/viz';
import { vizMeta } from '@/src/demos/meta/viz';

const SRC = 'https://example.org/paper';
const methods = {
  id: 'methods',
  title: 'Methods fixture',
  description: 'A fixture comparing methods.',
  synthetic: true,
  verified: '2026-12-02',
  citation: { title: 'Fixture paper', url: SRC },
  notes: ['Fixture note.'],
  columns: [
    { key: 'method', label: 'Method', type: 'text' },
    { key: 'obj', label: 'Objective', type: 'number', decimals: 2, best: 'min' },
    { key: 'gap', label: 'Gap', type: 'number', decimals: 2, unit: '%', best: 'min' },
    { key: 'extra', label: 'Extra', type: 'text', defaultHidden: true },
  ],
  rows: [
    { method: 'Beta', obj: 3.9, gap: 1.5, extra: 'e1', source: SRC, sourceNote: 'Table 1' },
    { method: 'Alpha', obj: 3.84, gap: 0, extra: 'e2', source: SRC, sourceNote: 'Table 1' },
    { method: 'Gamma', obj: 4.5, gap: 17.2, extra: 'e3', source: SRC, sourceNote: 'Table 1' },
  ],
};
const instances = {
  ...methods,
  id: 'instances',
  title: 'Instances fixture',
  synthetic: false,
  columns: [
    { key: 'instance', label: 'Instance', type: 'text' },
    { key: 'nodes', label: 'Nodes', type: 'number', decimals: 0 },
  ],
  rows: [{ instance: 'berlin52', nodes: 52, source: SRC }],
};
const index = {
  datasets: [
    { id: 'methods', file: 'methods.json', title: 'Methods' },
    { id: 'instances', file: 'instances.json', title: 'Instances' },
  ],
};

function mockFetch(files: Record<string, unknown>) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const name = url.slice(url.lastIndexOf('/') + 1);
    if (!(name in files)) return new Response('missing', { status: 404 });
    return new Response(JSON.stringify(files[name]), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

const bodyRows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);
const firstCells = () => bodyRows().map((r) => within(r).getAllByRole('rowheader')[0]?.textContent ?? '');

beforeEach(() => {
  window.history.replaceState(null, '', '/lab/benchmark-table');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('benchmark-table demo', () => {
  it('loads the first dataset with heading, claim, synthetic banner, source links and best markers', async () => {
    const fetchMock = mockFetch({ 'index.json': index, 'methods.json': methods, 'instances.json': instances });
    render(<BenchmarkTable mode="embed" />);
    expect(screen.getByText(/Loading benchmark data/)).toBeInTheDocument();
    await screen.findByRole('table');
    expect(fetchMock).toHaveBeenCalledWith('/data/benchmarks/index.json', expect.anything());
    expect(screen.getByRole('heading', { name: 'Benchmark comparison table' })).toBeInTheDocument();
    expect(screen.getByText(/illustrative and do not come from a published benchmark/)).toBeInTheDocument();
    expect(firstCells()).toEqual(['Beta', 'Alpha', 'Gamma']);
    // Hidden-by-default column is not rendered.
    expect(screen.queryByRole('columnheader', { name: /Extra/ })).toBeNull();
    // Every row links to its source.
    const links = within(screen.getByRole('table')).getAllByRole('link');
    expect(links).toHaveLength(3);
    links.forEach((a) => expect(a).toHaveAttribute('href', SRC));
    // Best values carry a visible text marker, not just color.
    expect(within(bodyRows()[1]).getAllByText('best')).toHaveLength(2);
    expect(screen.getByRole('status')).toHaveTextContent('Showing 3 of 3 rows, sorted by source order.');
  });

  it('sorts by clicking headers, keeps earlier keys as tie-breakers, and announces it', async () => {
    mockFetch({ 'index.json': index, 'methods.json': methods, 'instances.json': instances });
    render(<BenchmarkTable mode="embed" />);
    await screen.findByRole('table');
    const objHeader = screen.getByRole('button', { name: /^Objective/ });
    fireEvent.click(objHeader);
    expect(firstCells()).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(screen.getByRole('columnheader', { name: /Objective/ })).toHaveAttribute('aria-sort', 'ascending');
    fireEvent.click(objHeader);
    expect(firstCells()).toEqual(['Gamma', 'Beta', 'Alpha']);
    fireEvent.click(screen.getByRole('button', { name: /^Method/ }));
    expect(screen.getByRole('status')).toHaveTextContent('sorted by Method ascending, then Objective descending');
    expect(screen.getByRole('columnheader', { name: /Objective/ })).not.toHaveAttribute('aria-sort');
    fireEvent.click(screen.getByRole('button', { name: 'Clear sort' }));
    expect(firstCells()).toEqual(['Beta', 'Alpha', 'Gamma']);
  });

  it('filters by search text and numeric range, shows an empty state, and clears filters', async () => {
    mockFetch({ 'index.json': index, 'methods.json': methods, 'instances.json': instances });
    render(<BenchmarkTable mode="embed" />);
    await screen.findByRole('table');
    fireEvent.change(screen.getByLabelText('Search rows'), { target: { value: 'alp' } });
    expect(firstCells()).toEqual(['Alpha']);
    fireEvent.change(screen.getByLabelText('Search rows'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Column'), { target: { value: 'gap' } });
    fireEvent.change(screen.getByLabelText('Max'), { target: { value: '2' } });
    expect(firstCells()).toEqual(['Beta', 'Alpha']);
    expect(screen.getByRole('status')).toHaveTextContent('Showing 2 of 3 rows, sorted by source order, filtered.');
    fireEvent.change(screen.getByLabelText('Min'), { target: { value: '50' } });
    expect(screen.getByText('No rows match the current filters.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download CSV' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(bodyRows()).toHaveLength(3);
  });

  it('shows and hides columns from the column chooser but never hides the last one', async () => {
    mockFetch({ 'index.json': index, 'methods.json': methods, 'instances.json': instances });
    render(<BenchmarkTable mode="embed" />);
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Extra' }));
    expect(screen.getByRole('columnheader', { name: /Extra/ })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Extra column shown.');
    for (const name of ['Objective', 'Gap', 'Extra']) fireEvent.click(screen.getByRole('checkbox', { name }));
    expect(screen.getByRole('checkbox', { name: 'Method' })).toBeDisabled();
    expect(within(screen.getByRole('table')).getAllByRole('columnheader')).toHaveLength(2); // Method + Source
  });

  it('exports the visible rows as CSV and revokes object URLs on unmount', async () => {
    mockFetch({ 'index.json': index, 'methods.json': methods, 'instances.json': instances });
    const blobs: Blob[] = [];
    const create = vi.fn((b: Blob) => {
      blobs.push(b);
      return 'blob:fixture';
    });
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const { unmount } = render(<BenchmarkTable mode="embed" />);
    await screen.findByRole('table');
    fireEvent.change(screen.getByLabelText('Search rows'), { target: { value: 'gamma' } });
    fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    expect(click).toHaveBeenCalledTimes(1);
    const text = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(blobs[0]);
    });
    expect(text).toBe(`Method,Objective,Gap (%),Source,Source note\r\nGamma,4.5,17.2,${SRC},Table 1\r\n`);
    expect(screen.getByRole('status')).toHaveTextContent('Downloaded 1 rows as methods.csv.');
    unmount();
    expect(revoke).toHaveBeenCalledWith('blob:fixture');
  });

  it('switches datasets and resets the view', async () => {
    mockFetch({ 'index.json': index, 'methods.json': methods, 'instances.json': instances });
    render(<BenchmarkTable mode="embed" />);
    await screen.findByRole('table');
    fireEvent.change(screen.getByLabelText('Dataset'), { target: { value: 'instances' } });
    await screen.findByRole('columnheader', { name: /Nodes/ });
    expect(firstCells()).toEqual(['berlin52']);
    expect(screen.queryByText(/illustrative/)).toBeNull();
  });

  it('restores and writes URL state in full mode only', async () => {
    mockFetch({ 'index.json': index, 'methods.json': methods, 'instances.json': instances });
    window.history.replaceState(null, '', '/lab/benchmark-table?bt=methods&bts=obj:desc&btq=a&keep=1');
    const { unmount } = render(<BenchmarkTable mode="full" />);
    await waitFor(() => expect(firstCells()).toEqual(['Gamma', 'Beta', 'Alpha']));
    expect(screen.getByLabelText('Search rows')).toHaveValue('a');
    fireEvent.click(screen.getByRole('button', { name: /^Method/ }));
    expect(window.location.search).toContain('bts=method%3Aasc%2Cobj%3Adesc');
    expect(window.location.search).toContain('keep=1');
    unmount();

    window.history.replaceState(null, '', '/article');
    render(<BenchmarkTable mode="embed" />);
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('button', { name: /^Method/ }));
    expect(window.location.search).toBe('');
  });

  it('shows an error state when the data cannot be loaded or is invalid', async () => {
    mockFetch({});
    const { unmount } = render(<BenchmarkTable mode="embed" />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/HTTP 404/);
    unmount();
    mockFetch({ 'index.json': index, 'methods.json': { ...methods, rows: [{ method: 'x', obj: 1 }] } });
    render(<BenchmarkTable mode="embed" />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/https source URL/);
  });

  it('shows an empty state when the index lists no datasets', async () => {
    mockFetch({ 'index.json': { datasets: [] } });
    render(<BenchmarkTable mode="embed" />);
    expect(await screen.findByText('No benchmark datasets are available yet.')).toBeInTheDocument();
  });

  it('is registered with a lazy loader and copy with references', async () => {
    const mod = await vizLoaders['benchmark-table']!();
    expect(mod.default).toBe(BenchmarkTable);
    expect(vizMeta['benchmark-table']?.references?.length).toBeGreaterThan(0);
    vizMeta['benchmark-table']?.references?.forEach((r) => expect(r.url).toMatch(/^https:\/\//));
  });
});
