'use client';

import React, { useMemo } from 'react';
import { scaleBand, scaleLinear } from 'd3';
import { boxPlotStats } from '@/src/utils/stats/boxplot';
import type { BoxPlotStats } from '@/src/utils/stats/boxplot';
import type { MaybeNumber } from '@/src/utils/stats/errors';
import { AxisBottom, AxisLeft, GridLines, leftMarginFor } from './Axis';
import { ChartDataTable } from './ChartDataTable';
import type { DataTableColumn } from './ChartDataTable';
import { ChartFrame, PLOT_SVG_CLASS } from './ChartFrame';
import { formatNumber } from './format';
import type { NumberFormatter } from './format';
import { innerSize, paddedExtent } from './plot';
import { ResponsiveContainer } from './ResponsiveContainer';
import { SeriesSymbol, symbolForSlot } from './symbols';
import { seriesColor } from './theme';
import { ChartTooltip, tooltipText } from './Tooltip';
import type { ChartCommonProps } from './types';
import { useChartIds, useListNavigation } from './useChartNavigation';
import { useChartTheme } from './useChartTheme';

export interface BoxGroup {
  label: string;
  /** Raw observations (stats computed with Tukey 1.5·IQR whiskers)… */
  values?: ReadonlyArray<MaybeNumber>;
  /** …or precomputed stats from `boxPlotStats()`. */
  stats?: BoxPlotStats;
  /** Slot for this group (default: its index when `colorByGroup`, else 0). */
  slot?: number;
}

export interface BoxPlotProps extends ChartCommonProps {
  groups: ReadonlyArray<BoxGroup>;
  valueLabel?: string;
  groupLabel?: string;
  valueFormat?: NumberFormatter;
  /** Give each group its own categorical color (default false: one color, groups are named on the axis). */
  colorByGroup?: boolean;
  /** Mark the mean with a diamond (default true). */
  showMean?: boolean;
}

interface Row {
  label: string;
  stats: BoxPlotStats;
  slot: number;
}

