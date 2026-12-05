import { describe, expect, it } from 'vitest';
import {
  FALLBACK_CATEGORICAL,
  axisTickFormat,
  barPath,
  contrastRatio,
  divergingInterpolator,
  formatNumber,
  formatPercent,
  nearestIndex,
  normalizeCssColor,
  paddedExtent,
  readableTextOn,
  resolveChartTheme,
  seriesColor,
  symbolForSlot,
  truncateLabel,
} from '@/src/frameworks/react/components/charts';
import { scaleLinear } from 'd3';

describe('chart theme', () => {
  it('falls back to the validated palette when CSS variables are missing', () => {
    const theme = resolveChartTheme('light');
    expect(theme.categorical).toEqual(FALLBACK_CATEGORICAL.light);
    expect(resolveChartTheme('dark').categorical).toEqual(FALLBACK_CATEGORICAL.dark);
  });

  it('reads --color-chart-N variables in several formats and fills gaps', () => {
    const vars: Record<string, string> = { '--color-chart-1': '#112233', '--color-chart-2': ' 37 125 224 ', '--color-chart-3': 'oklch(0.7 0.1 200)' };
    const theme = resolveChartTheme('light', (n) => vars[n]);
    expect(theme.categorical[0]).toBe('#112233');
    expect(theme.categorical[1]).toBe('rgb(37 125 224)');
    expect(theme.categorical[2]).toBe('oklch(0.7 0.1 200)');
    expect(theme.categorical[3]).toBe(FALLBACK_CATEGORICAL.light[3]);
  });

  it('normalizes Tailwind-style channel lists and rejects junk', () => {
    expect(normalizeCssColor('210 40% 50%')).toBe('hsl(210 40% 50%)');
    expect(normalizeCssColor('')).toBeNull();
    expect(normalizeCssColor('url(x)')).toBeNull();
  });

  it('assigns slots by entity position, muting slots past 8', () => {
    const theme = resolveChartTheme('light');
    expect(seriesColor(theme, 0)).toBe(theme.categorical[0]);
    expect(seriesColor(theme, 8)).toBe(theme.muted);
    expect(symbolForSlot(0)).toBe('circle');
    expect(symbolForSlot(9)).toBe(symbolForSlot(1));
  });

  it('computes contrast and readable label ink', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(readableTextOn('#0e3d7e')).toBe('#ffffff');
    expect(readableTextOn('#efefef')).toBe('#0b0b0b');
  });

  it('uses a neutral diverging midpoint', () => {
    const theme = resolveChartTheme('light');
    const mid = divergingInterpolator(theme)(0.5);
    expect(contrastRatio(mid, theme.diverging.midpoint)).toBeCloseTo(1, 2);
  });
});

describe('format and plot helpers', () => {
  it('formats numbers for display', () => {
    expect(formatNumber(12345)).toBe('12,345');
    expect(formatNumber(12345, { compact: true })).toBe('12.3K');
    expect(formatNumber(3.14159)).toBe('3.14');
    expect(formatNumber(0.012345)).toBe('0.0123');
    expect(formatNumber(NaN)).toBe('—');
    expect(formatPercent(0.1234)).toBe('12.3%');
    expect(truncateLabel('abcdefghij', 5)).toBe('abcd…');
  });

  it('switches ticks to compact once an axis reaches 10,000', () => {
    const f = axisTickFormat(scaleLinear().domain([0, 20000]), 5);
    expect(f(10000)).toBe('10K');
  });

  it('finds the nearest sorted index and pads degenerate extents', () => {
    expect(nearestIndex([1, 3, 5, 9], 6.5)).toBe(2);
    expect(nearestIndex([], 1)).toBe(-1);
    expect(paddedExtent([2, 2])).toEqual([1.8, 2.2]);
    expect(paddedExtent([3, 5], true)).toEqual([0, 5]);
    expect(paddedExtent([NaN])).toEqual([0, 1]);
  });

  it('draws bars with a rounded data end', () => {
    expect(barPath(0, 0, 10, 20, 4, 'top')).toContain('Q');
    expect(barPath(0, 0, 10, 0, 4, 'top')).toBe('M0,0h10v0h-10Z');
  });
});
