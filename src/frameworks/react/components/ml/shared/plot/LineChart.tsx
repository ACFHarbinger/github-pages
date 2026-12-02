'use client';

import React, { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { line, scaleLinear, scaleLog, type ScaleLinear } from 'd3';
import { useChartTheme } from '../useChartTheme';
import { useElementSize } from '../useElementSize';
import { formatNumber } from '../format';
import { seriesColor, type ChartTheme } from '../theme';
import Axis, { type ContinuousScale } from './Axis';
import ChartTooltip from './ChartTooltip';
import SeriesLegend from './SeriesLegend';

export interface LinePoint {
  x: number;
  y: number;
}

export interface LineSeries {
  id: string;
  label: string;
  /** Points sorted by ascending x. Non-finite values are skipped. */
  points: readonly LinePoint[];
  /** Categorical slot 0-7 (assign by entity so colours stay stable), or a colour. Defaults to the series index. */
  color?: number | string;
  dashed?: boolean;
}

export interface LineChartScales {
  x: ScaleLinear<number, number>;
  y: ContinuousScale;
  width: number;
  height: number;
}

export interface LineChartProps {
  /** Accessible name of the chart. */
  title: string;
  series: readonly LineSeries[];
  /** Total height in px including axes (default 200). */
  height?: number;
  xLabel?: string;
  yLabel?: string;
  xDomain?: readonly [number, number];
  yDomain?: readonly [number, number];
  yScale?: 'linear' | 'log';
  formatX?: (value: number) => string;
  formatY?: (value: number) => string;
  /** Shown when no series has a finite point. */
  emptyMessage?: string;
  /** Legend above the plot; default: shown for two or more series. */
  legend?: boolean;
  theme?: ChartTheme;
  /** Extra SVG in plot coordinates (reference lines, annotations). */
  overlay?: (scales: LineChartScales) => ReactNode;
}

/** Index of the value in sorted `xs` nearest to `x` (-1 for empty). */
export function nearestIndex(xs: readonly number[], x: number): number {
  if (xs.length === 0) return -1;
  let lo = 0;
  let hi = xs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(xs[lo - 1] - x) <= Math.abs(xs[lo] - x)) return lo - 1;
  return lo;
}

const MARGIN = { top: 8, right: 14 };

/**
 * Responsive multi-series line chart: hairline grid, 2px lines, end dots
 * with a surface ring, a legend for 2+ series, and a crosshair tooltip that
 * follows the pointer or the arrow keys (focus the chart, then Left/Right,
 * Home/End, Escape). Pair it with a `DataTable` for the non-visual path.
 */
