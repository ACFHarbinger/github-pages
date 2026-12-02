'use client';

import React, { useMemo } from 'react';
import type { ReactNode } from 'react';
import { area as d3Area, curveLinear, curveMonotoneX, line as d3Line, scaleLinear } from 'd3';
import { AxisBottom, AxisLeft, GridLines, ReferenceLines, leftMarginFor } from './Axis';
import { ChartDataTable } from './ChartDataTable';
import type { DataTableColumn } from './ChartDataTable';
import { ChartFrame, PLOT_SVG_CLASS } from './ChartFrame';
import { formatNumber } from './format';
import type { NumberFormatter } from './format';
import { ChartLegend } from './Legend';
import { innerSize, localPoint, nearestIndex, paddedExtent } from './plot';
import { ResponsiveContainer } from './ResponsiveContainer';
import { SeriesSymbol, symbolForSlot } from './symbols';
import { seriesColor } from './theme';
import { ChartTooltip, tooltipText } from './Tooltip';
import type { TooltipRow } from './Tooltip';
import type { ChartCommonProps, PlotContext, ReferenceLine } from './types';
import { useChartIds, useListNavigation } from './useChartNavigation';
import { useChartTheme } from './useChartTheme';

export interface XYPoint {
  x: number;
  y: number;
}

export interface LineSeries {
  id: string;
  label: string;
  points: ReadonlyArray<XYPoint>;
  /** Categorical slot; defaults to the series' index in the list. Keep it stable when filtering. */
  slot?: number;
}

export interface LineChartProps extends ChartCommonProps {
  series: ReadonlyArray<LineSeries>;
  xLabel?: string;
  yLabel?: string;
  xFormat?: NumberFormatter;
  yFormat?: NumberFormatter;
  xDomain?: [number, number];
  yDomain?: [number, number];
  /** Force zero into the y domain (default false; lines need not start at zero). */
  includeZero?: boolean;
  curve?: 'linear' | 'monotone';
  /** 10% area wash under each line (only sensible for 1–2 series). */
  area?: boolean;
  /** Draw a marker on every point (default: only when a series has ≤ 30 points). */
  showPoints?: boolean;
  referenceLines?: ReadonlyArray<ReferenceLine>;
  /** Extra SVG drawn in data coordinates, above gridlines and below the crosshair. */
  overlay?: (ctx: PlotContext) => ReactNode;
}

interface Row {
  x: number;
  values: Array<number | null>;
}

