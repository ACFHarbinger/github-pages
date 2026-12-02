'use client';

import React, { useMemo, useState } from 'react';
import { correlationMatrix } from '@/src/utils/stats/correlation';
import type { CorrelationMethod } from '@/src/utils/stats/correlation';
import { ols } from '@/src/utils/stats/regression';
import type { OlsResult } from '@/src/utils/stats/regression';
import { pearson } from '@/src/utils/stats/correlation';
import { sampleIndices } from '@/src/utils/stats/random';
import { Heatmap, Histogram, ScatterPlot, formatFixed, formatNumber } from '../../charts';
import type { ScatterDatum } from '../../charts';
import { Notice, SelectField } from '../DemoShell';
import { exportName, summarize, summaryCsv, toCsv } from './analysis';
import type { DataTable } from './infer';
import { completeRows, groupLabels, groupOrder, groupingColumns, numericColumns } from './infer';
import { Button, Checklist, EmptyView } from './sandboxUi';

export interface ViewProps {
  table: DataTable;
  mode: 'embed' | 'full';
  /** Polite status text for a user step. */
  announce: (text: string) => void;
  download: (fileName: string, csv: string) => void;
  idBase: string;
}

/** Most points drawn in one scatter plot; larger tables use a seeded sample. */
export const MAX_SCATTER_POINTS = 2000;
/** Most columns in the correlation heatmap. */
export const MAX_HEATMAP_COLUMNS = 20;
/** Most histograms drawn at once in "all columns". */
export const MAX_HISTOGRAMS = 12;

const NONE = '__none__';

/** Options for a "Color by" select: categorical columns with ≤ 8 groups. */
export function colorByOptions(table: DataTable): Array<{ value: string; label: string }> {
  return [{ value: NONE, label: 'None' }, ...groupingColumns(table).map((c) => ({ value: c.name, label: c.name }))];
}

/** Groups (per row) + fixed group order for a color-by column, or nulls. */
export function groupingFor(table: DataTable, name: string): { labels: string[] | null; order: string[] | undefined } {
  if (name === NONE) return { labels: null, order: undefined };
  const col = table.columns.find((c) => c.name === name);
  return { labels: groupLabels(table, name), order: col ? groupOrder(col) : undefined };
}

export { NONE as NO_GROUPING };

const fmt = (v: number | null) => (v === null ? '—' : formatNumber(v));

/* ------------------------------------------------------------------ Summary */