/** Tukey box plots (quartiles, 1.5·IQR whiskers, outliers, optional mean) for one or more groups. */
export function BoxPlot(props: BoxPlotProps) {
  const { groups, valueLabel, groupLabel, valueFormat = (v: number) => formatNumber(v), colorByGroup = false, showMean = true, height = 300, title, tableCaption, idPrefix } = props;
  const ids = useChartIds(idPrefix);
  const theme = useChartTheme();
  const rows = useMemo<Row[]>(
    () =>
      groups
        .map((g, i) => ({ label: g.label, stats: g.stats ?? boxPlotStats(g.values ?? []), slot: g.slot ?? (colorByGroup ? i : 0) }))
        .filter((r) => r.stats.n > 0),
    [groups, colorByGroup],
  );
  const nav = useListNavigation(rows.length);
  const isEmpty = rows.length === 0;

  const autoSummary = useMemo(() => {
    if (isEmpty) return '';
    const parts = rows.map((r) => `${r.label}: median ${valueFormat(r.stats.median)}, middle half ${valueFormat(r.stats.q1)} to ${valueFormat(r.stats.q3)}${r.stats.outliers.length ? `, ${r.stats.outliers.length} outlier${r.stats.outliers.length === 1 ? '' : 's'}` : ''}`);
    return `Box plots for ${rows.length} group${rows.length === 1 ? '' : 's'}. ${parts.join('; ')}.`;
  }, [rows, isEmpty, valueFormat]);

  const tipFor = (r: Row) => ({
    title: `${r.label} (n = ${r.stats.n})`,
    rows: [
      { label: 'Max', value: valueFormat(r.stats.max) },
      { label: 'Q3', value: valueFormat(r.stats.q3) },
      { label: 'Median', value: valueFormat(r.stats.median), color: seriesColor(theme, r.slot) },
      { label: 'Q1', value: valueFormat(r.stats.q1) },
      { label: 'Min', value: valueFormat(r.stats.min) },
      ...(showMean ? [{ label: 'Mean', value: valueFormat(r.stats.mean) }] : []),
      ...(r.stats.outliers.length ? [{ label: 'Outliers', value: String(r.stats.outliers.length) }] : []),
    ],
  });
  const active = nav.activeIndex !== null && nav.activeIndex < rows.length ? nav.activeIndex : null;
  const announcement = active !== null && nav.source === 'keyboard' ? tooltipText(tipFor(rows[active]).title, tipFor(rows[active]).rows) : '';

  const num = (f: (s: BoxPlotStats) => number) => (r: Row) => valueFormat(f(r.stats));
  const columns: DataTableColumn<Row>[] = [
    { key: 'label', header: groupLabel ?? 'Group', value: (r) => r.label },
    { key: 'n', header: 'n', value: (r) => String(r.stats.n), numeric: true },
    { key: 'min', header: 'Min', value: num((s) => s.min), numeric: true },
    { key: 'q1', header: 'Q1', value: num((s) => s.q1), numeric: true },
    { key: 'median', header: 'Median', value: num((s) => s.median), numeric: true },
    { key: 'q3', header: 'Q3', value: num((s) => s.q3), numeric: true },
    { key: 'max', header: 'Max', value: num((s) => s.max), numeric: true },
    { key: 'mean', header: 'Mean', value: num((s) => s.mean), numeric: true },
    { key: 'outliers', header: 'Outliers', value: (r) => (r.stats.outliers.length ? r.stats.outliers.map((v) => valueFormat(v)).join(', ') : 'none') },
  ];

  return (
    <ChartFrame
      {...props}
      ids={ids}
      autoSummary={autoSummary}
      isEmpty={isEmpty}
      hint="Use left and right arrow keys to move between groups; Home and End jump to the ends; Escape clears."
      announcement={announcement}
      table={<ChartDataTable caption={tableCaption ?? `Summary statistics for ${title}`} columns={columns} rows={rows} />}
    >
      <ResponsiveContainer height={height}>
        {({ width, height: h }) => {
          const all = rows.flatMap((r) => [r.stats.min, r.stats.max]);
          const vDom = paddedExtent(all);
          const probe = scaleLinear().domain(vDom).range([h, 0]).nice();
          const margin = { top: 12, right: 16, bottom: groupLabel ? 48 : 32, left: leftMarginFor(probe, h, Boolean(valueLabel), props.valueFormat) };
          const { innerWidth, innerHeight } = innerSize(width, h, margin);
          const band = scaleBand<string>()
            .domain(rows.map((r) => r.label))
            .range([0, innerWidth])
            .paddingInner(0.3)
            .paddingOuter(0.2);
          const y = scaleLinear().domain(vDom).range([innerHeight, 0]).nice();
          const boxW = Math.min(48, band.bandwidth());
          const r = active !== null ? rows[active] : null;
          const cxOf = (row: Row) => (band(row.label) ?? 0) + band.bandwidth() / 2;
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
                  <GridLines scale={y} direction="horizontal" length={innerWidth} axisLength={innerHeight} theme={theme} />
                  {rows.map((row, i) => {
                    const s = row.stats;
                    const cx = cxOf(row);
                    const fill = seriesColor(theme, row.slot);
                    const dim = active !== null && active !== i;
                    return (
                      <g key={row.label + i} opacity={dim ? 0.55 : 1}>
                        <g aria-hidden="true">
                          <line x1={cx} x2={cx} y1={y(s.upperWhisker)} y2={y(s.q3)} stroke={theme.textMuted} strokeWidth={1} />
                          <line x1={cx} x2={cx} y1={y(s.q1)} y2={y(s.lowerWhisker)} stroke={theme.textMuted} strokeWidth={1} />
                          <line x1={cx - boxW / 4} x2={cx + boxW / 4} y1={y(s.upperWhisker)} y2={y(s.upperWhisker)} stroke={theme.textMuted} strokeWidth={1} />
                          <line x1={cx - boxW / 4} x2={cx + boxW / 4} y1={y(s.lowerWhisker)} y2={y(s.lowerWhisker)} stroke={theme.textMuted} strokeWidth={1} />
                          <rect x={cx - boxW / 2} y={y(s.q3)} width={boxW} height={Math.max(1, y(s.q1) - y(s.q3))} rx={4} fill={fill} />
                          <line x1={cx - boxW / 2} x2={cx + boxW / 2} y1={y(s.median)} y2={y(s.median)} stroke={theme.surface} strokeWidth={2} />
                          {showMean && Number.isFinite(s.mean) ? (
                            <SeriesSymbol name="diamond" x={cx} y={y(s.mean)} size={8} fill={theme.text} stroke={theme.surface} strokeWidth={1.5} />
                          ) : null}
                          {s.outliers.map((o, j) => (
                            <SeriesSymbol key={j} name={symbolForSlot(row.slot)} x={cx} y={y(o)} size={7} fill="none" stroke={fill} strokeWidth={1.5} />
                          ))}
                        </g>
                        <rect
                          x={band(row.label) ?? 0}
                          y={0}
                          width={band.bandwidth()}
                          height={innerHeight}
                          fill="transparent"
                          onPointerEnter={() => nav.setActive(i, 'pointer')}
                        />
                      </g>
                    );
                  })}
                  <g transform={`translate(0,${innerHeight})`}>
                    <AxisBottom scale={band} length={innerWidth} theme={theme} label={groupLabel} />
                  </g>
                  <AxisLeft scale={y} length={innerHeight} theme={theme} label={valueLabel} tickFormat={props.valueFormat} labelOffset={margin.left - 12} />
                </g>
              </svg>
              {r ? <ChartTooltip x={cxOf(r) + margin.left} y={y(r.stats.q3) + margin.top} containerWidth={width} containerHeight={h} title={tipFor(r).title} rows={tipFor(r).rows} /> : null}
            </>
          );
        }}
      </ResponsiveContainer>
    </ChartFrame>
  );
}
