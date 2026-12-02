'use client';

import React, { useMemo } from 'react';
import { ChartDataTable } from './ChartDataTable';
import type { DataTableColumn } from './ChartDataTable';
import { ChartFrame, PLOT_SVG_CLASS } from './ChartFrame';
import { estimateTextWidth, formatNumber, truncateLabel } from './format';
import type { NumberFormatter } from './format';
import { ColorRampLegend } from './Legend';
import { innerSize } from './plot';
import { ResponsiveContainer } from './ResponsiveContainer';
import { divergingInterpolator, readableTextOn, sequentialInterpolator } from './theme';
import { ChartTooltip, tooltipText } from './Tooltip';
import type { ChartCommonProps } from './types';
import { useChartIds, useGridNavigation } from './useChartNavigation';
import { useChartTheme } from './useChartTheme';

export interface HeatmapProps extends ChartCommonProps {
  rowLabels: ReadonlyArray<string>;
  colLabels: ReadonlyArray<string>;
  /** values[row][col]; null / NaN cells are drawn as "missing". */
  values: ReadonlyArray<ReadonlyArray<number | null>>;
  /**
   * 'sequential' (magnitude, one hue) or 'diverging' (polarity around a
   * midpoint, e.g. correlations with domain [-1, 0, 1]).
   */
  colorScale?: 'sequential' | 'diverging';
  /** [min, max] (sequential) or [min, mid, max] (diverging). Default: data extent (diverging: symmetric around 0). */
  domain?: [number, number] | [number, number, number];
  valueFormat?: NumberFormatter;
  /** What a cell value means (e.g. "Pearson r"); used in tooltip, legend and table. */
  valueLabel?: string;
  rowTitle?: string;
  colTitle?: string;
  /** Print values in cells (default: when cells are large enough). */
  showValues?: boolean;
  /** Pixel height per row (default 32). */
  cellHeight?: number;
  onSelectCell?: (row: number, col: number) => void;
}

