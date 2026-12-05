'use client';

import React, { useId, useMemo } from 'react';
import type { ReactNode } from 'react';
import type { PcaResult } from '@/src/utils/stats/pca';
import { sampleIndices } from '@/src/utils/stats/random';
import { BarChart, ScatterPlot, formatFixed, formatPercent } from '../../charts';
import type { PlotContext, ScatterDatum } from '../../charts';

export interface PcaBiplotProps {
  result: PcaResult;
  /** Variable names in column order. */
  variables: ReadonlyArray<string>;
  /** Group of each scored row (same order as `result.scores`), or null. */
  groups?: ReadonlyArray<string> | null;
  /** Fixed group order for color + marker slots. */
  groupOrder?: ReadonlyArray<string>;
  /** Point labels (e.g. "Row 12"). */
  labels?: ReadonlyArray<string>;
  /** Components on the axes (0-based). */
  pcX?: number;
  pcY?: number;
  showLoadings?: boolean;
  title: string;
  height?: number;
  footer?: ReactNode;
  idPrefix?: string;
  /** Hide the explained-variance bars (e.g. to save room). */
  hideVariance?: boolean;
  /** Most score points drawn; larger results show a seeded sample (the fit itself uses every row). */
  maxPoints?: number;
}

export const MAX_BIPLOT_POINTS = 2000;

/**
 * Score points for the plot. Above `maxPoints` rows a seeded random subset is
 * drawn (scores, labels and groups stay aligned); the PCA fit is untouched.
 */
export function biplotPoints(
  result: PcaResult,
  pcX: number,
  pcY: number,
  labels: ReadonlyArray<string> | undefined,
  groups: ReadonlyArray<string> | null,
  maxPoints = MAX_BIPLOT_POINTS,
): { points: ScatterDatum[]; total: number } {
  const total = result.scores.length;
  const keep = sampleIndices(total, Math.max(1, maxPoints), 1);
  return {
    total,
    points: keep.map((i) => ({
      x: result.scores[i][pcX] ?? NaN,
      y: result.scores[i][pcY] ?? NaN,
      label: labels?.[i] ?? `Row ${i + 1}`,
      group: groups?.[i],
    })),
  };
}

/** Scale that fits every loading arrow inside 85% of the smaller score half-range. */
export function loadingScale(result: PcaResult, pcX: number, pcY: number): number {
  const maxAbs = (vals: number[]) => vals.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const sx = maxAbs(result.scores.map((s) => s[pcX] ?? 0));
  const sy = maxAbs(result.scores.map((s) => s[pcY] ?? 0));
  const lx = result.loadings[pcX] ?? [];
  const ly = result.loadings[pcY] ?? [];
  const longest = lx.reduce((m, v, i) => Math.max(m, Math.hypot(v, ly[i] ?? 0)), 0);
  if (!(longest > 0) || !(Math.min(sx, sy) > 0)) return 1;
  return (0.85 * Math.min(sx, sy)) / longest;
}

/**
 * PCA biplot: scores on two components (grouped markers), optional loading
 * arrows drawn in neutral ink, an explained-variance bar chart and a loadings
 * table (the arrows are decorative; the table carries the same numbers).
 */
