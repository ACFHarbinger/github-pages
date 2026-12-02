'use client';

import React, { useMemo } from 'react';
import type { ReactNode } from 'react';
import { Delaunay, scaleLinear } from 'd3';
import { pearson } from '@/src/utils/stats/correlation';
import { AxisBottom, AxisLeft, GridLines, ReferenceLines, leftMarginFor } from './Axis';
import { ChartDataTable } from './ChartDataTable';
import type { DataTableColumn } from './ChartDataTable';
import { ChartFrame, PLOT_SVG_CLASS } from './ChartFrame';
import { formatNumber } from './format';
import type { NumberFormatter } from './format';
import { ChartLegend } from './Legend';
import { innerSize, localPoint, paddedExtent } from './plot';
import { ResponsiveContainer } from './ResponsiveContainer';
import { SeriesSymbol, symbolForSlot } from './symbols';
import { seriesColor } from './theme';
import { ChartTooltip, tooltipText } from './Tooltip';
import type { TooltipRow } from './Tooltip';
import type { ChartCommonProps, PlotContext, ReferenceLine } from './types';
import { useChartIds, useListNavigation } from './useChartNavigation';
import { useChartTheme } from './useChartTheme';

export interface ScatterDatum {
  x: number;
  y: number;
  /** Point name shown in the tooltip and table (e.g. row id). */
  label?: string;
  /** Group name; colors and marker shapes follow `groups` order. */
  group?: string;
}

export interface ScatterPlotProps extends ChartCommonProps {
  points: ReadonlyArray<ScatterDatum>;
  /** Fixed group order → slots (keep it stable when filtering). Defaults to first-seen order. */
  groups?: ReadonlyArray<string>;
  xLabel?: string;
  yLabel?: string;
  xFormat?: NumberFormatter;
  yFormat?: NumberFormatter;
  xDomain?: [number, number];
  yDomain?: [number, number];
  /** Marker diameter in px (≥ 8). */
  pointSize?: number;
  referenceLines?: ReadonlyArray<ReferenceLine>;
  /** Extra SVG in data coordinates (fit lines, biplot arrows), drawn under the points. */
  overlay?: (ctx: PlotContext) => ReactNode;
  /** Index (into `points`) to highlight persistently. */
  selectedIndex?: number | null;
  /** Click / Enter on a point. */
  onSelectPoint?: (index: number) => void;
  /** Include Pearson r in the auto summary (default true). */
  summarizeCorrelation?: boolean;
}

interface Clean extends ScatterDatum {
  index: number;
  slot: number;
}

/**
 * Scatter plot with grouped markers (color + shape), nearest-point hover via
 * a Delaunay layer (no need to hit a tiny dot), and keyboard stepping through
 * points in ascending x.
 */