export function SummaryView({ table, download, announce }: ViewProps) {
  const rows = useMemo(() => summarize(table), [table]);
  return (
    <div className="flex flex-col gap-2">
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-xs text-slate-700 dark:text-slate-300">
          <caption className="mb-1 text-left text-xs text-slate-600 dark:text-slate-400">
            Summary of {table.columns.length} columns over {table.rowCount} rows. Std is the sample standard deviation.
          </caption>
          <thead>
            <tr className="border-b border-slate-300 dark:border-slate-600">
              {['Column', 'Type', 'Count', 'Missing', 'Distinct', 'Mean', 'Std', 'Min', 'Median', 'Max', 'Most frequent'].map((h, i) => (
                <th key={h} scope="col" className={`py-1 pr-3 font-medium ${i >= 2 && i <= 9 ? 'text-right' : ''}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className="border-b border-slate-200 dark:border-slate-800">
                <th scope="row" className="max-w-[12rem] truncate py-1 pr-3 font-normal" title={r.name}>
                  {r.name}
                </th>
                <td className="py-1 pr-3">{r.kind}</td>
                {[r.count, r.missing, r.distinct].map((v, i) => (
                  <td key={i} className="py-1 pr-3 text-right tabular-nums">
                    {v}
                  </td>
                ))}
                {[r.mean, r.std, r.min, r.median, r.max].map((v, i) => (
                  <td key={`n${i}`} className="py-1 pr-3 text-right tabular-nums">
                    {fmt(v)}
                  </td>
                ))}
                <td className="max-w-[10rem] truncate py-1" title={r.top ?? ''}>
                  {r.top ?? '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <Button
          onClick={() => {
            download(exportName(table.name, 'summary'), summaryCsv(rows));
            announce('Summary table exported as CSV.');
          }}
        >
          Export summary CSV
        </Button>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- Histograms */

const ALL = '__all__';

export function HistogramsView({ table, mode, announce, idBase }: ViewProps) {
  const numeric = useMemo(() => numericColumns(table), [table]);
  const allowAll = mode === 'full' && numeric.length > 1;
  const [choice, setChoice] = useState<string>(() => (allowAll ? ALL : numeric[0]?.name ?? ''));
  if (numeric.length === 0) return <EmptyView>This table has no numeric columns to plot.</EmptyView>;
  const current = choice === ALL && allowAll ? ALL : numeric.some((c) => c.name === choice) ? choice : numeric[0].name;
  const shown = current === ALL ? numeric.slice(0, MAX_HISTOGRAMS) : numeric.filter((c) => c.name === current);
  const options = [
    ...(allowAll ? [{ value: ALL, label: numeric.length > MAX_HISTOGRAMS ? `First ${MAX_HISTOGRAMS} numeric columns` : 'All numeric columns' }] : []),
    ...numeric.map((c) => ({ value: c.name, label: c.name })),
  ];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        <SelectField
          id={`${idBase}-hist-col`}
          label="Column"
          value={current}
          options={options}
          onChange={(v) => {
            setChoice(v);
            announce(v === ALL ? 'Showing histograms for all numeric columns.' : `Showing the histogram of ${v}.`);
          }}
        />
      </div>
      <div className={shown.length > 1 ? 'grid grid-cols-1 gap-6 md:grid-cols-2' : ''}>
        {shown.map((c) => (
          <div key={c.name} className="min-w-0">
            <Histogram
              title={`Distribution of ${c.name}`}
              values={c.numbers}
              xLabel={c.name}
              height={shown.length > 1 ? 220 : 260}
              footer={c.missing > 0 ? `${c.missing} missing values not shown. Bins: Freedman–Diaconis rule.` : 'Bins: Freedman–Diaconis rule.'}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- Correlation */

export function CorrelationView({ table, announce, download, idBase }: ViewProps) {
  const [method, setMethod] = useState<CorrelationMethod>('pearson');
  const numeric = useMemo(() => numericColumns(table).slice(0, MAX_HEATMAP_COLUMNS), [table]);
  const total = useMemo(() => numericColumns(table).length, [table]);
  const matrix = useMemo(() => (numeric.length >= 2 ? correlationMatrix(numeric.map((c) => c.numbers), method) : null), [numeric, method]);
  if (!matrix) return <EmptyView>A correlation heatmap needs at least two numeric columns.</EmptyView>;
  const names = numeric.map((c) => c.name);
  const values = matrix.r.map((row) => row.map((v) => (Number.isFinite(v) ? v : null)));
  const label = method === 'pearson' ? 'Pearson r' : 'Spearman ρ';
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <SelectField<CorrelationMethod>
          id={`${idBase}-corr-method`}
          label="Method"
          value={method}
          options={[
            { value: 'pearson', label: 'Pearson (linear)' },
            { value: 'spearman', label: 'Spearman (rank)' },
          ]}
          onChange={(v) => {
            setMethod(v);
            announce(`Showing ${v === 'pearson' ? 'Pearson' : 'Spearman'} correlations.`);
          }}
        />
        <Button
          onClick={() => {
            download(
              exportName(table.name, `${method}-correlation`),
              toCsv(['column', ...names], matrix.r.map((row, i) => [names[i], ...row.map((v) => (Number.isFinite(v) ? v : null))])),
            );
            announce('Correlation matrix exported as CSV.');
          }}
        >
          Export matrix CSV
        </Button>
      </div>
      {total > MAX_HEATMAP_COLUMNS ? <Notice tone="info">Showing the first {MAX_HEATMAP_COLUMNS} of {total} numeric columns.</Notice> : null}
      <Heatmap
        title={`${method === 'pearson' ? 'Pearson' : 'Spearman'} correlation between numeric columns`}
        rowLabels={names}
        colLabels={names}
        values={values}
        colorScale="diverging"
        domain={[-1, 0, 1]}
        valueLabel={label}
        valueFormat={(v) => formatFixed(v, 2)}
        rowTitle="Column"
        footer="Each cell uses the rows where both columns are present (pairwise-complete). Blank cells: a column is constant."
      />
    </div>
  );
}

/* ------------------------------------------------------------------ Scatter */

export function ScatterView({ table, announce, idBase }: ViewProps) {
  const numeric = useMemo(() => numericColumns(table), [table]);
  const [xName, setX] = useState(numeric[0]?.name ?? '');
  const [yName, setY] = useState(numeric[1]?.name ?? numeric[0]?.name ?? '');
  const [colorBy, setColorBy] = useState(() => groupingColumns(table)[0]?.name ?? NONE);
  const colorOptions = useMemo(() => colorByOptions(table), [table]);
  const data = useMemo(() => {
    if (!numeric.some((c) => c.name === xName) || !numeric.some((c) => c.name === yName)) return null;
    const complete = completeRows(table, [xName, yName]);
    const keep = sampleIndices(complete.rows.length, MAX_SCATTER_POINTS, 1);
    const { labels, order } = groupingFor(table, colorBy);
    const points: ScatterDatum[] = keep.map((k) => ({
      x: complete.rows[k][0],
      y: complete.rows[k][1],
      label: `Row ${complete.index[k] + 1}`,
      group: labels ? labels[complete.index[k]] : undefined,
    }));
    const r = complete.rows.length >= 3 ? pearson(complete.rows.map((p) => p[0]), complete.rows.map((p) => p[1])) : NaN;
    return { points, order, used: complete.rows.length, dropped: complete.dropped, sampled: keep.length < complete.rows.length, r };
  }, [table, numeric, xName, yName, colorBy]);

  if (numeric.length === 0) return <EmptyView>This table has no numeric columns to plot.</EmptyView>;
  const options = numeric.map((c) => ({ value: c.name, label: c.name }));
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        <SelectField id={`${idBase}-sc-x`} label="x axis" value={xName} options={options} onChange={(v) => {
            setX(v);
            announce(`x axis: ${v}.`);
          }} />
        <SelectField id={`${idBase}-sc-y`} label="y axis" value={yName} options={options} onChange={(v) => {
            setY(v);
            announce(`y axis: ${v}.`);
          }} />
        <SelectField
          id={`${idBase}-sc-color`}
          label="Color and shape by"
          value={colorBy}
          options={colorOptions}
          onChange={(v) => {
            setColorBy(v);
            announce(v === NONE ? 'Points are no longer grouped.' : `Points grouped by ${v}.`);
          }}
        />
      </div>
      {data ? (
        <ScatterPlot
          title={`${yName} against ${xName}`}
          points={data.points}
          groups={data.order}
          xLabel={xName}
          yLabel={yName}
          description={Number.isFinite(data.r) ? `Pearson r = ${formatFixed(data.r, 3)} over ${data.used} complete rows.` : undefined}
          footer={[
            data.dropped > 0 ? `${data.dropped} rows with a missing value are left out.` : '',
            data.sampled ? `Showing a seeded random sample of ${MAX_SCATTER_POINTS} of ${data.used} points; r uses every complete row.` : '',
          ]
            .filter(Boolean)
            .join(' ')}
        />
      ) : null}
    </div>
  );
}

/* --------------------------------------------------------------- Regression */

export function RegressionView({ table, announce, download, idBase }: ViewProps) {
  const numeric = useMemo(() => numericColumns(table).map((c) => c.name), [table]);
  const initialTarget = table.hints?.target && numeric.includes(table.hints.target) ? table.hints.target : numeric[numeric.length - 1] ?? '';
  const [target, setTarget] = useState(initialTarget);
  const [features, setFeatures] = useState<string[]>(() =>
    numeric.filter((n) => n !== initialTarget && !(table.hints?.exclude ?? []).includes(n)).slice(0, 5),
  );
  const usable = useMemo(() => features.filter((f) => f !== target && numeric.includes(f)), [features, target, numeric]);

  const fit = useMemo<{ result: OlsResult | null; error: string | null; dropped: number; total: number }>(() => {
    if (!numeric.includes(target) || usable.length === 0) return { result: null, error: null, dropped: 0, total: table.rowCount };
    try {
      const complete = completeRows(table, [...usable, target]);
      const x = complete.rows.map((r) => r.slice(0, usable.length));
      const y = complete.rows.map((r) => r[usable.length]);
      return { result: ols(x, y, { names: usable }), error: null, dropped: complete.dropped, total: table.rowCount };
    } catch (e) {
      return { result: null, error: e instanceof Error ? e.message : 'The regression could not be fitted.', dropped: 0, total: table.rowCount };
    }
  }, [table, target, numeric, usable]);

  if (numeric.length < 2) return <EmptyView>Regression needs at least two numeric columns (a target and a predictor).</EmptyView>;
  const result = fit.result;
  const residualPoints: ScatterDatum[] = result
    ? sampleIndices(result.fitted.length, MAX_SCATTER_POINTS, 1).map((i) => ({ x: result.fitted[i], y: result.residuals[i], label: `Observation ${i + 1}` }))
    : [];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3">
        <SelectField
          id={`${idBase}-reg-target`}
          label="Target (y)"
          value={target}
          options={numeric.map((n) => ({ value: n, label: n }))}
          onChange={(v) => {
            setTarget(v);
            announce(`Target set to ${v}.`);
          }}
        />
        <Checklist
          legend="Predictors (x)"
          options={numeric}
          selected={usable}
          disabledOptions={[target]}
          onChange={(next) => {
            setFeatures(next);
            announce(next.length ? `Predictors: ${next.join(', ')}.` : 'No predictors selected.');
          }}
        />
      </div>
      {fit.error ? <Notice tone="error">{fit.error}</Notice> : null}
      {!result && !fit.error ? <EmptyView>Pick at least one predictor to fit a linear model.</EmptyView> : null}
      {result ? (
        <>
          <p className="text-sm text-slate-800 dark:text-slate-200">
            {target} ~ {usable.join(' + ')}: R² = {formatFixed(result.rSquared, 3)}, adjusted R² = {formatFixed(result.adjustedRSquared, 3)}, residual standard error ={' '}
            {formatNumber(result.residualStandardError)} on {result.dfResidual} degrees of freedom; F = {formatNumber(result.fStatistic)} (p {result.fPValue < 1e-4 ? '< 0.0001' : `= ${formatFixed(result.fPValue, 4)}`}).
            {fit.dropped > 0 ? ` ${fit.dropped} of ${fit.total} rows with a missing value were left out.` : ''}
          </p>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[28rem] text-left text-xs text-slate-700 dark:text-slate-300">
              <caption className="mb-1 text-left text-xs text-slate-600 dark:text-slate-400">
                Ordinary least squares coefficients (n = {result.n}). p-values are two-sided t tests of a zero coefficient.
              </caption>
              <thead>
                <tr className="border-b border-slate-300 dark:border-slate-600">
                  {['Term', 'Estimate', 'Std. error', 't', 'p-value'].map((h, i) => (
                    <th key={h} scope="col" className={`py-1 pr-3 font-medium ${i > 0 ? 'text-right' : ''}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.coefficients.map((c) => (
                  <tr key={c.name} className="border-b border-slate-200 dark:border-slate-800">
                    <th scope="row" className="py-1 pr-3 font-normal">
                      {c.name}
                    </th>
                    <td className="py-1 pr-3 text-right tabular-nums">{formatNumber(c.estimate)}</td>
                    <td className="py-1 pr-3 text-right tabular-nums">{formatNumber(c.standardError)}</td>
                    <td className="py-1 pr-3 text-right tabular-nums">{formatFixed(c.tStatistic, 2)}</td>
                    <td className="py-1 pr-3 text-right tabular-nums">{c.pValue < 1e-4 ? '< 0.0001' : formatFixed(c.pValue, 4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <Button
              onClick={() => {
                download(
                  exportName(table.name, 'ols'),
                  toCsv(
                    ['term', 'estimate', 'std_error', 't', 'p_value'],
                    result.coefficients.map((c) => [c.name, c.estimate, c.standardError, c.tStatistic, c.pValue]),
                  ),
                );
                announce('Regression coefficients exported as CSV.');
              }}
            >
              Export coefficients CSV
            </Button>
          </div>
          <ScatterPlot
            title="Residuals against fitted values"
            description="A healthy linear fit shows residuals scattered evenly around zero with no curve or funnel."
            points={residualPoints}
            xLabel={`Fitted ${target}`}
            yLabel="Residual"
            referenceLines={[{ axis: 'y', value: 0, label: '0' }]}
            summarizeCorrelation={false}
            height={260}
            footer={result.n > MAX_SCATTER_POINTS ? `Showing a seeded random sample of ${MAX_SCATTER_POINTS} of ${result.n} residuals.` : undefined}
          />
        </>
      ) : null}
    </div>
  );
}