export function PcaBiplot({
  result,
  variables,
  groups = null,
  groupOrder,
  labels,
  pcX = 0,
  pcY = 1,
  showLoadings = true,
  title,
  height = 300,
  footer,
  idPrefix,
  hideVariance = false,
  maxPoints = MAX_BIPLOT_POINTS,
}: PcaBiplotProps) {
  const markerId = `${useId().replace(/:/g, '')}-arrow`;
  const { points, total } = useMemo(() => biplotPoints(result, pcX, pcY, labels, groups, maxPoints), [result, pcX, pcY, labels, groups, maxPoints]);
  const sampleNote = points.length < total ? `Showing a seeded random sample of ${points.length} of ${total} rows; the PCA uses every row.` : null;
  const scale = useMemo(() => loadingScale(result, pcX, pcY), [result, pcX, pcY]);
  const pcName = (k: number) => `PC${k + 1}`;
  const axisLabel = (k: number) => `${pcName(k)} (${formatPercent(result.explainedVarianceRatio[k] ?? NaN)} of variance)`;
  const variance = result.explainedVarianceRatio.map((v, k) => ({ label: pcName(k), value: v }));

  const overlay = showLoadings
    ? ({ xScale, yScale, theme }: PlotContext) => (
        <g aria-hidden="true">
          <defs>
            <marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={theme.text} />
            </marker>
          </defs>
          {variables.map((name, v) => {
            const lx = (result.loadings[pcX]?.[v] ?? 0) * scale;
            const ly = (result.loadings[pcY]?.[v] ?? 0) * scale;
            const x0 = xScale(0);
            const y0 = yScale(0);
            const x1 = xScale(lx);
            const y1 = yScale(ly);
            const len = Math.hypot(x1 - x0, y1 - y0);
            if (len < 2) return null;
            const ux = (x1 - x0) / len;
            const uy = (y1 - y0) / len;
            return (
              <g key={name}>
                <line x1={x0} y1={y0} x2={x1} y2={y1} stroke={theme.text} strokeWidth={1.5} markerEnd={`url(#${markerId})`} />
                <text
                  x={x1 + ux * 8}
                  y={y1 + uy * 8}
                  fill={theme.text}
                  fontSize={11}
                  textAnchor={ux > 0.3 ? 'start' : ux < -0.3 ? 'end' : 'middle'}
                  dominantBaseline={uy > 0.3 ? 'hanging' : uy < -0.3 ? 'auto' : 'middle'}
                  paintOrder="stroke"
                  stroke={theme.surface}
                  strokeWidth={3}
                >
                  {name}
                </text>
              </g>
            );
          })}
        </g>
      )
    : undefined;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <ScatterPlot
        title={title}
        points={points}
        groups={groupOrder}
        xLabel={axisLabel(pcX)}
        yLabel={axisLabel(pcY)}
        xFormat={(v) => formatFixed(v, 2)}
        yFormat={(v) => formatFixed(v, 2)}
        height={height}
        overlay={overlay}
        summarizeCorrelation={false}
        idPrefix={idPrefix ? `${idPrefix}-scores` : undefined}
        footer={
          sampleNote ? (
            <>
              {sampleNote} {footer}
            </>
          ) : (
            footer
          )
        }
      />
      {showLoadings ? (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[16rem] text-left text-xs text-slate-700 dark:text-slate-300">
            <caption className="mb-1 text-left text-xs font-medium text-slate-600 dark:text-slate-400">
              Loadings (unit eigenvector entries) on {pcName(pcX)} and {pcName(pcY)}; arrows in the plot are these scaled by {formatFixed(scale, 2)}.
            </caption>
            <thead>
              <tr className="border-b border-slate-300 dark:border-slate-600">
                <th scope="col" className="py-1 pr-3 font-medium">
                  Variable
                </th>
                <th scope="col" className="py-1 pr-3 text-right font-medium">
                  {pcName(pcX)}
                </th>
                <th scope="col" className="py-1 text-right font-medium">
                  {pcName(pcY)}
                </th>
              </tr>
            </thead>
            <tbody>
              {variables.map((name, v) => (
                <tr key={name} className="border-b border-slate-200 dark:border-slate-800">
                  <th scope="row" className="py-1 pr-3 font-normal">
                    {name}
                  </th>
                  <td className="py-1 pr-3 text-right tabular-nums">{formatFixed(result.loadings[pcX]?.[v] ?? NaN, 3)}</td>
                  <td className="py-1 text-right tabular-nums">{formatFixed(result.loadings[pcY]?.[v] ?? NaN, 3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {hideVariance ? null : (
        <BarChart
          title="Explained variance by component"
          data={variance}
          categoryLabel="Component"
          valueLabel="Share of total variance"
          valueFormat={(v) => formatPercent(v)}
          valueDomain={[0, 1]}
          showValues
          height={200}
          idPrefix={idPrefix ? `${idPrefix}-variance` : undefined}
        />
      )}
    </div>
  );
}
