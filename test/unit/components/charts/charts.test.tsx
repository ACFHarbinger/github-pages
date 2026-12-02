import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import {
  BarChart,
  BoxPlot,
  ChartLegend,
  Heatmap,
  Histogram,
  LineChart,
  ResponsiveContainer,
  ScatterMatrix,
  ScatterPlot,
  resolveChartTheme,
} from '@/src/frameworks/react/components/charts';

const plot = (name: RegExp | string) => screen.getByRole('img', { name });
const liveRegion = (container: HTMLElement) => container.querySelector('[aria-live="polite"]') as HTMLElement;

describe('LineChart', () => {
  const series = [
    { id: 'a', label: 'Alpha', points: [{ x: 1, y: 2 }, { x: 2, y: 4 }, { x: 3, y: 3 }] },
    { id: 'b', label: 'Beta', points: [{ x: 1, y: 1 }, { x: 2, y: 1.5 }, { x: 3, y: 5 }] },
  ];

  it('renders an accessible plot, summary, legend and data table', () => {
    const { container } = render(<LineChart title="Two lines" series={series} xLabel="Step" />);
    const svg = plot('Two lines');
    expect(svg).toHaveAttribute('tabindex', '0');
    expect(svg.getAttribute('aria-describedby')).toMatch(/summary/);
    expect(screen.getByText(/2 series over Step from 1 to 3/)).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Legend' })).toHaveTextContent('Alpha');
    const table = container.querySelector('details table') as HTMLTableElement;
    expect(within(table).getAllByRole('row')).toHaveLength(4);
    expect(within(table).getByRole('columnheader', { name: 'Beta' })).toBeInTheDocument();
  });

  it('steps through x positions with the keyboard and announces every series', () => {
    const { container } = render(<LineChart title="Two lines" series={series} xLabel="Step" />);
    const svg = plot('Two lines');
    fireEvent.keyDown(svg, { key: 'ArrowRight' });
    expect(liveRegion(container)).toHaveTextContent('Step 1: Alpha 2, Beta 1');
    fireEvent.keyDown(svg, { key: 'End' });
    expect(liveRegion(container)).toHaveTextContent('Step 3: Alpha 3, Beta 5');
    expect(screen.getByTestId('chart-tooltip')).toBeInTheDocument();
    expect(screen.getByTestId('crosshair')).toBeInTheDocument();
    fireEvent.keyDown(svg, { key: 'Escape' });
    expect(screen.queryByTestId('chart-tooltip')).toBeNull();
  });

  it('shows the empty state instead of a plot', () => {
    render(<LineChart title="Nothing" series={[]} emptyMessage="No runs yet." />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('No runs yet.');
  });

  it('drops non-finite points', () => {
    render(<LineChart title="Gappy" series={[{ id: 'a', label: 'A', points: [{ x: 1, y: NaN }, { x: 2, y: 3 }] }]} />);
    expect(screen.getByText(/ranges from 3 to 3/)).toBeInTheDocument();
  });
});

describe('ScatterPlot', () => {
  const points = [
    { x: 1, y: 1, group: 'g1', label: 'p1' },
    { x: 2, y: 2.1, group: 'g2', label: 'p2' },
    { x: 3, y: 2.9, group: 'g1', label: 'p3' },
  ];

  it('summarizes the correlation and lists every point in the table', () => {
    const { container } = render(<ScatterPlot title="Dots" points={points} />);
    expect(screen.getByText(/3 points in 2 groups/)).toBeInTheDocument();
    expect(screen.getByText(/Pearson correlation r = 1\.00/)).toBeInTheDocument();
    expect(container.querySelectorAll('details tbody tr')).toHaveLength(3);
  });

  it('selects the focused point with Enter', () => {
    const onSelect = vi.fn();
    const { container } = render(<ScatterPlot title="Dots" points={points} onSelectPoint={onSelect} />);
    const svg = plot('Dots');
    fireEvent.keyDown(svg, { key: 'ArrowRight' });
    fireEvent.keyDown(svg, { key: 'ArrowRight' });
    expect(liveRegion(container)).toHaveTextContent('p2');
    expect(liveRegion(container)).toHaveTextContent('Point 2 of 3');
    fireEvent.keyDown(svg, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith(1);
  });

  it('renders overlays with the plot scales', () => {
    render(<ScatterPlot title="Dots" points={points} overlay={({ xScale }) => <line data-testid="fit" x1={xScale(1)} x2={xScale(3)} />} />);
    expect(screen.getByTestId('fit')).toBeInTheDocument();
  });
});

describe('BarChart', () => {
  const data = [
    { label: 'Short', value: 3 },
    { label: 'Negative', value: -2 },
    { label: 'Tall', value: 7 },
  ];

  it('names the highest and lowest bars', () => {
    render(<BarChart title="Bars" data={data} />);
    expect(screen.getByText(/Highest: Tall at 7; lowest: Negative at [-−]2/)).toBeInTheDocument();
  });

  it('supports keyboard selection and pointer hover', () => {
    const onSelect = vi.fn();
    const { container } = render(<BarChart title="Bars" data={data} onSelectBar={onSelect} orientation="horizontal" />);
    const svg = plot('Bars');
    fireEvent.keyDown(svg, { key: 'End' });
    expect(liveRegion(container)).toHaveTextContent('Tall: Value 7');
    fireEvent.keyDown(svg, { key: ' ' });
    expect(onSelect).toHaveBeenCalledWith(2);
    const hit = container.querySelector('[data-bar-index="0"] rect') as SVGRectElement;
    fireEvent.pointerEnter(hit);
    expect(screen.getByTestId('chart-tooltip')).toHaveTextContent('Short');
    // Pointer hover must not spam the live region.
    expect(liveRegion(container)).toHaveTextContent('');
  });

  it('shows an empty state for all-missing data', () => {
    render(<BarChart title="Bars" data={[{ label: 'x', value: NaN }]} />);
    expect(screen.queryByRole('img')).toBeNull();
  });
});

describe('Histogram', () => {
  it('bins raw values with Freedman–Diaconis and reports missing values', () => {
    const values = [1, 2, 2, 3, 3, 3, 4, 4, 5, null, NaN];
    const { container } = render(<Histogram title="Hist" values={values} xLabel="Score" />);
    expect(screen.getByText(/9 values in \d+ bins/)).toBeInTheDocument();
    expect(screen.getByText(/Freedman–Diaconis rule/)).toBeInTheDocument();
    expect(screen.getByText(/2 missing values excluded/)).toBeInTheDocument();
    fireEvent.keyDown(plot('Hist'), { key: 'Home' });
    expect(liveRegion(container)).toHaveTextContent(/Count \d+, Share/);
  });

  it('is empty when there are no finite values', () => {
    render(<Histogram title="Hist" values={[null, NaN]} />);
    expect(screen.getByRole('status')).toBeInTheDocument();
  });
});

describe('Heatmap', () => {
  const props = {
    title: 'Corr',
    rowLabels: ['a', 'b'],
    colLabels: ['a', 'b'],
    values: [
      [1, -0.5],
      [-0.5, null],
    ],
    colorScale: 'diverging' as const,
    domain: [-1, 0, 1] as [number, number, number],
    valueLabel: 'r',
  };

  it('moves through cells with arrow keys and handles missing cells', () => {
    const onSelect = vi.fn();
    const { container } = render(<Heatmap {...props} onSelectCell={onSelect} />);
    const svg = plot('Corr');
    fireEvent.keyDown(svg, { key: 'ArrowRight' });
    expect(liveRegion(container)).toHaveTextContent('a × a: r 1');
    fireEvent.keyDown(svg, { key: 'ArrowDown' });
    fireEvent.keyDown(svg, { key: 'ArrowRight' });
    expect(liveRegion(container)).toHaveTextContent('b × b: r missing');
    fireEvent.keyDown(svg, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith(1, 1);
    expect(screen.getByText(/1 missing cells/)).toBeInTheDocument();
    expect(container.querySelector('details table')).toHaveTextContent('−0.5');
  });

  it('is empty when every cell is missing', () => {
    render(<Heatmap {...props} values={[[null, null], [null, null]]} />);
    expect(screen.queryByRole('img')).toBeNull();
  });
});

describe('BoxPlot', () => {
  it('computes Tukey statistics per group with outliers', () => {
    const { container } = render(
      <BoxPlot
        title="Boxes"
        groups={[
          { label: 'A', values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 100] },
          { label: 'Empty', values: [] },
        ]}
      />,
    );
    expect(screen.getByText(/Box plots for 1 group\. A: median 5\.5/)).toBeInTheDocument();
    expect(screen.getByText(/1 outlier/)).toBeInTheDocument();
    fireEvent.keyDown(plot('Boxes'), { key: 'ArrowRight' });
    expect(liveRegion(container)).toHaveTextContent('A (n = 10)');
    expect(container.querySelector('details table')).toHaveTextContent('100');
  });
});

describe('ScatterMatrix', () => {
  it('draws p×p panels and reports pairwise correlations', () => {
    const rows = [
      [1, 2, 9],
      [2, 4, 7],
      [3, 6, 8],
      [4, 8, 1],
    ];
    const { container } = render(
      <ScatterMatrix
        title="Matrix"
        variables={[
          { id: 'u', label: 'U' },
          { id: 'v', label: 'V' },
          { id: 'w', label: 'W' },
        ]}
        rows={rows}
        groupOf={['x', 'y', 'x', 'y']}
      />,
    );
    expect(screen.getByText(/3 variables over 4 observations\. Strongest linear relation: U vs V, r = 1\.00/)).toBeInTheDocument();
    const svg = plot('Matrix');
    fireEvent.keyDown(svg, { key: 'ArrowRight' });
    fireEvent.keyDown(svg, { key: 'ArrowRight' });
    expect(liveRegion(container)).toHaveTextContent('U (y) vs V (x): Pearson r 1.00');
    expect(container.querySelectorAll('details tbody tr')).toHaveLength(3);
  });
});

describe('ChartLegend', () => {
  it('becomes toggle buttons when onToggle is given', () => {
    const onToggle = vi.fn();
    render(<ChartLegend items={[{ id: 'a', label: 'A', slot: 0 }]} theme={resolveChartTheme('light')} hidden={new Set(['a'])} onToggle={onToggle} />);
    const button = screen.getByRole('button', { name: /A/ });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(button);
    expect(onToggle).toHaveBeenCalledWith('a');
  });
});

describe('ResponsiveContainer', () => {
  it('observes size and disconnects on unmount', () => {
    const disconnect = vi.fn();
    const observe = vi.fn();
    const Original = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      observe = observe;
      disconnect = disconnect;
      unobserve() {}
    } as unknown as typeof ResizeObserver;
    try {
      const { unmount } = render(<ResponsiveContainer height={100}>{({ width, height }) => <span>{`${width}x${height}`}</span>}</ResponsiveContainer>);
      expect(screen.getByText('640x100')).toBeInTheDocument();
      expect(observe).toHaveBeenCalled();
      unmount();
      expect(disconnect).toHaveBeenCalled();
    } finally {
      globalThis.ResizeObserver = Original;
    }
  });
});
