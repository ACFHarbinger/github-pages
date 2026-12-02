import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import AnalysisSandbox, { AnalysisSandboxView } from '@/src/frameworks/react/components/analysis/sandbox/AnalysisSandbox';
import { MAX_FILE_BYTES } from '@/src/frameworks/react/components/analysis/sandbox/analysis';
import { handleTsneMessage } from '@/src/frameworks/react/components/analysis/sandbox/tsneProtocol';
import type { WorkerLike } from '@/src/frameworks/react/components/analysis/sandbox/tsneClient';
import { vizLoaders } from '@/src/demos/registry/viz';
import { vizMeta } from '@/src/demos/meta/viz';

/** Fake worker that runs the real protocol handler asynchronously. */
class LoopbackWorker implements WorkerLike {
  static instances: LoopbackWorker[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  terminated = false;
  hold = false;
  constructor() {
    LoopbackWorker.instances.push(this);
  }
  postMessage(message: unknown) {
    if (this.hold) return;
    setTimeout(() => {
      handleTsneMessage(message, (reply) => {
        if (!this.terminated) this.onmessage?.({ data: reply } as MessageEvent);
      });
    }, 0);
  }
  terminate() {
    this.terminated = true;
  }
}

afterEach(() => {
  LoopbackWorker.instances = [];
});

function csvFile(text: string, name = 'data.csv') {
  return new File([text], name, { type: 'text/csv' });
}

const SMALL_CSV = 'x,y,group\n1,2.1,a\n2,3.9,a\n3,6.2,b\n4,8.1,b\n5,9.8,a\n6,12.2,b\n';

describe('analysis-sandbox: loading', () => {
  it('loads Palmer Penguins by default and shows the summary table', async () => {
    render(<AnalysisSandbox mode="embed" />);
    expect(screen.getByRole('heading', { level: 3, name: 'Data analysis sandbox' })).toBeInTheDocument();
    expect(await screen.findByText(/344 rows, 8 columns/)).toBeInTheDocument();
    // The automatic first load is not a user step, so nothing is announced.
    expect(screen.getByRole('status')).toHaveTextContent('');
    const table = screen.getByRole('table', { name: /Summary of 8 columns/ });
    expect(within(table).getByRole('rowheader', { name: 'bill_length_mm' })).toBeInTheDocument();
    expect(screen.getByText(/License: CC0 1.0/)).toBeInTheDocument();
  });

  it('starts empty with preset "none" and returns to empty on Clear', async () => {
    render(<AnalysisSandbox mode="full" preset="none" />);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Data analysis sandbox');
    expect(screen.getByText(/No data loaded yet/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Sample data'), { target: { value: 'iris' } });
    expect(await screen.findByText(/150 rows, 5 columns/)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Loaded Iris: 150 rows and 5 columns, 4 numeric.');
    fireEvent.click(screen.getByRole('button', { name: 'Clear data' }));
    expect(screen.getByText(/No data loaded yet/)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Data cleared.');
  });

  it('reads a chosen file locally and infers its columns', async () => {
    render(<AnalysisSandbox mode="embed" preset="none" />);
    const input = screen.getByLabelText(/Your own file/);
    fireEvent.change(input, { target: { files: [csvFile(SMALL_CSV)] } });
    expect(await screen.findByText(/6 rows, 3 columns \(2 numeric, 1 categorical, 0 text\)/)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Loaded data.csv: 6 rows and 3 columns, 2 numeric.');
    expect(screen.getByLabelText('Sample data')).toHaveDisplayValue('Your file: data.csv');
    expect(screen.getByText(/stay on your device/)).toBeInTheDocument();
  });

  it('accepts a dropped file', async () => {
    render(<AnalysisSandbox mode="embed" preset="none" />);
    fireEvent.drop(screen.getByTestId('sandbox-dropzone'), { dataTransfer: { files: [csvFile('a;b\n1;2\n3;4\n', 'semi.csv')] } });
    expect(await screen.findByText(/2 rows, 2 columns/)).toBeInTheDocument();
  });

  it('refuses files over 10 MB without reading them', () => {
    const readSpy = vi.spyOn(FileReader.prototype, 'readAsText');
    render(<AnalysisSandbox mode="embed" preset="none" />);
    const big = csvFile('a\n1\n', 'big.csv');
    Object.defineProperty(big, 'size', { value: MAX_FILE_BYTES + 1 });
    fireEvent.change(screen.getByLabelText(/Your own file/), { target: { files: [big] } });
    expect(screen.getByRole('alert')).toHaveTextContent(/big\.csv.*up to 10\.0 MB/);
    expect(readSpy).not.toHaveBeenCalled();
    readSpy.mockRestore();
  });

  it('shows a readable error for malformed JSON and keeps the empty state', async () => {
    render(<AnalysisSandbox mode="embed" preset="none" />);
    fireEvent.change(screen.getByLabelText(/Your own file/), { target: { files: [new File(['{"a": [1,'], 'bad.json')] } });
    expect(await screen.findByRole('alert')).toHaveTextContent(/JSON could not be parsed/);
    expect(screen.getByText(/No data loaded yet/)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/Could not load the data/);
  });

  it('reports parse repairs as a note', async () => {
    render(<AnalysisSandbox mode="embed" preset="none" />);
    fireEvent.change(screen.getByLabelText(/Your own file/), { target: { files: [csvFile('a,a,b\n1,2,3\n4,5\n')] } });
    expect(await screen.findByText(/duplicate column name was renamed/)).toBeInTheDocument();
    expect(screen.getByText(/short row was padded/)).toBeInTheDocument();
  });
});

describe('analysis-sandbox: views', () => {
  it('draws histograms, a correlation heatmap and a grouped scatter plot', async () => {
    render(<AnalysisSandbox mode="embed" preset="iris" />);
    await screen.findByText(/150 rows, \d+ columns/);
    const view = screen.getByLabelText('View');
    fireEvent.change(view, { target: { value: 'histograms' } });
    expect(screen.getByRole('img', { name: 'Distribution of sepal_length_cm' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Showing Histograms.');
    fireEvent.change(view, { target: { value: 'correlation' } });
    expect(screen.getByRole('img', { name: /Pearson correlation between numeric columns/ })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Method'), { target: { value: 'spearman' } });
    expect(screen.getByRole('img', { name: /Spearman correlation/ })).toBeInTheDocument();
    fireEvent.change(view, { target: { value: 'scatter' } });
    const plot = screen.getByRole('img', { name: 'sepal_width_cm against sepal_length_cm' });
    expect(plot).toBeInTheDocument();
    expect(screen.getByLabelText('Color and shape by')).toHaveDisplayValue('species');
    fireEvent.keyDown(plot, { key: 'ArrowRight' });
    expect(screen.getAllByText(/Point 1 of 150/).length).toBeGreaterThan(0);
  });

  it('fits OLS with a coefficient table and residual plot, and reports collinearity', async () => {
    render(<AnalysisSandbox mode="full" preset="none" />);
    fireEvent.change(screen.getByLabelText(/Your own file/), {
      target: { files: [csvFile('x1,x2,y\n1,2,3.1\n2,4,4.9\n3,6,7.2\n4,8,8.8\n5,10,11.1\n')] },
    });
    await screen.findByText(/5 rows, \d+ columns/);
    fireEvent.change(screen.getByLabelText('View'), { target: { value: 'regression' } });
    // x2 = 2·x1, so both predictors together are collinear.
    expect(screen.getByRole('alert')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('x2'));
    expect(screen.queryByRole('alert')).toBeNull();
    const coefs = screen.getByRole('table', { name: /Ordinary least squares coefficients \(n = 5\)/ });
    expect(within(coefs).getByRole('rowheader', { name: '(Intercept)' })).toBeInTheDocument();
    expect(within(coefs).getByRole('rowheader', { name: 'x1' })).toBeInTheDocument();
    expect(screen.getByText(/R² = 0\.99/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Residuals against fitted values' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Predictors: x1.');
  });

  it('exports CSV through a revoked object URL', async () => {
    const create = vi.fn(() => 'blob:test');
    const revoke = vi.fn();
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = create;
    URL.revokeObjectURL = revoke;
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
      const { unmount } = render(<AnalysisSandbox mode="embed" preset="iris" />);
      await screen.findByText(/150 rows, \d+ columns/);
      fireEvent.click(screen.getByRole('button', { name: 'Export summary CSV' }));
      expect(create).toHaveBeenCalledTimes(1);
      expect(click).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('status')).toHaveTextContent('Summary table exported as CSV.');
      unmount();
      expect(revoke).toHaveBeenCalledWith('blob:test');
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      click.mockRestore();
    }
  });
});

describe('analysis-sandbox: sample defaults', () => {
  it('uses Penguins hints: body mass as the regression target and year left out', async () => {
    render(<AnalysisSandbox mode="embed" params={{ view: 'regression' }} />);
    expect(await screen.findByLabelText('Target (y)')).toHaveDisplayValue('body_mass_g');
    expect(screen.getByLabelText('year')).not.toBeChecked();
    expect(screen.getByLabelText('flipper_length_mm')).toBeChecked();
    expect(screen.getByText(/2 of 344 rows with a missing value were left out/)).toBeInTheDocument();
  });
});

describe('analysis-sandbox: projections', () => {
  it('shows a PCA biplot by default in the projection view', async () => {
    render(<AnalysisSandbox mode="embed" preset="iris" params={{ view: 'projection' }} />);
    expect(await screen.findByRole('img', { name: 'PCA scores on PC1 and PC2' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: /Loadings/ })).toBeInTheDocument();
  });

  it('runs t-SNE in a worker on request and announces the result', async () => {
    render(<AnalysisSandboxView mode="full" preset="anscombe" params={{ view: 'projection' }} workerFactory={() => new LoopbackWorker()} />);
    await screen.findByText(/44 rows, \d+ columns/);
    fireEvent.change(screen.getByLabelText('Method'), { target: { value: 'tsne' } });
    expect(LoopbackWorker.instances).toHaveLength(0); // nothing runs until asked
    fireEvent.change(screen.getByLabelText('Iterations'), { target: { value: '250' } });
    fireEvent.click(screen.getByRole('button', { name: 'Run t-SNE' }));
    expect(screen.getByRole('status')).toHaveTextContent(/t-SNE started on 44 rows \(perplexity 14, seed 1\)/);
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: 't-SNE map' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/t-SNE finished after 250 iterations/);
    expect(screen.getByLabelText('Color and shape by')).toHaveDisplayValue('set');
    // Changing a setting marks the map stale instead of silently recomputing.
    fireEvent.change(screen.getByLabelText('Seed'), { target: { value: '2' } });
    fireEvent.blur(screen.getByLabelText('Seed'));
    expect(screen.getByText(/Settings changed since the last run/)).toBeInTheDocument();
  });

  it('cancels a running t-SNE and terminates the worker on unmount', async () => {
    const factory = () => {
      const w = new LoopbackWorker();
      w.hold = true;
      return w;
    };
    const { unmount } = render(<AnalysisSandboxView mode="embed" preset="iris" params={{ view: 'projection' }} workerFactory={factory} />);
    await screen.findByText(/150 rows, \d+ columns/);
    fireEvent.change(screen.getByLabelText('Method'), { target: { value: 'tsne' } });
    fireEvent.click(screen.getByRole('button', { name: 'Run t-SNE' }));
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(LoopbackWorker.instances[0].terminated).toBe(true);
    expect(screen.getByRole('status')).toHaveTextContent('t-SNE cancelled.');
    fireEvent.click(screen.getByRole('button', { name: 'Run t-SNE' }));
    expect(LoopbackWorker.instances).toHaveLength(2);
    unmount();
    expect(LoopbackWorker.instances[1].terminated).toBe(true);
  });

  it('falls back to a notice when Web Workers are unavailable (PCA still works)', async () => {
    expect(typeof Worker).toBe('undefined'); // jsdom
    render(<AnalysisSandbox mode="embed" preset="iris" params={{ view: 'projection' }} />);
    await screen.findByRole('img', { name: 'PCA scores on PC1 and PC2' });
    fireEvent.change(screen.getByLabelText('Method'), { target: { value: 'tsne' } });
    expect(screen.getByText(/cannot run Web Workers/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run t-SNE' })).toBeDisabled();
  });

  it('lets perplexity be typed freely and clamps it on commit', async () => {
    render(<AnalysisSandboxView mode="embed" preset="iris" params={{ view: 'projection' }} workerFactory={() => new LoopbackWorker()} />);
    await screen.findByText(/150 rows, \d+ columns/);
    fireEvent.change(screen.getByLabelText('Method'), { target: { value: 'tsne' } });
    const perp = screen.getByLabelText(/Perplexity/);
    fireEvent.change(perp, { target: { value: '1' } });
    expect(perp).toHaveValue(1); // draft, not yet clamped
    fireEvent.change(perp, { target: { value: '15' } });
    fireEvent.blur(perp);
    expect(perp).toHaveValue(15);
    fireEvent.change(perp, { target: { value: '999' } });
    fireEvent.keyDown(perp, { key: 'Enter' });
    expect(perp).toHaveValue(49);
    fireEvent.change(perp, { target: { value: '' } });
    fireEvent.blur(perp);
    expect(perp).toHaveValue(49);
  });

  it('is registered with a lazy loader and https references', async () => {
    const mod = await vizLoaders['analysis-sandbox']!();
    expect(mod.default).toBe(AnalysisSandbox);
    for (const ref of vizMeta['analysis-sandbox']?.references ?? []) expect(ref.url).toMatch(/^https:\/\//);
  });
});
