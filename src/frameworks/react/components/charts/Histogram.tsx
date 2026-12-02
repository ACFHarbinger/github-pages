'use client';

import React, { useMemo } from 'react';
import type { ReactNode } from 'react';
import { scaleLinear } from 'd3';
import { histogram as computeHistogram } from '@/src/utils/stats/histogram';
import type { BinningMethod, HistogramBin, HistogramResult } from '@/src/utils/stats/histogram';
import type { MaybeNumber } from '@/src/utils/stats/errors';
import { AxisBottom, AxisLeft, GridLines, ReferenceLines, leftMarginFor } from './Axis';
import { ChartDataTable } from './ChartDataTable';
import type { DataTableColumn } from './ChartDataTable';
import { ChartFrame, PLOT_SVG_CLASS } from './ChartFrame';
import { formatNumber, formatPercent } from './format';
import type { NumberFormatter } from './format';
import { barPath, innerSize, localPoint } from './plot';
import { ResponsiveContainer } from './ResponsiveContainer';
import { seriesColor } from './theme';
import { ChartTooltip, tooltipText } from './Tooltip';
import type { ChartCommonProps, PlotContext, ReferenceLine } from './types';
import { useChartIds, useListNavigation } from './useChartNavigation';
import { useChartTheme } from './useChartTheme';

const METHOD_NAMES: Record<HistogramResult['method'], string> = {
  'freedman-diaconis': 'Freedman–Diaconis',
  sturges: 'Sturges',
  scott: 'Scott',
  sqrt: 'square-root',
  'fixed-count': 'fixed bin count',
  'fixed-width': 'fixed bin width',
};

export interface HistogramProps extends ChartCommonProps {
  /** Raw values (missing/non-finite are dropped and counted). Ignored if `result` is given. */
  values?: ReadonlyArray<MaybeNumber>;
  /** Precomputed bins from `histogram()` in `src/utils/stats`. */
  result?: HistogramResult;
  /** Binning rule when `values` are given (default Freedman–Diaconis). */
  method?: BinningMethod;
  binCount?: number;
  /** y as raw counts (default) or as density (so overlays like a normal pdf line up). */
  yMode?: 'count' | 'density';
  xLabel?: string;
  xFormat?: NumberFormatter;
  slot?: number;
  referenceLines?: ReadonlyArray<ReferenceLine>;
  /** Extra SVG in data coordinates (y in the current yMode), e.g. a fitted density curve. */
  overlay?: (ctx: PlotContext) => ReactNode;
}

