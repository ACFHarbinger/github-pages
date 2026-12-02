import React from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import Heatmap from '@/src/frameworks/react/components/ml/shared/plot/Heatmap';
import LineChart from '@/src/frameworks/react/components/ml/shared/plot/LineChart';
import { divergingColor, maxAbsOf, sequentialColor } from '@/src/frameworks/react/components/ml/shared/plot/colorScales';
import { LIGHT_THEME, readableTextOn } from '@/src/frameworks/react/components/ml/shared/theme';

const values = [
  [0, 1, 2],
  [3, 4, 5],
];

describe('Heatmap', () => {
  it('renders a static image when not interactive', () => {
    render(<Heatmap title="Kernel" values={values} color={sequentialColor(LIGHT_THEME, [0, 5])} theme={LIGHT_THEME} />);
    expect(screen.getByRole('img', { name: 'Kernel' })).toBeInTheDocument();
  });

  it('moves the active cell with arrow keys and activates with Enter', async () => {
    const user = userEvent.setup();
    const onActive = vi.fn();
    const onActivate = vi.fn();
    render(
      <Heatmap
        title="Attention"
        values={values}
        color={sequentialColor(LIGHT_THEME, [0, 5])}
        rowTitle="Query"
        colTitle="Key"
        onActiveCellChange={onActive}
        onCellActivate={onActivate}
        theme={LIGHT_THEME}
      />,
    );
    const grid = screen.getByRole('group', { name: 'Attention' });
    act(() => grid.focus());
    await user.keyboard('{ArrowRight}');
    expect(onActive).toHaveBeenLastCalledWith({ row: 0, col: 0 });
    await user.keyboard('{ArrowRight}{ArrowDown}');
    expect(onActive).toHaveBeenLastCalledWith({ row: 1, col: 1 });
    expect(screen.getAllByText(/Query 2, Key 2: 4/).length).toBeGreaterThan(0);
    await user.keyboard('{End}{Enter}');
    expect(onActivate).toHaveBeenCalledWith({ row: 1, col: 2 });
    await user.keyboard('{Escape}');
    expect(onActive).toHaveBeenLastCalledWith(null);
  });

  it('shows an empty state', () => {
    render(<Heatmap title="Empty" values={[]} color={() => '#000'} theme={LIGHT_THEME} />);
    expect(screen.getByRole('img', { name: 'Empty: no data' })).toHaveTextContent('No data to show.');
  });
});

describe('LineChart', () => {
  it('renders series and a legend for two or more series', () => {
    render(
      <LineChart
        title="Loss"
        theme={LIGHT_THEME}
        series={[
          { id: 'sgd', label: 'SGD', points: [{ x: 0, y: 1 }, { x: 1, y: 0.5 }] },
          { id: 'adam', label: 'Adam', points: [{ x: 0, y: 1 }, { x: 1, y: 0.2 }] },
        ]}
      />,
    );
    expect(screen.getAllByText('SGD').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Adam').length).toBeGreaterThan(0);
  });

  it('shows the empty message when nothing is finite', () => {
    render(<LineChart title="Loss" theme={LIGHT_THEME} series={[{ id: 'a', label: 'A', points: [{ x: 0, y: Number.NaN }] }]} emptyMessage="Press Play to start." />);
    expect(screen.getByText('Press Play to start.')).toBeInTheDocument();
  });
});

describe('colour scales', () => {
  it('maps values and NaN', () => {
    const seq = sequentialColor(LIGHT_THEME, [0, 1]);
    expect(seq(0)).not.toBe(seq(1));
    expect(seq(Number.NaN)).toBe(LIGHT_THEME.ink.surface);
    const div = divergingColor(LIGHT_THEME, maxAbsOf([[-2, 1]]));
    expect(div(-2)).not.toBe(div(2));
    expect(maxAbsOf([[-2, 1], [0.5]])).toBe(2);
    expect(['#ffffff', '#0b0b0b']).toContain(readableTextOn(seq(1)));
  });
});

describe('thinTicks', () => {
  it('keeps decades when a log axis has crowded 1..9 ticks', async () => {
    const { thinTicks } = await import('@/src/frameworks/react/components/ml/shared/plot/Axis');
    const crowded = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
    expect(thinTicks(crowded, 5)).toEqual([1, 10, 100]);
    expect(thinTicks([2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30], 5)).toEqual([2, 5, 10, 20]);
    expect(thinTicks([1, 2, 3], 5)).toEqual([1, 2, 3]);
  });
});