/** Matrix heatmap with sequential or diverging color, keyboard grid navigation and printed values. */
export function Heatmap(props: HeatmapProps) {
  const {
    rowLabels,
    colLabels,
    values,
    colorScale = 'sequential',
    domain,
    valueFormat = (v: number) => formatNumber(v),
    valueLabel = 'Value',
    rowTitle = 'Row',
    colTitle = 'Column',
    showValues,
    cellHeight = 32,
    onSelectCell,
    title,
    tableCaption,
    idPrefix,
  } = props;
  const ids = useChartIds(idPrefix);
  const theme = useChartTheme();
  const nRows = rowLabels.length;
  const nCols = colLabels.length;
  const nav = useGridNavigation(nRows, nCols);
  const cell = (r: number, c: number): number | null => {
    const v = values[r]?.[c];
    return v === null || v === undefined || !Number.isFinite(v) ? null : v;
  };

  const finite = useMemo(() => values.flat().filter((v): v is number => v !== null && Number.isFinite(v)), [values]);
  const isEmpty = nRows === 0 || nCols === 0 || finite.length === 0;

  const dom = useMemo<[number, number, number]>(() => {
    if (domain && domain.length === 3) return domain;
    if (domain) return [domain[0], (domain[0] + domain[1]) / 2, domain[1]];
    if (finite.length === 0) return [0, 0.5, 1];
    const lo = Math.min(...finite);
    const hi = Math.max(...finite);
    if (colorScale === 'diverging') {
      const m = Math.max(Math.abs(lo), Math.abs(hi)) || 1;
      return [-m, 0, m];
    }
    return lo === hi ? [lo - 1, lo, hi + 1] : [lo, (lo + hi) / 2, hi];
  }, [domain, finite, colorScale]);

  const interp = colorScale === 'diverging' ? divergingInterpolator(theme) : sequentialInterpolator(theme);
  const toT = (v: number) => {
    const [lo, mid, hi] = dom;
    if (colorScale === 'diverging') return v < mid ? 0.5 * ((v - lo) / (mid - lo || 1)) : 0.5 + 0.5 * ((v - mid) / (hi - mid || 1));
    return (v - lo) / (hi - lo || 1);
  };

  const autoSummary = useMemo(() => {
    if (isEmpty) return '';
    let best = { r: 0, c: 0, v: -Infinity };
    let worst = { r: 0, c: 0, v: Infinity };
    for (let r = 0; r < nRows; r += 1)
      for (let c = 0; c < nCols; c += 1) {
        const v = cell(r, c);
        if (v === null) continue;
        if (v > best.v) best = { r, c, v };
        if (v < worst.v) worst = { r, c, v };
      }
    const missing = nRows * nCols - finite.length;
    return `${nRows} by ${nCols} grid of ${valueLabel}. Highest ${valueFormat(best.v)} at ${rowLabels[best.r]} × ${colLabels[best.c]}; lowest ${valueFormat(worst.v)} at ${rowLabels[worst.r]} × ${colLabels[worst.c]}.${missing > 0 ? ` ${missing} missing cells.` : ''}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEmpty, values, rowLabels, colLabels, valueLabel, valueFormat, finite.length]);

  const tipFor = (r: number, c: number) => {
    const v = cell(r, c);
    return {
      title: `${rowLabels[r]} × ${colLabels[c]}`,
      rows: [{ label: valueLabel, value: v === null ? 'missing' : valueFormat(v) }],
    };
  };
  const act = nav.active && nav.active.row < nRows && nav.active.col < nCols ? nav.active : null;
  const announcement = act && nav.source === 'keyboard' ? tooltipText(tipFor(act.row, act.col).title, tipFor(act.row, act.col).rows) : '';

  const tableRows = rowLabels.map((label, r) => ({ label, r }));
  const columns: DataTableColumn<{ label: string; r: number }>[] = [
    { key: '__row', header: rowTitle, value: (row) => row.label },
    ...colLabels.map((cl, c) => ({ key: `c${c}`, header: cl, value: (row: { r: number }) => (cell(row.r, c) === null ? '—' : valueFormat(cell(row.r, c) as number)), numeric: true })),
  ];

  const onKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    if ((e.key === 'Enter' || e.key === ' ') && act && onSelectCell) {
      e.preventDefault();
      onSelectCell(act.row, act.col);
      return;
    }
    nav.onKeyDown(e);
  };

  const legendDomain: [number, number] | [number, number, number] = colorScale === 'diverging' ? dom : [dom[0], dom[2]];

  return (
    <ChartFrame
      {...props}
      ids={ids}
      autoSummary={autoSummary}
      isEmpty={isEmpty}
      hint={`Grid of ${nRows} rows and ${nCols} columns. Use arrow keys to move between cells; Home and End jump along a row${onSelectCell ? '; Enter selects a cell' : ''}; Escape clears.`}
      announcement={announcement}
      legend={<ColorRampLegend interpolator={(t) => interp(t)} domain={legendDomain} format={valueFormat} label={valueLabel} idPrefix={ids.base} />}
      table={<ChartDataTable caption={tableCaption ?? `${valueLabel} for ${title}`} columns={columns} rows={tableRows} />}
    >
      <ResponsiveContainer height={props.height ?? nRows * cellHeight + 80}>
        {({ width, height: h }) => {
          const longestRow = Math.max(...rowLabels.map((l) => estimateTextWidth(truncateLabel(l, 18))));
          const margin = { top: 8, right: 8, bottom: 0, left: Math.ceil(longestRow) + 12 };
          const plotWidth = innerSize(width, h, margin).innerWidth;
          const cw = plotWidth / Math.max(1, nCols);
          const longestCol = Math.max(...colLabels.map((l) => estimateTextWidth(truncateLabel(l, 18))));
          const rotate = longestCol > cw - 4;
          margin.bottom = rotate ? Math.min(110, Math.ceil(longestCol * 0.72) + 16) : 24;
          const { innerHeight } = innerSize(width, h, margin);
          const ch = innerHeight / Math.max(1, nRows);
          const printValues = showValues ?? (cw >= 34 && ch >= 18);
          const ax = act ? margin.left + (act.col + 0.5) * cw : 0;
          const ay = act ? margin.top + (act.row + 0.5) * ch : 0;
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
                onKeyDown={onKeyDown}
                onBlur={nav.onBlur}
                onPointerLeave={nav.clear}
              >
                <g transform={`translate(${margin.left},${margin.top})`}>
                  {rowLabels.map((rl, r) =>
                    colLabels.map((_, c) => {
                      const v = cell(r, c);
                      const fill = v === null ? theme.surface : interp(toT(v));
                      return (
                        <g key={`${r}-${c}`} transform={`translate(${c * cw},${r * ch})`}>
                          <rect
                            x={1}
                            y={1}
                            width={Math.max(0, cw - 2)}
                            height={Math.max(0, ch - 2)}
                            rx={2}
                            fill={fill}
                            stroke={v === null ? theme.grid : undefined}
                            strokeDasharray={v === null ? '3 2' : undefined}
                            onPointerEnter={() => nav.setActive({ row: r, col: c }, 'pointer')}
                            onClick={onSelectCell ? () => onSelectCell(r, c) : undefined}
                          />
                          {printValues && v !== null ? (
                            <text
                              aria-hidden="true"
                              x={cw / 2}
                              y={ch / 2}
                              dy="0.32em"
                              textAnchor="middle"
                              fontSize={Math.min(12, cw / 4)}
                              fill={readableTextOn(fill)}
                              pointerEvents="none"
                              style={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                              {valueFormat(v)}
                            </text>
                          ) : null}
                        </g>
                      );
                    }),
                  )}
                  {act ? (
                    <rect aria-hidden="true" data-testid="active-cell" x={act.col * cw} y={act.row * ch} width={cw} height={ch} fill="none" stroke={theme.text} strokeWidth={2} rx={3} pointerEvents="none" />
                  ) : null}
                  <g aria-hidden="true" fontSize={11} fill={theme.textMuted}>
                    {rowLabels.map((rl, r) => (
                      <text key={r} x={-8} y={(r + 0.5) * ch} dy="0.32em" textAnchor="end">
                        {truncateLabel(rl, 18)}
                      </text>
                    ))}
                    {colLabels.map((cl, c) => (
                      <text
                        key={c}
                        transform={`translate(${(c + 0.5) * cw},${innerHeight + 14})${rotate ? ' rotate(-40)' : ''}`}
                        textAnchor={rotate ? 'end' : 'middle'}
                      >
                        {truncateLabel(cl, 18)}
                      </text>
                    ))}
                  </g>
                </g>
              </svg>
              {act ? <ChartTooltip x={ax} y={ay} containerWidth={width} containerHeight={h} title={tipFor(act.row, act.col).title} rows={tipFor(act.row, act.col).rows} /> : null}
            </>
          );
        }}
      </ResponsiveContainer>
    </ChartFrame>
  );
}
