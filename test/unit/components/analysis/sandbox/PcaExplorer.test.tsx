import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import PcaExplorer from '@/src/frameworks/react/components/analysis/sandbox/PcaExplorer';
import { loadingScale } from '@/src/frameworks/react/components/analysis/sandbox/PcaBiplot';
import { pca } from '@/src/utils/stats/pca';
import { irisMatrix } from '@/src/utils/stats/datasets/iris';
import { vizLoaders } from '@/src/demos/registry/viz';
import { vizMeta } from '@/src/demos/meta/viz';

describe('pca-explorer demo', () => {
  it('renders the Iris biplot with variance bars and a loadings table (embed = h3)', () => {
    render(<PcaExplorer mode="embed" />);
    expect(screen.getByRole('heading', { level: 3, name: 'PCA explorer' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Scores on PC1 and PC2' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Explained variance by component' })).toBeInTheDocument();
    const table = screen.getByRole('table', { name: /Loadings/ });
    expect(within(table).getByRole('rowheader', { name: 'Petal length' })).toBeInTheDocument();
    // Correlation PCA on Iris: PC1 explains ~73.0%.
    expect(document.body.textContent).toMatch(/PC1 \(73\.0% of variance\)/);
    expect(screen.getByText(/Correlation-matrix PCA/)).toBeInTheDocument();
  });

  it('announces component and standardization changes per step', () => {
    render(<PcaExplorer mode="full" />);
    expect(screen.getByRole('heading', { level: 2, name: 'PCA explorer' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    fireEvent.change(screen.getByLabelText('Components'), { target: { value: '1-2' } });
    expect(screen.getByRole('img', { name: 'Scores on PC2 and PC3' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/Showing PC2 × PC3\. PC2 explains/);
    fireEvent.click(screen.getByLabelText('Standardize variables'));
    expect(screen.getByRole('status')).toHaveTextContent(/unstandardized/);
    expect(screen.getByText(/Covariance PCA/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Loading arrows'));
    expect(screen.queryByRole('table', { name: /Loadings/ })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Loading arrows hidden.');
  });

  it('loads Palmer Penguins lazily and reports rows left out for missing values', async () => {
    render(<PcaExplorer mode="embed" preset="penguins" />);
    expect(screen.getByText('Loading the sample data…')).toBeInTheDocument();
    expect(await screen.findByText(/2 of 344 rows have a missing measurement/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Scores on PC1 and PC2' })).toBeInTheDocument();
    expect(screen.getByText(/palmerpenguins, CC0/)).toBeInTheDocument();
  });

  it('switches dataset from the select and announces when ready', async () => {
    render(<PcaExplorer mode="embed" />);
    fireEvent.change(screen.getByLabelText('Dataset'), { target: { value: 'penguins' } });
    expect(await screen.findByText(/rows have a missing measurement/)).toBeInTheDocument();
    // The live announcement is scheduled after the projection commits.
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/Showing Palmer Penguins.*PC1 explains/);
    });
  });

  it('scales loading arrows inside the score cloud', () => {
    const r = pca(irisMatrix(), { standardize: true });
    const s = loadingScale(r, 0, 1);
    const maxScore = Math.min(...[0, 1].map((k) => Math.max(...r.scores.map((row) => Math.abs(row[k])))));
    for (let v = 0; v < 4; v += 1) expect(Math.hypot(r.loadings[0][v], r.loadings[1][v]) * s).toBeLessThanOrEqual(maxScore + 1e-9);
  });

  it('is registered with a lazy loader and https references', async () => {
    const mod = await vizLoaders['pca-explorer']!();
    expect(mod.default).toBe(PcaExplorer);
    const refs = vizMeta['pca-explorer']?.references ?? [];
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) expect(ref.url).toMatch(/^https:\/\//);
  });
});

describe('biplotPoints', () => {
  it('draws every row up to the cap and a seeded aligned sample above it', async () => {
    const { biplotPoints } = await import('@/src/frameworks/react/components/analysis/sandbox/PcaBiplot');
    const rows = Array.from({ length: 5000 }, (_, i) => [i % 97, (i * 7) % 31, i % 13]);
    const r = pca(rows, { standardize: true });
    const labels = rows.map((_, i) => `Row ${i + 1}`);
    const groups = rows.map((_, i) => (i % 2 ? 'odd' : 'even'));
    const small = biplotPoints(pca(irisMatrix()), 0, 1, undefined, null);
    expect(small.points).toHaveLength(150);
    const big = biplotPoints(r, 0, 1, labels, groups, 2000);
    expect(big.total).toBe(5000);
    expect(big.points).toHaveLength(2000);
    for (const p of big.points.slice(0, 50)) {
      const i = Number(p.label!.slice(4)) - 1;
      expect(p.x).toBe(r.scores[i][0]);
      expect(p.group).toBe(groups[i]);
    }
    expect(biplotPoints(r, 0, 1, labels, groups, 2000).points).toEqual(big.points);
  });
});
