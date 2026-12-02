'use client';

import React, { useMemo } from 'react';
import { scaleLinear } from 'd3';
import { correlationMatrix } from '@/src/utils/stats/correlation';
import { histogram } from '@/src/utils/stats/histogram';
import type { MaybeNumber } from '@/src/utils/stats/errors';
import { ChartDataTable } from './ChartDataTable';
import type { DataTableColumn } from './ChartDataTable';
import { ChartFrame, PLOT_SVG_CLASS } from './ChartFrame';
import { truncateLabel } from './format';
import { ChartLegend } from './Legend';
import { paddedExtent } from './plot';
import { ResponsiveContainer } from './ResponsiveContainer';
import { seriesColor } from './theme';
import { ChartTooltip, tooltipText } from './Tooltip';
import type { ChartCommonProps } from './types';
import { useChartIds, useGridNavigation } from './useChartNavigation';
import { useChartTheme } from './useChartTheme';

export interface MatrixVariable {
  id: string;
  label: string;
}

export interface ScatterMatrixProps extends ChartCommonProps {
  variables: ReadonlyArray<MatrixVariable>;
  /** Observations: rows[i][j] is variable j of observation i. */
  rows: ReadonlyArray<ReadonlyArray<MaybeNumber>>;
  /** Optional group per observation (color + legend). */
  groupOf?: ReadonlyArray<string>;
  /** Fixed group order → slots. */
  groups?: ReadonlyArray<string>;
  /** Max variables drawn (default 6; extra columns are dropped and mentioned in the summary). */
  maxVariables?: number;
}

/**
 * "Lite" scatter-plot matrix: small multiples of pairwise scatters with
 * per-variable histograms on the diagonal. One tab stop; arrows move between
 * panels and the readout gives the pair's Pearson r. The table view is the
 * correlation matrix. For point-level inspection, open a pair in ScatterPlot.
 */