/** Histogram with equal-width bins (adjacent columns separated by a 2px surface gap). */
export function Histogram(props: HistogramProps) {
  const { values, result: given, method = 'freedman-diaconis', binCount, yMode = 'count', xLabel, xFormat = (v: number) => formatNumber(v), slot = 0, referenceLines = [], overlay, height = 280, title, tableCaption, idPrefix } = props;
  const ids = useChartIds(idPrefix);
  const theme = useChartTheme();
  const result = useMemo<HistogramResult | null>(() => {
    if (given) return given;
    if (!values) return null;
    return computeHistogram(values, binCount ? { binCount } : { method });
  }, [given, values, method, binCount]);
  const bins = useMemo(() => result?.bins ?? [], [result]);
  const nav = useListNavigation(bins.length);
  const isEmpty = !result || result.n === 0 || bins.length === 0;
  const yOf = (b: HistogramBin) => (yMode === 'density' ? b.density : b.count);
  const yFmt = (v: number) => (yMode === 'density' ? formatNumber(v) : formatNumber(v));

  const autoSummary = useMemo(() => {
    if (!result || isEmpty) return '';
    let peak = bins[0];
    for (const b of bins) if (b.count > peak.count) peak = b;
    const missing = result.missing > 0 ? ` ${result.missing} missing value${result.missing === 1 ? '' : 's'} excluded.` : '';
    return `${result.n} values in ${bins.length} bins of width ${xFormat(result.binWidth)} (${METHOD_NAMES[result.method]} rule), from ${xFormat(result.domain[0])} to ${xFormat(result.domain[1])}. The most populated bin is ${xFormat(peak.x0)} to ${xFormat(peak.x1)} with ${peak.count} values (${formatPercent(peak.fraction)}).${missing}`;
  }, [result, bins, isEmpty, xFormat]);

  const tipFor = (b: HistogramBin, i: number) => ({
    title: `${xFormat(b.x0)} to ${xFormat(b.x1)}${i === bins.length - 1 ? ' (inclusive)' : ''}`,
    rows: [
      { label: 'Count', value: formatNumber(b.count), color: seriesColor(theme, slot) },
      { label: 'Share', value: formatPercent(b.fraction) },
      ...(yMode === 'density' ? [{ label: 'Density', value: formatNumber(b.density) }] : []),
    ],
  });
  const active = nav.activeIndex !== null && nav.activeIndex < bins.length ? nav.activeIndex : null;
  const announcement = active !== null && nav.source === 'keyboard' ? tooltipText(tipFor(bins[active], active).title, tipFor(bins[active], active).rows) : '';

  const columns: DataTableColumn<HistogramBin>[] = [
    { key: 'range', header: `${xLabel ?? 'Bin'} range`, value: (b) => `${xFormat(b.x0)} – ${xFormat(b.x1)}` },
    { key: 'count', header: 'Count', value: (b) => formatNumber(b.count), numeric: true },
    { key: 'share', header: 'Share', value: (b) => formatPercent(b.fraction), numeric: true },
    { key: 'density', header: 'Density', value: (b) => formatNumber(b.density), numeric: true },
  ];

  return (
    <ChartFrame
      {...props}
      ids={ids}
      autoSummary={autoSummary}
      isEmpty={isEmpty}
      hint="Use left and right arrow keys to move between bins; Home and End jump to the ends; Escape clears."
      announcement={announcement}
      table={<ChartDataTable caption={tableCaption ?? `Bins for ${title}`} columns={columns} rows={bins} />}
    >
      <ResponsiveContainer height={height}>
        {({ width, height: h }) => {
          if (!result) return null;
          const yMax = Math.max(...bins.map(yOf), 0) || 1;
          const yLabel = yMode === 'density' ? 'Density' : 'Count';
          const probe = scaleLinear().domain([0, yMax]).range([h, 0]).nice();
          const margin = { top: 12, right: 16, bottom: xLabel ? 44 : 28, left: leftMarginFor(probe, h, true) };
          const { innerWidth, innerHeight } = innerSize(width, h, margin);
          const x = scaleLinear().domain(result.domain).range([0, innerWidth]);
          const y = scaleLinear().domain([0, yMax]).range([innerHeight, 0]).nice();
          const ctx: PlotContext = { xScale: x, yScale: y, innerWidth, innerHeight, theme };
          const fill = seriesColor(theme, slot);
          const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
            const px = localPoint(e, width, h).x - margin.left;
            const value = x.invert(px);
            let idx = bins.findIndex((b) => value >= b.x0 && value < b.x1);
            if (idx < 0) idx = value < result.domain[0] ? 0 : bins.length - 1;
            if (idx !== nav.activeIndex) nav.setActive(idx, 'pointer');
          };
          const b = active !== null ? bins[active] : null;
          return (
            <>
              <svg
                width={width}
                height={h}
                viewBox={`0 0 ${width} ${h}`}
                role="img"
                aria-labelledby={ids.title}
                aria-describedby={`${ids.summary} ${ids.hint}`}
                tabIndex={0}
                className={PLOT_SVG_CLASS}
                onKeyDown={nav.onKeyDown}
                onBlur={nav.onBlur}
                onPointerMove={onPointerMove}
                onPointerLeave={nav.clear}
              >
                <g transform={`translate(${margin.left},${margin.top})`}>
                  <GridLines scale={y} direction="horizontal" length={innerWidth} axisLength={innerHeight} theme={theme} />
                  <g aria-hidden="true">
                    {bins.map((bin, i) => {
                      const x0 = x(bin.x0) + 1;
                      const w = Math.max(1, x(bin.x1) - x(bin.x0) - 2);
                      const top = y(yOf(bin));
                      return (
                        <path key={i} d={barPath(x0, top, w, innerHeight - top, 4, 'top')} fill={fill} opacity={active !== null && active !== i ? 0.55 : 1} />
                      );
                    })}
                  </g>
                  {overlay ? overlay(ctx) : null}
                  <ReferenceLines lines={referenceLines} xScale={x} yScale={y} innerWidth={innerWidth} innerHeight={innerHeight} theme={theme} />
                  <g transform={`translate(0,${innerHeight})`}>
                    <AxisBottom scale={x} length={innerWidth} theme={theme} label={xLabel} tickFormat={props.xFormat} />
                  </g>
                  <AxisLeft scale={y} length={innerHeight} theme={theme} label={yLabel} tickFormat={yMode === 'count' ? undefined : yFmt} labelOffset={margin.left - 12} />
                </g>
              </svg>
              {b && active !== null ? (
                <ChartTooltip
                  x={x((b.x0 + b.x1) / 2) + margin.left}
                  y={y(yOf(b)) + margin.top}
                  containerWidth={width}
                  containerHeight={h}
                  title={tipFor(b, active).title}
                  rows={tipFor(b, active).rows}
                />
              ) : null}
            </>
          );
        }}
      </ResponsiveContainer>
    </ChartFrame>
  );
}