/** Multi-series line chart with a snapping crosshair and one tooltip listing every series. */
export function LineChart(props: LineChartProps) {
  const {
    series,
    xLabel,
    yLabel,
    xFormat = (v: number) => formatNumber(v),
    yFormat = (v: number) => formatNumber(v),
    xDomain,
    yDomain,
    includeZero = false,
    curve = 'linear',
    area = false,
    showPoints,
    referenceLines = [],
    overlay,
    height = 300,
    title,
    tableCaption,
    idPrefix,
  } = props;
  const ids = useChartIds(idPrefix);
  const theme = useChartTheme();

  const clean = useMemo(
    () =>
      series.map((s, i) => ({
        ...s,
        slot: s.slot ?? i,
        points: s.points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)).slice().sort((a, b) => a.x - b.x),
      })),
    [series],
  );

  const rows = useMemo<Row[]>(() => {
    const xs = Array.from(new Set(clean.flatMap((s) => s.points.map((p) => p.x)))).sort((a, b) => a - b);
    const lookups = clean.map((s) => new Map(s.points.map((p) => [p.x, p.y])));
    return xs.map((x) => ({ x, values: lookups.map((m) => (m.has(x) ? (m.get(x) as number) : null)) }));
  }, [clean]);
  const xsSorted = useMemo(() => rows.map((r) => r.x), [rows]);

  const nav = useListNavigation(rows.length);
  const isEmpty = rows.length === 0;

  const autoSummary = useMemo(() => {
    if (isEmpty) return '';
    const parts = clean
      .filter((s) => s.points.length > 0)
      .map((s) => {
        const ys = s.points.map((p) => p.y);
        const last = s.points[s.points.length - 1];
        return `${s.label} ranges from ${yFormat(Math.min(...ys))} to ${yFormat(Math.max(...ys))} and ends at ${yFormat(last.y)}`;
      });
    return `${clean.length} series over ${xLabel ?? 'x'} from ${xFormat(xsSorted[0])} to ${xFormat(xsSorted[xsSorted.length - 1])}. ${parts.join('; ')}.`;
  }, [clean, isEmpty, xFormat, yFormat, xLabel, xsSorted]);

  const tooltipFor = (index: number): { title: string; rows: TooltipRow[] } => {
    const row = rows[index];
    return {
      title: `${xLabel ?? 'x'} ${xFormat(row.x)}`,
      rows: clean.map((s, i) => ({ label: s.label, value: row.values[i] === null ? '—' : yFormat(row.values[i] as number), color: seriesColor(theme, s.slot) })),
    };
  };

  const active = nav.activeIndex !== null && nav.activeIndex < rows.length ? nav.activeIndex : null;
  const announcement = active !== null && nav.source === 'keyboard' ? tooltipText(tooltipFor(active).title, tooltipFor(active).rows) : '';

  const columns: DataTableColumn<Row>[] = [
    { key: 'x', header: xLabel ?? 'x', value: (r) => xFormat(r.x), numeric: true },
    ...clean.map((s, i) => ({ key: s.id, header: s.label, value: (r: Row) => (r.values[i] === null ? '—' : yFormat(r.values[i] as number)), numeric: true })),
  ];

  return (
    <ChartFrame
      {...props}
      ids={ids}
      autoSummary={autoSummary}
      isEmpty={isEmpty}
      hint="Use left and right arrow keys to move between x positions; Home and End jump to the ends; Escape clears."
      announcement={announcement}
      legend={clean.length > 1 ? <ChartLegend items={clean.map((s) => ({ id: s.id, label: s.label, slot: s.slot }))} theme={theme} keyShape="line" /> : null}
      table={<ChartDataTable caption={tableCaption ?? `Data for ${title}`} columns={columns} rows={rows} />}
    >
      <ResponsiveContainer height={height}>
        {({ width, height: h }) => {
          const yDom = yDomain ?? paddedExtent(clean.flatMap((s) => s.points.map((p) => p.y)).concat(referenceLines.filter((r) => r.axis === 'y').map((r) => r.value)), includeZero);
          const xDom = xDomain ?? paddedExtent(xsSorted);
          const yProbe = scaleLinear().domain(yDom).range([h, 0]).nice();
          const margin = { top: 12, right: 16, bottom: xLabel ? 44 : 28, left: leftMarginFor(yProbe, h, Boolean(yLabel), props.yFormat) };
          const { innerWidth, innerHeight } = innerSize(width, h, margin);
          const x = scaleLinear().domain(xDom).range([0, innerWidth]);
          const y = scaleLinear().domain(yDom).range([innerHeight, 0]).nice();
          const curveFactory = curve === 'monotone' ? curveMonotoneX : curveLinear;
          const lineGen = d3Line<XYPoint>()
            .x((p) => x(p.x))
            .y((p) => y(p.y))
            .curve(curveFactory);
          const areaGen = d3Area<XYPoint>()
            .x((p) => x(p.x))
            .y0(y(Math.max(y.domain()[0], Math.min(0, y.domain()[1]))))
            .y1((p) => y(p.y))
            .curve(curveFactory);
          const ctx: PlotContext = { xScale: x, yScale: y, innerWidth, innerHeight, theme };
          const tip = active !== null ? tooltipFor(active) : null;
          const ax = active !== null ? x(rows[active].x) : 0;
          const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
            const p = localPoint(e, width, h);
            const idx = nearestIndex(xsSorted, x.invert(p.x - margin.left));
            if (idx !== nav.activeIndex) nav.setActive(idx, 'pointer');
          };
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
                  <ReferenceLines lines={referenceLines} xScale={x} yScale={y} innerWidth={innerWidth} innerHeight={innerHeight} theme={theme} />
                  {overlay ? overlay(ctx) : null}
                  {clean.map((s) => {
                    const color = seriesColor(theme, s.slot);
                    const dots = showPoints ?? s.points.length <= 30;
                    return (
                      <g key={s.id} aria-hidden="true" data-series={s.id}>
                        {area ? <path d={areaGen(s.points as XYPoint[]) ?? ''} fill={color} opacity={0.1} /> : null}
                        <path d={lineGen(s.points as XYPoint[]) ?? ''} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                        {dots
                          ? s.points.map((p, j) => (
                              <SeriesSymbol key={j} name={symbolForSlot(s.slot)} x={x(p.x)} y={y(p.y)} size={8} fill={color} stroke={theme.surface} strokeWidth={2} />
                            ))
                          : null}
                      </g>
                    );
                  })}
                  {active !== null ? (
                    <g aria-hidden="true" data-testid="crosshair">
                      <line x1={ax} x2={ax} y1={0} y2={innerHeight} stroke={theme.textMuted} strokeWidth={1} />
                      {clean.map((s, i) => {
                        const v = rows[active].values[i];
                        return v === null ? null : (
                          <SeriesSymbol key={s.id} name={symbolForSlot(s.slot)} x={ax} y={y(v)} size={10} fill={seriesColor(theme, s.slot)} stroke={theme.surface} strokeWidth={2} />
                        );
                      })}
                    </g>
                  ) : null}
                  <g transform={`translate(0,${innerHeight})`}>
                    <AxisBottom scale={x} length={innerWidth} theme={theme} label={xLabel} tickFormat={props.xFormat} />
                  </g>
                  <AxisLeft scale={y} length={innerHeight} theme={theme} label={yLabel} tickFormat={props.yFormat} labelOffset={margin.left - 12} />
                </g>
              </svg>
              {tip ? <ChartTooltip x={ax + margin.left} y={margin.top + 8} containerWidth={width} containerHeight={h} title={tip.title} rows={tip.rows} /> : null}
            </>
          );
        }}
      </ResponsiveContainer>
    </ChartFrame>
  );
}
