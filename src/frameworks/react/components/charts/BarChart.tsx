'use client';

import React, { useMemo } from 'react';
import { scaleBand, scaleLinear } from 'd3';
import { AxisBottom, AxisLeft, GridLines, leftMarginFor } from './Axis';
import { ChartDataTable } from './ChartDataTable';
import type { DataTableColumn } from './ChartDataTable';
import { ChartFrame, PLOT_SVG_CLASS } from './ChartFrame';
import { estimateTextWidth, formatNumber, truncateLabel } from './format';
import type { NumberFormatter } from './format';
import { barPath, innerSize, paddedExtent } from './plot';
import { ResponsiveContainer } from './ResponsiveContainer';
import { seriesColor } from './theme';
import { ChartTooltip, tooltipText } from './Tooltip';
import type { ChartCommonProps } from './types';
import { useChartIds, useListNavigation } from './useChartNavigation';
import { useChartTheme } from './useChartTheme';

export interface BarDatum {
  label: string;
  value: number;
  /** Optional per-bar slot (e.g. to highlight one bar); defaults to the chart's `slot`. */
  slot?: number;
  /** Optional extra text for the tooltip/table (e.g. a source or note). */
  note?: string;
}

export interface BarChartProps extends ChartCommonProps {
  data: ReadonlyArray<BarDatum>;
  /** 'vertical' = columns, 'horizontal' = bars (better for long labels / mobile). */
  orientation?: 'vertical' | 'horizontal';
  categoryLabel?: string;
  valueLabel?: string;
  valueFormat?: NumberFormatter;
  /** Categorical slot for all bars (default 0). */
  slot?: number;
  /** Print the value at each bar tip (default: when there are ≤ 8 bars). */
  showValues?: boolean;
  /** Force the value domain (default: data extent including zero). */
  valueDomain?: [number, number];
  /** Click / Enter on a bar. */
  onSelectBar?: (index: number) => void;
}

const MAX_BAR = 24;
type BarEnd = 'top' | 'bottom' | 'left' | 'right';