export function ScatterMatrix(props: ScatterMatrixProps) {
  const { variables, rows, groupOf, groups, maxVariables = 6, title, tableCaption, idPrefix } = props;
  const ids = useChartIds(idPrefix);
  const theme = useChartTheme();
  const vars = variables.slice(0, maxVariables);
  const p = vars.length;
  const nav = useGridNavigation(p, p);

  const columns = useMemo(() => vars.map((_, j) => rows.map((r) => r[j])), [vars, rows]);
  const corr = useMemo(() => correlationMatrix(columns, 'pearson'), [columns]);
  const groupOrder = useMemo(() => {
    if (groups) return [...groups];
    const seen: string[] = [];
    for (const g of groupOf ?? []) if (!seen.includes(g)) seen.push(g);
    return seen;
  }, [groups, groupOf]);
  const isEmpty = p === 0 || rows.length === 0;
  const fmtR = (r: number) => (Number.isFinite(r) ? r.toFixed(2) : 'n/a');

  const autoSummary = useMemo(() => {
    if (isEmpty) return '';
    let best = { i: -1, j: -1, r: 0 };
    for (let i = 0; i < p; i += 1)
      for (let j = i + 1; j < p; j += 1) {
        const r = corr.r[i][j];
        if (Number.isFinite(r) && Math.abs(r) > Math.abs(best.r)) best = { i, j, r };
      }
    const dropped = variables.length - p;
    const strongest = best.i >= 0 ? ` Strongest linear relation: ${vars[best.i].label} vs ${vars[best.j].label}, r = ${fmtR(best.r)}.` : '';
    return `Scatter-plot matrix of ${p} variables over ${rows.length} observations.${strongest}${dropped > 0 ? ` ${dropped} further variables not shown.` : ''}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEmpty, corr, p, rows.length, variables.length]);

  const tipFor = (i: number, j: number) =>
    i === j
      ? { title: vars[i].label, rows: [{ label: 'Panel', value: 'distribution' }, { label: 'Observations', value: String(corr.n[i][i]) }] }
      : {
          title: `${vars[i].label} (y) vs ${vars[j].label} (x)`,
          rows: [
            { label: 'Pearson r', value: fmtR(corr.r[i][j]) },
            { label: 'Pairs', value: String(corr.n[i][j]) },
          ],
        };
  const act = nav.active && nav.active.row < p && nav.active.col < p ? nav.active : null;
  const announcement = act && nav.source === 'keyboard' ? tooltipText(tipFor(act.row, act.col).title, tipFor(act.row, act.col).rows) : '';

  const tableRows = vars.map((v, i) => ({ v, i }));
  const tableColumns: DataTableColumn<{ v: MatrixVariable; i: number }>[] = [
    { key: '__var', header: 'Variable', value: (r) => r.v.label },
    ...vars.map((v, j) => ({ key: v.id, header: v.label, value: (r: { i: number }) => fmtR(corr.r[r.i][j]), numeric: true })),
  ];

  return (
    <ChartFrame
      {...props}
      ids={ids}
      autoSummary={autoSummary}
      isEmpty={isEmpty}
      hint={`Grid of ${p} by ${p} panels. Use arrow keys to move between panels; Escape clears.`}
      announcement={announcement}
      legend={groupOrder.length > 1 ? <ChartLegend items={groupOrder.map((g, i) => ({ id: g, label: g, slot: i }))} theme={theme} keyShape="symbol" /> : null}
      table={<ChartDataTable caption={tableCaption ?? `Pearson correlations for ${title}`} columns={tableColumns} rows={tableRows} />}
    >
      <ResponsiveContainer aspectRatio={1} maxHeight={720} minHeight={240}>
        {({ width, height }) => {
          const labelBand = 18;
          const size = Math.min(width, height);
          const gap = 6;
          const cell = (size - labelBand - gap * (p - 1)) / Math.max(1, p);
          const pad = 4;
          const scales = vars.map((_, j) =>
            scaleLinear()
              .domain(paddedExtent(columns[j].filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v))))
              .range([pad, cell - pad]),
          );
          const dot = Math.max(3, Math.min(6, cell / 30));
          const originX = (i: number) => labelBand + i * (cell + gap);
          const originY = (i: number) => i * (cell + gap);
          const ax = act ? originX(act.col) + cell / 2 : 0;
          const ay = act ? originY(act.row) + cell / 2 : 0;
          return (
            <>
              <svg
                width={size}
                height={size}
                viewBox={`0 0 ${size} ${size}`}
                role="img"
                aria-labelledby={ids.title}
                aria-describedby={`${ids.summary} ${ids.hint}`}
                tabIndex={0}
                className={PLOT_SVG_CLASS}
                onKeyDown={nav.onKeyDown}
                onBlur={nav.onBlur}
                onPointerLeave={nav.clear}
              >
                {vars.map((vi, i) =>
                  vars.map((vj, j) => {
                    const ox = originX(j);
                    const oy = originY(i);
                    let content: React.ReactNode;
                    if (i === j) {
                      const hres = histogram(columns[i], { method: 'sturges' });
                      const maxC = Math.max(1, ...hres.bins.map((b) => b.count));
                      const hx = scales[i];
                      content = hres.bins.map((b, k) => {
                        const bh = ((cell - 2 * pad) * b.count) / maxC;
                        const x0 = hx(b.x0) + 0.5;
                        const w = Math.max(0.5, hx(b.x1) - hx(b.x0) - 1);
                        return <rect key={k} x={x0} y={cell - pad - bh} width={w} height={bh} fill={theme.muted} />;
                      });
                    } else {
                      const sx = scales[j];
                      const sy = scaleLinear().domain(scales[i].domain()).range([cell - pad, pad]);
                      content = rows.map((r, k) => {
                        const xv = r[j];
                        const yv = r[i];
                        if (xv === null || xv === undefined || yv === null || yv === undefined || !Number.isFinite(xv) || !Number.isFinite(yv)) return null;
                        const slot = groupOf ? Math.max(0, groupOrder.indexOf(groupOf[k])) : 0;
                        return <circle key={k} cx={sx(xv)} cy={sy(yv)} r={dot / 2} fill={seriesColor(theme, slot)} opacity={0.75} />;
                      });
                    }
                    return (
                      <g key={`${i}-${j}`} transform={`translate(${ox},${oy})`} onPointerEnter={() => nav.setActive({ row: i, col: j }, 'pointer')}>
                        <rect width={cell} height={cell} fill={theme.surface} stroke={theme.grid} strokeWidth={1} />
                        <g aria-hidden="true">{content}</g>
                        {i !== j && cell >= 60 ? (
                          <text aria-hidden="true" x={cell - 4} y={12} textAnchor="end" fontSize={10} fill={theme.textMuted}>
                            r {fmtR(corr.r[i][j])}
                          </text>
                        ) : null}
                      </g>
                    );
                  }),
                )}
                {act ? (
                  <rect aria-hidden="true" data-testid="active-panel" x={originX(act.col) - 1} y={originY(act.row) - 1} width={cell + 2} height={cell + 2} fill="none" stroke={theme.text} strokeWidth={2} pointerEvents="none" />
                ) : null}
                <g aria-hidden="true" fontSize={11} fill={theme.textMuted}>
                  {vars.map((v, i) => (
                    <text key={`row-${v.id}`} transform={`translate(12,${originY(i) + cell / 2}) rotate(-90)`} textAnchor="middle">
                      {truncateLabel(v.label, Math.max(4, Math.floor(cell / 7)))}
                    </text>
                  ))}
                </g>
              </svg>
              <div className="flex text-[11px] text-slate-600 dark:text-slate-400" aria-hidden="true" style={{ width: size, paddingLeft: labelBand }}>
                {vars.map((v, j) => (
                  <span key={v.id} className="truncate text-center" style={{ width: cell, marginRight: j < p - 1 ? gap : 0 }}>
                    {v.label}
                  </span>
                ))}
              </div>
              {act ? <ChartTooltip x={ax} y={ay} containerWidth={size} containerHeight={size} title={tipFor(act.row, act.col).title} rows={tipFor(act.row, act.col).rows} /> : null}
            </>
          );
        }}
      </ResponsiveContainer>
    </ChartFrame>
  );
}