export function ScatterPlot(props: ScatterPlotProps) {
  const {
    points,
    groups,
    xLabel,
    yLabel,
    xFormat = (v: number) => formatNumber(v),
    yFormat = (v: number) => formatNumber(v),
    xDomain,
    yDomain,
    pointSize = 8,
    referenceLines = [],
    overlay,
    selectedIndex = null,
    onSelectPoint,
    summarizeCorrelation = true,
    height = 320,
    title,
    tableCaption,
    idPrefix,
  } = props;
  const ids = useChartIds(idPrefix);
  const theme = useChartTheme();

  const groupOrder = useMemo(() => {
    if (groups) return [...groups];
    const seen: string[] = [];
    for (const p of points) if (p.group !== undefined && !seen.includes(p.group)) seen.push(p.group);
    return seen;
  }, [groups, points]);

  const clean = useMemo<Clean[]>(
    () =>
      points
        .map((p, index) => ({ ...p, index, slot: p.group === undefined ? 0 : Math.max(0, groupOrder.indexOf(p.group)) }))
        .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)),
    [points, groupOrder],
  );
  // Keyboard order: ascending x, ties by y.
  const order = useMemo(() => clean.map((_, i) => i).sort((a, b) => clean[a].x - clean[b].x || clean[a].y - clean[b].y), [clean]);
  const nav = useListNavigation(order.length, { onSelect: onSelectPoint ? (k) => onSelectPoint(clean[order[k]].index) : undefined });
  const isEmpty = clean.length === 0;

  const autoSummary = useMemo(() => {
    if (isEmpty) return '';
    const xs = clean.map((p) => p.x);
    const ys = clean.map((p) => p.y);
    let text = `${clean.length} points${groupOrder.length > 1 ? ` in ${groupOrder.length} groups` : ''}. ${xLabel ?? 'x'} spans ${xFormat(Math.min(...xs))} to ${xFormat(Math.max(...xs))}; ${yLabel ?? 'y'} spans ${yFormat(Math.min(...ys))} to ${yFormat(Math.max(...ys))}.`;
    if (summarizeCorrelation && clean.length >= 3) {
      const r = pearson(xs, ys);
      if (Number.isFinite(r)) text += ` Pearson correlation r = ${r.toFixed(2)}.`;
    }
    return text;
  }, [clean, isEmpty, groupOrder.length, xLabel, yLabel, xFormat, yFormat, summarizeCorrelation]);

  const tipFor = (p: Clean): { title: string; rows: TooltipRow[] } => ({
    title: p.label ?? (p.group ? `${p.group}` : `Point ${p.index + 1}`),
    rows: [
      ...(p.group && p.label ? [{ label: 'Group', value: p.group, color: seriesColor(theme, p.slot) }] : []),
      { label: xLabel ?? 'x', value: xFormat(p.x) },
      { label: yLabel ?? 'y', value: yFormat(p.y) },
    ],
  });

  const activeK = nav.activeIndex !== null && nav.activeIndex < order.length ? nav.activeIndex : null;
  const activePoint = activeK !== null ? clean[order[activeK]] : null;
  const announcement = activePoint && nav.source === 'keyboard' ? `${tooltipText(tipFor(activePoint).title, tipFor(activePoint).rows)}. Point ${activeK! + 1} of ${order.length}.` : '';

  const columns: DataTableColumn<Clean>[] = [
    { key: 'label', header: 'Point', value: (p) => p.label ?? String(p.index + 1) },
    ...(groupOrder.length > 0 ? [{ key: 'group', header: 'Group', value: (p: Clean) => p.group ?? '—' }] : []),
    { key: 'x', header: xLabel ?? 'x', value: (p) => xFormat(p.x), numeric: true },
    { key: 'y', header: yLabel ?? 'y', value: (p) => yFormat(p.y), numeric: true },
  ];

  return (
    <ChartFrame
      {...props}
      ids={ids}
      autoSummary={autoSummary}
      isEmpty={isEmpty}
      hint={`Use arrow keys to step through points in order of ${xLabel ?? 'x'}; Home and End jump to the ends${onSelectPoint ? '; Enter selects a point' : ''}; Escape clears.`}
      announcement={announcement}
      legend={groupOrder.length > 1 ? <ChartLegend items={groupOrder.map((g, i) => ({ id: g, label: g, slot: i }))} theme={theme} keyShape="symbol" /> : null}
      table={<ChartDataTable caption={tableCaption ?? `Data for ${title}`} columns={columns} rows={clean} />}
    >
      <ResponsiveContainer height={height}>
        {({ width, height: h }) => {
          const yDom = yDomain ?? paddedExtent(clean.map((p) => p.y));
          const xDom = xDomain ?? paddedExtent(clean.map((p) => p.x));
          const yProbe = scaleLinear().domain(yDom).range([h, 0]).nice();
          const margin = { top: 12, right: 16, bottom: xLabel ? 44 : 28, left: leftMarginFor(yProbe, h, Boolean(yLabel), props.yFormat) };
          const { innerWidth, innerHeight } = innerSize(width, h, margin);
          const x = scaleLinear().domain(xDom).range([0, innerWidth]).nice();
          const y = scaleLinear().domain(yDom).range([innerHeight, 0]).nice();
          const ctx: PlotContext = { xScale: x, yScale: y, innerWidth, innerHeight, theme };
          const delaunay = Delaunay.from(
            clean,
            (p) => x(p.x),
            (p) => y(p.y),
          );
          const posInOrder = new Map(order.map((ci, k) => [ci, k]));
          const findNearest = (e: React.PointerEvent<SVGSVGElement>): number | null => {
            const lp = localPoint(e, width, h);
            const px = lp.x - margin.left;
            const py = lp.y - margin.top;
            const ci = delaunay.find(px, py);
            if (ci < 0 || ci >= clean.length) return null;
            const d = Math.hypot(x(clean[ci].x) - px, y(clean[ci].y) - py);
            return d <= 40 ? ci : null;
          };
          const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
            const ci = findNearest(e);
            const k = ci === null ? null : posInOrder.get(ci) ?? null;
            if (k !== nav.activeIndex) nav.setActive(k, 'pointer');
          };
          const onClick = (e: React.PointerEvent<SVGSVGElement> | React.MouseEvent<SVGSVGElement>) => {
            if (!onSelectPoint) return;
            const ci = findNearest(e as React.PointerEvent<SVGSVGElement>);
            if (ci !== null) onSelectPoint(clean[ci].index);
          };
          const tip = activePoint ? tipFor(activePoint) : null;
          const selected = selectedIndex === null ? null : clean.find((p) => p.index === selectedIndex) ?? null;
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
                className={`${PLOT_SVG_CLASS} ${onSelectPoint ? 'cursor-pointer' : ''}`}
                onKeyDown={nav.onKeyDown}
                onBlur={nav.onBlur}
                onPointerMove={onPointerMove}
                onPointerLeave={nav.clear}
                onClick={onClick}
              >
                <g transform={`translate(${margin.left},${margin.top})`}>
                  <GridLines scale={y} direction="horizontal" length={innerWidth} axisLength={innerHeight} theme={theme} />
                  <GridLines scale={x} direction="vertical" length={innerHeight} axisLength={innerWidth} theme={theme} />
                  <ReferenceLines lines={referenceLines} xScale={x} yScale={y} innerWidth={innerWidth} innerHeight={innerHeight} theme={theme} />
                  {overlay ? overlay(ctx) : null}
                  <g aria-hidden="true">
                    {clean.map((p) => (
                      <SeriesSymbol
                        key={p.index}
                        name={symbolForSlot(p.slot)}
                        x={x(p.x)}
                        y={y(p.y)}
                        size={pointSize}
                        fill={seriesColor(theme, p.slot)}
                        stroke={theme.surface}
                        strokeWidth={2}
                        opacity={clean.length > 400 ? 0.7 : 0.9}
                      />
                    ))}
                  </g>
                  {selected ? (
                    <circle aria-hidden="true" data-testid="selected-point" cx={x(selected.x)} cy={y(selected.y)} r={pointSize} fill="none" stroke={theme.text} strokeWidth={2} />
                  ) : null}
                  {activePoint ? (
                    <circle aria-hidden="true" data-testid="active-point" cx={x(activePoint.x)} cy={y(activePoint.y)} r={pointSize / 2 + 4} fill="none" stroke={theme.text} strokeWidth={1.5} />
                  ) : null}
                  <g transform={`translate(0,${innerHeight})`}>
                    <AxisBottom scale={x} length={innerWidth} theme={theme} label={xLabel} tickFormat={props.xFormat} />
                  </g>
                  <AxisLeft scale={y} length={innerHeight} theme={theme} label={yLabel} tickFormat={props.yFormat} labelOffset={margin.left - 12} />
                </g>
              </svg>
              {tip && activePoint ? (
                <ChartTooltip x={x(activePoint.x) + margin.left} y={y(activePoint.y) + margin.top} containerWidth={width} containerHeight={h} title={tip.title} rows={tip.rows} />
              ) : null}
            </>
          );
        }}
      </ResponsiveContainer>
    </ChartFrame>
  );
}