/** Single-series bar/column chart. Bars grow from a zero baseline (negatives supported). */
export function BarChart(props: BarChartProps) {
  const {
    data,
    orientation = 'vertical',
    categoryLabel,
    valueLabel,
    valueFormat = (v: number) => formatNumber(v),
    slot = 0,
    showValues,
    valueDomain,
    onSelectBar,
    title,
    tableCaption,
    idPrefix,
  } = props;
  const horizontal = orientation === 'horizontal';
  const height = props.height ?? (horizontal ? Math.max(160, data.length * 32 + 56) : 300);
  const ids = useChartIds(idPrefix);
  const theme = useChartTheme();
  const clean = useMemo(() => data.filter((d) => Number.isFinite(d.value)), [data]);
  const nav = useListNavigation(clean.length, { onSelect: onSelectBar });
  const isEmpty = clean.length === 0;
  const labels = showValues ?? clean.length <= 8;

  const autoSummary = useMemo(() => {
    if (isEmpty) return '';
    let hi = clean[0];
    let lo = clean[0];
    for (const d of clean) {
      if (d.value > hi.value) hi = d;
      if (d.value < lo.value) lo = d;
    }
    return `${clean.length} ${categoryLabel ? `${categoryLabel.toLowerCase()} values` : 'bars'}. Highest: ${hi.label} at ${valueFormat(hi.value)}; lowest: ${lo.label} at ${valueFormat(lo.value)}.`;
  }, [clean, isEmpty, categoryLabel, valueFormat]);

  const tipRows = (d: BarDatum) => [
    { label: valueLabel ?? 'Value', value: valueFormat(d.value), color: seriesColor(theme, d.slot ?? slot) },
    ...(d.note ? [{ label: 'Note', value: d.note }] : []),
  ];
  const active = nav.activeIndex !== null && nav.activeIndex < clean.length ? nav.activeIndex : null;
  const announcement = active !== null && nav.source === 'keyboard' ? `${tooltipText(clean[active].label, tipRows(clean[active]))}. Bar ${active + 1} of ${clean.length}.` : '';

  const columns: DataTableColumn<BarDatum>[] = [
    { key: 'label', header: categoryLabel ?? 'Category', value: (d) => d.label },
    { key: 'value', header: valueLabel ?? 'Value', value: (d) => valueFormat(d.value), numeric: true },
    ...(clean.some((d) => d.note) ? [{ key: 'note', header: 'Note', value: (d: BarDatum) => d.note ?? '' }] : []),
  ];

  return (
    <ChartFrame
      {...props}
      ids={ids}
      autoSummary={autoSummary}
      isEmpty={isEmpty}
      hint={`Use arrow keys to move between bars; Home and End jump to the ends${onSelectBar ? '; Enter selects' : ''}; Escape clears.`}
      announcement={announcement}
      table={<ChartDataTable caption={tableCaption ?? `Data for ${title}`} columns={columns} rows={clean} />}
    >
      <ResponsiveContainer height={height}>
        {({ width, height: h }) => {
          const vDom = valueDomain ?? paddedExtent(clean.map((d) => d.value), true);
          const cats = clean.map((d, i) => `${i}`);
          const maxLabel = Math.max(...clean.map((d) => d.label.length));
          const valueText = Math.max(...clean.map((d) => estimateTextWidth(valueFormat(d.value))));
          let margin;
          if (horizontal) {
            const labelChars = Math.min(maxLabel, width < 420 ? 12 : 22);
            margin = { top: 8, right: labels ? Math.ceil(valueText) + 12 : 16, bottom: valueLabel ? 44 : 28, left: Math.ceil(labelChars * 11 * 0.6) + 14 };
          } else {
            const probe = scaleLinear().domain(vDom).range([h, 0]).nice();
            margin = { top: labels ? 20 : 12, right: 16, bottom: categoryLabel ? 48 : 32, left: leftMarginFor(probe, h, Boolean(valueLabel), props.valueFormat) };
          }
          const { innerWidth, innerHeight } = innerSize(width, h, margin);
          const band = scaleBand<string>()
            .domain(cats)
            .range(horizontal ? [0, innerHeight] : [0, innerWidth])
            .paddingInner(0.2)
            .paddingOuter(0.1);
          const v = scaleLinear()
            .domain(vDom)
            .range(horizontal ? [0, innerWidth] : [innerHeight, 0])
            .nice();
          const thickness = Math.min(MAX_BAR, band.bandwidth());
          const offset = (band.bandwidth() - thickness) / 2;
          const zero = v(Math.max(v.domain()[0], Math.min(0, v.domain()[1])));
          // Band axis labels: map index keys back to (truncated) labels.
          const labelBand = scaleBand<string>()
            .domain(clean.map((d) => d.label))
            .range(band.range() as [number, number])
            .paddingInner(0.2)
            .paddingOuter(0.1);
          const geometry = clean.map((d, i) => {
            const start = band(`${i}`) ?? 0;
            const pv = v(d.value);
            if (horizontal) {
              const x0 = Math.min(zero, pv);
              const w = Math.abs(pv - zero);
              return { d, x: x0, y: start + offset, w, hgt: thickness, end: (d.value >= 0 ? 'right' : 'left') as BarEnd, cx: pv, cy: start + band.bandwidth() / 2, hitX: 0, hitY: start, hitW: innerWidth, hitH: band.bandwidth() };
            }
            const y0 = Math.min(zero, pv);
            const hh = Math.abs(pv - zero);
            return { d, x: start + offset, y: y0, w: thickness, hgt: hh, end: (d.value >= 0 ? 'top' : 'bottom') as BarEnd, cx: start + band.bandwidth() / 2, cy: pv, hitX: start, hitY: 0, hitW: band.bandwidth(), hitH: innerHeight };
          });
          const g = active !== null ? geometry[active] : null;
          const hasDuplicates = new Set(clean.map((d) => d.label)).size !== clean.length;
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
                onPointerLeave={nav.clear}
              >
                <g transform={`translate(${margin.left},${margin.top})`}>
                  <GridLines scale={v} direction={horizontal ? 'vertical' : 'horizontal'} length={horizontal ? innerHeight : innerWidth} axisLength={horizontal ? innerWidth : innerHeight} theme={theme} />
                  {geometry.map((gm, i) => {
                    const fill = seriesColor(theme, gm.d.slot ?? slot);
                    const isActive = i === active;
                    return (
                      <g key={i} data-bar-index={i}>
                        <path d={barPath(gm.x, gm.y, gm.w, gm.hgt, 4, gm.end)} fill={fill} opacity={active !== null && !isActive ? 0.55 : 1} aria-hidden="true" />
                        {labels ? (
                          <text
                            aria-hidden="true"
                            x={horizontal ? (gm.d.value >= 0 ? gm.x + gm.w + 4 : gm.x - 4) : gm.cx}
                            y={horizontal ? gm.cy : gm.d.value >= 0 ? gm.y - 4 : gm.y + gm.hgt + 12}
                            dy={horizontal ? '0.32em' : undefined}
                            textAnchor={horizontal ? (gm.d.value >= 0 ? 'start' : 'end') : 'middle'}
                            fontSize={11}
                            fill={theme.text}
                            style={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {valueFormat(gm.d.value)}
                          </text>
                        ) : null}
                        <rect
                          x={gm.hitX}
                          y={gm.hitY}
                          width={gm.hitW}
                          height={gm.hitH}
                          fill="transparent"
                          onPointerEnter={() => nav.setActive(i, 'pointer')}
                          onClick={onSelectBar ? () => onSelectBar(i) : undefined}
                          className={onSelectBar ? 'cursor-pointer' : undefined}
                        />
                      </g>
                    );
                  })}
                  {/* Baseline */}
                  {horizontal ? (
                    <line aria-hidden="true" x1={zero} x2={zero} y1={0} y2={innerHeight} stroke={theme.axis} strokeWidth={1} />
                  ) : (
                    <line aria-hidden="true" x1={0} x2={innerWidth} y1={zero} y2={zero} stroke={theme.axis} strokeWidth={1} />
                  )}
                  {horizontal ? (
                    <>
                      <AxisLeft scale={hasDuplicates ? band : labelBand} length={innerHeight} theme={theme} maxLabelChars={width < 420 ? 12 : 22} labelOffset={margin.left - 12} />
                      <g transform={`translate(0,${innerHeight})`}>
                        <AxisBottom scale={v} length={innerWidth} theme={theme} label={valueLabel} tickFormat={props.valueFormat} domainLine={false} />
                      </g>
                    </>
                  ) : (
                    <>
                      <g transform={`translate(0,${innerHeight})`}>
                        <AxisBottom scale={hasDuplicates ? band : labelBand} length={innerWidth} theme={theme} label={categoryLabel} domainLine={false} maxLabelChars={Math.max(4, Math.floor(band.bandwidth() / 6.5))} />
                      </g>
                      <AxisLeft scale={v} length={innerHeight} theme={theme} label={valueLabel} tickFormat={props.valueFormat} labelOffset={margin.left - 12} />
                    </>
                  )}
                </g>
              </svg>
              {g ? (
                <ChartTooltip
                  x={g.cx + margin.left}
                  y={g.cy + margin.top}
                  containerWidth={width}
                  containerHeight={h}
                  title={truncateLabel(g.d.label, 60)}
                  rows={tipRows(g.d)}
                />
              ) : null}
            </>
          );
        }}
      </ResponsiveContainer>
    </ChartFrame>
  );
}