export default function LineChart({
  title,
  series,
  height = 200,
  xLabel,
  yLabel,
  xDomain,
  yDomain,
  yScale = 'linear',
  formatX = (v) => formatNumber(v),
  formatY = (v) => formatNumber(v),
  emptyMessage = 'No data yet.',
  legend,
  theme: themeProp,
  overlay,
}: LineChartProps) {
  const hookTheme = useChartTheme();
  const theme = themeProp ?? hookTheme;
  const containerRef = useRef<HTMLDivElement>(null);
  const { width } = useElementSize(containerRef, { width: 480, height });
  const [activeX, setActiveX] = useState<number | null>(null);
  const log = yScale === 'log';

  const clean = useMemo(
    () =>
      series.map((s, i) => ({
        ...s,
        colorValue: typeof s.color === 'string' ? s.color : seriesColor(theme, s.color ?? i),
        points: s.points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && (!log || p.y > 0)),
      })),
    [series, theme, log],
  );

  const xs = useMemo(() => Array.from(new Set(clean.flatMap((s) => s.points.map((p) => p.x)))).sort((a, b) => a - b), [clean]);
  const ys = clean.flatMap((s) => s.points.map((p) => p.y));
  const showLegend = legend ?? series.length >= 2;

  const margin = { ...MARGIN, left: yLabel ? 56 : 44, bottom: xLabel ? 40 : 24 };
  const innerW = Math.max(10, width - margin.left - margin.right);
  const innerH = Math.max(10, height - margin.top - margin.bottom);

  const legendNode = showLegend ? (
    <SeriesLegend
      theme={theme}
      label={`${title} legend`}
      entries={clean.map((s) => ({ id: s.id, label: s.label, color: s.colorValue, shape: 'line', dashed: s.dashed }))}
    />
  ) : null;

  if (xs.length === 0) {
    return (
      <div ref={containerRef} className="flex flex-col gap-2">
        {legendNode}
        <div
          role="img"
          aria-label={`${title}: ${emptyMessage}`}
          className="flex items-center justify-center rounded-lg border border-dashed border-slate-300 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400"
          style={{ height }}
        >
          {emptyMessage}
        </div>
      </div>
    );
  }

  let [x0, x1] = xDomain ?? [xs[0], xs[xs.length - 1]];
  // A single point (e.g. step 0) widens forward so step axes never show negative values.
  if (x0 === x1) [x0, x1] = [x0, x1 + 1];
  let [y0, y1] = yDomain ?? [Math.min(...ys), Math.max(...ys)];
  if (y0 === y1) [y0, y1] = log ? [y0 / 2, y1 * 2] : [y0 - 1, y1 + 1];
  const x = scaleLinear().domain([x0, x1]).range([0, innerW]);
  const y: ContinuousScale = log
    ? scaleLog().domain([y0, y1]).range([innerH, 0]).nice()
    : scaleLinear().domain([y0, y1]).range([innerH, 0]).nice();
  const path = line<LinePoint>()
    .x((p) => x(p.x))
    .y((p) => y(p.y));

  const activeIndex = activeX === null ? -1 : nearestIndex(xs, activeX);
  const crossX = activeIndex >= 0 ? xs[activeIndex] : null;

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - rect.left - margin.left;
    setActiveX(xs[nearestIndex(xs, x.invert(px))]);
  };

  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    const i = activeIndex < 0 ? xs.length - 1 : activeIndex;
    let next: number | null | undefined;
    if (event.key === 'ArrowRight') next = xs[Math.min(xs.length - 1, i + 1)];
    else if (event.key === 'ArrowLeft') next = xs[Math.max(0, i - 1)];
    else if (event.key === 'Home') next = xs[0];
    else if (event.key === 'End') next = xs[xs.length - 1];
    else if (event.key === 'Escape') next = null;
    if (next !== undefined) {
      event.preventDefault();
      setActiveX(next);
    }
  };

  const tooltipRows =
    crossX === null
      ? []
      : clean
          .filter((s) => s.points.length > 0)
          .map((s) => {
            const idx = nearestIndex(
              s.points.map((p) => p.x),
              crossX,
            );
            return { id: s.id, label: s.label, value: formatY(s.points[idx].y), color: s.colorValue };
          });
  const crossPx = crossX === null ? 0 : margin.left + x(crossX);

  return (
    <div ref={containerRef} className="flex w-full flex-col gap-2">
      {legendNode}
      <div className="relative">
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={title}
          tabIndex={0}
          className="block max-w-full touch-pan-y"
          onPointerMove={onPointerMove}
          onPointerLeave={(e) => {
            if (document.activeElement !== e.currentTarget) setActiveX(null);
          }}
          onFocus={() => setActiveX((v) => (v === null ? xs[xs.length - 1] : v))}
          onBlur={() => setActiveX(null)}
          onKeyDown={onKeyDown}
        >
          <g transform={`translate(${margin.left},${margin.top})`}>
            <Axis scale={y} orientation="left" theme={theme} format={formatY} gridLength={innerW} label={yLabel} labelOffset={44} />
            <Axis scale={x} orientation="bottom" theme={theme} format={formatX} label={xLabel} transform={`translate(0,${innerH})`} />
            {overlay ? overlay({ x, y, width: innerW, height: innerH }) : null}
            {clean.map((s) =>
              s.points.length > 0 ? (
                <g key={s.id}>
                  <path
                    d={path(s.points as LinePoint[]) ?? ''}
                    fill="none"
                    stroke={s.colorValue}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    strokeDasharray={s.dashed ? '5 4' : undefined}
                  />
                  <circle
                    cx={x(s.points[s.points.length - 1].x)}
                    cy={y(s.points[s.points.length - 1].y)}
                    r={4}
                    fill={s.colorValue}
                    stroke={theme.ink.surface}
                    strokeWidth={2}
                  />
                </g>
              ) : null,
            )}
            {crossX !== null ? <line x1={x(crossX)} x2={x(crossX)} y1={0} y2={innerH} stroke={theme.ink.axis} strokeWidth={1} /> : null}
          </g>
        </svg>
        {crossX !== null && tooltipRows.length > 0 ? (
          <ChartTooltip
            x={crossPx}
            y={margin.top + innerH / 2}
            side={crossPx > width * 0.6 ? 'left' : 'right'}
            title={`${xLabel ?? 'x'} ${formatX(crossX)}`}
            rows={tooltipRows}
          />
        ) : null}
      </div>
    </div>
  );
}
