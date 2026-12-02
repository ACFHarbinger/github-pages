'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { pca } from '@/src/utils/stats/pca';
import type { PcaResult } from '@/src/utils/stats/pca';
import { sampleIndices } from '@/src/utils/stats/random';
import { standardizeColumns } from '@/src/utils/stats/standardize';
import { ScatterPlot, formatFixed, formatPercent } from '../../charts';
import type { ScatterDatum } from '../../charts';
import { Notice, SelectField } from '../DemoShell';
import { exportName, toCsv } from './analysis';
import { completeRows, numericColumns } from './infer';
import { PcaBiplot } from './PcaBiplot';
import { Button, Checkbox, Checklist, EmptyView, NumberField } from './sandboxUi';
import { TSNE_MAX_POINTS, maxPerplexity } from './tsne';
import type { TsneResult } from './tsne';
import { TsneCancelledError, createBrowserTsneWorker, createTsneClient, workersSupported } from './tsneClient';
import type { TsneClient, WorkerFactory } from './tsneClient';
import { NO_GROUPING, colorByOptions, groupingFor } from './views';
import type { ViewProps } from './views';

type Method = 'pca' | 'tsne';
type AxesId = '0-1' | '0-2' | '1-2';

export interface ProjectionViewProps extends ViewProps {
  /** Injectable for tests; defaults to the real module worker. */
  workerFactory?: WorkerFactory;
}

interface TsneRun {
  key: string;
  result: TsneResult;
  /** Original row index of each embedded point. */
  index: number[];
}

/**
 * Projection view: PCA biplot (computed inline, it is cheap) or exact t-SNE
 * (computed in a Web Worker on explicit request, seeded, ≤ 1000 rows).
 */
export function ProjectionView({ table, mode, announce, download, idBase, workerFactory }: ProjectionViewProps) {
  const numeric = useMemo(() => numericColumns(table).map((c) => c.name), [table]);
  const [method, setMethod] = useState<Method>('pca');
  const [variables, setVariables] = useState<string[]>(() => numeric.filter((n) => !(table.hints?.exclude ?? []).includes(n)).slice(0, 20));
  const [standardize, setStandardize] = useState(true);
  const [axes, setAxes] = useState<AxesId>('0-1');
  const [colorBy, setColorBy] = useState(() => colorByOptions(table)[1]?.value ?? NO_GROUPING);
  const [perplexity, setPerplexity] = useState(30);
  const [seed, setSeed] = useState(1);
  const [iterations, setIterations] = useState<'250' | '500' | '1000'>('500');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [tsneRun, setTsneRun] = useState<TsneRun | null>(null);
  const [tsneError, setTsneError] = useState<string | null>(null);
  const clientRef = useRef<TsneClient | null>(null);
  const canUseWorkers = workerFactory !== undefined || workersSupported();

  useEffect(
    () => () => {
      clientRef.current?.dispose();
      clientRef.current = null;
    },
    [],
  );

  const chosen = useMemo(() => variables.filter((v) => numeric.includes(v)), [variables, numeric]);
  const complete = useMemo(() => (chosen.length > 0 ? completeRows(table, chosen) : null), [table, chosen]);
  const grouping = useMemo(() => groupingFor(table, colorBy), [table, colorBy]);

  const pcaFit = useMemo<{ result: PcaResult | null; error: string | null }>(() => {
    if (method !== 'pca' || !complete) return { result: null, error: null };
    if (chosen.length < 2) return { result: null, error: null };
    try {
      return { result: pca(complete.rows, { standardize }), error: null };
    } catch (e) {
      return { result: null, error: e instanceof Error ? e.message : 'PCA failed.' };
    }
  }, [method, complete, chosen.length, standardize]);

  // t-SNE input: complete rows, seeded subsample above the cap, optional z-scoring.
  const tsneInput = useMemo(() => {
    if (!complete || complete.rows.length < 4) return null;
    const pick = sampleIndices(complete.rows.length, TSNE_MAX_POINTS, seed);
    const rows = pick.map((k) => complete.rows[k]);
    const data = standardize ? standardizeColumns(rows, { center: true, scale: true, ddof: 1 }).data : rows;
    return { rows: data, index: pick.map((k) => complete.index[k]), sampledFrom: complete.rows.length };
  }, [complete, seed, standardize]);
  const perplexityMax = tsneInput ? maxPerplexity(tsneInput.rows.length) : 2;
  const effectivePerplexity = Math.min(perplexity, perplexityMax);
  const tsneKey = `${table.name}|${table.rowCount}|${chosen.join(',')}|${standardize}|${effectivePerplexity}|${seed}|${iterations}`;
  const tsneCurrent = tsneRun && tsneRun.key === tsneKey ? tsneRun : null;

  const runTsne = () => {
    if (!tsneInput || !canUseWorkers) return;
    if (!clientRef.current) clientRef.current = createTsneClient(workerFactory ?? createBrowserTsneWorker);
    const key = tsneKey;
    const index = tsneInput.index;
    setRunning(true);
    setProgress(0);
    setTsneError(null);
    announce(`t-SNE started on ${tsneInput.rows.length} rows (perplexity ${effectivePerplexity}, seed ${seed}).`);
    clientRef.current
      .run({ rows: tsneInput.rows, perplexity: effectivePerplexity, iterations: Number(iterations), seed }, setProgress)
      .then((result) => {
        setTsneRun({ key, result, index });
        setRunning(false);
        announce(`t-SNE finished after ${result.iterations} iterations; final KL divergence ${formatFixed(result.kl, 3)}.`);
      })
      .catch((e: unknown) => {
        if (e instanceof TsneCancelledError) return;
        setRunning(false);
        const msg = e instanceof Error ? e.message : 't-SNE failed.';
        setTsneError(msg);
        announce(`t-SNE failed: ${msg}`);
      });
  };

  const cancelTsne = () => {
    clientRef.current?.cancel();
    setRunning(false);
    announce('t-SNE cancelled.');
  };

  if (numeric.length < 2) return <EmptyView>Projections need at least two numeric columns.</EmptyView>;
  const effectiveAxes: AxesId = chosen.length >= 3 ? axes : '0-1';
  const [pcX, pcY] = effectiveAxes.split('-').map(Number) as [number, number];
  const rowLabels = complete ? complete.index.map((i) => `Row ${i + 1}`) : [];
  const pcaGroups = complete && grouping.labels ? complete.index.map((i) => grouping.labels![i]) : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <SelectField<Method>
          id={`${idBase}-proj-method`}
          label="Method"
          value={method}
          options={[
            { value: 'pca', label: 'PCA (linear)' },
            { value: 'tsne', label: 't-SNE (exact, nonlinear)' },
          ]}
          onChange={(v) => {
            setMethod(v);
            announce(v === 'pca' ? 'Showing the PCA projection.' : 'Showing t-SNE settings. Press Run t-SNE to compute.');
          }}
        />
        <SelectField
          id={`${idBase}-proj-color`}
          label="Color and shape by"
          value={colorBy}
          options={colorByOptions(table)}
          onChange={(v) => {
            setColorBy(v);
            announce(v === NO_GROUPING ? 'Points are no longer grouped.' : `Points grouped by ${v}.`);
          }}
        />
        {method === 'pca' ? (
          <SelectField<AxesId>
            id={`${idBase}-proj-axes`}
            label="Components"
            value={effectiveAxes}
            options={[
              { value: '0-1', label: 'PC1 × PC2' },
              ...(chosen.length >= 3
                ? [
                    { value: '0-2' as AxesId, label: 'PC1 × PC3' },
                    { value: '1-2' as AxesId, label: 'PC2 × PC3' },
                  ]
                : []),
            ]}
            onChange={(v) => {
              setAxes(v);
              announce(`Showing ${v === '0-1' ? 'PC1 and PC2' : v === '0-2' ? 'PC1 and PC3' : 'PC2 and PC3'}.`);
            }}
          />
        ) : null}
        <Checkbox
          label="Standardize columns"
          checked={standardize}
          onChange={(on) => {
            setStandardize(on);
            announce(on ? 'Columns are standardized before projecting.' : 'Columns keep their original units.');
          }}
        />
      </div>
      <Checklist
        legend="Columns to project"
        options={numeric}
        selected={chosen}
        onChange={(next) => {
          setVariables(next);
          announce(`${next.length} columns selected.`);
        }}
      />
      {complete && complete.dropped > 0 ? (
        <p className="text-xs text-slate-600 dark:text-slate-400">
          {complete.rows.length} of {table.rowCount} rows used; {complete.dropped} with a missing value in the chosen columns are left out.
        </p>
      ) : null}

      {method === 'pca' ? (
        <>
          {chosen.length < 2 ? <EmptyView>Choose at least two columns.</EmptyView> : null}
          {pcaFit.error ? <Notice tone="error">{pcaFit.error}</Notice> : null}
          {pcaFit.result ? (
            <>
              <PcaBiplot
                result={pcaFit.result}
                variables={chosen}
                groups={pcaGroups}
                groupOrder={grouping.order}
                labels={rowLabels}
                pcX={pcX}
                pcY={pcY}
                showLoadings={chosen.length <= 12}
                title={`PCA scores on PC${pcX + 1} and PC${pcY + 1}`}
                height={mode === 'embed' ? 260 : 340}
                idPrefix={`${idBase}-pca`}
              />
              <div>
                <Button
                  onClick={() => {
                    const r = pcaFit.result!;
                    const k = Math.min(3, r.scores[0]?.length ?? 0);
                    download(
                      exportName(table.name, 'pca-scores'),
                      toCsv(
                        ['row', ...Array.from({ length: k }, (_, j) => `PC${j + 1}`)],
                        r.scores.map((s, i) => [complete!.index[i] + 1, ...s.slice(0, k)]),
                      ),
                    );
                    announce('PCA scores exported as CSV.');
                  }}
                >
                  Export PCA scores CSV
                </Button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                The first two components explain {formatPercent(pcaFit.result.cumulativeVarianceRatio[1])} of the
                {standardize ? ' standardized' : ''} variance.
              </p>
            </>
          ) : null}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <NumberField id={`${idBase}-tsne-perp`} label={`Perplexity (2–${perplexityMax})`} value={effectivePerplexity} min={2} max={perplexityMax} onChange={setPerplexity} disabled={running} />
            <NumberField id={`${idBase}-tsne-seed`} label="Seed" value={seed} min={1} max={999999} onChange={setSeed} disabled={running} />
            <SelectField<'250' | '500' | '1000'>
              id={`${idBase}-tsne-iter`}
              label="Iterations"
              value={iterations}
              options={[
                { value: '250', label: '250' },
                { value: '500', label: '500' },
                { value: '1000', label: '1000' },
              ]}
              onChange={setIterations}
            />
            {running ? (
              <Button onClick={cancelTsne}>Cancel</Button>
            ) : (
              <Button variant="primary" onClick={runTsne} disabled={!tsneInput || !canUseWorkers}>
                Run t-SNE
              </Button>
            )}
          </div>
          {!canUseWorkers ? <Notice tone="info">This browser cannot run Web Workers, so t-SNE is unavailable here. PCA still works.</Notice> : null}
          {tsneInput && tsneInput.sampledFrom > TSNE_MAX_POINTS ? (
            <Notice tone="info">
              Exact t-SNE is limited to {TSNE_MAX_POINTS} rows, so it runs on a random sample (seed {seed}) of {TSNE_MAX_POINTS} of {tsneInput.sampledFrom} complete rows.
            </Notice>
          ) : null}
          {!tsneInput ? <EmptyView>t-SNE needs at least four complete rows in the chosen columns.</EmptyView> : null}
          {running ? (
            <label className="flex flex-col gap-1 text-xs text-slate-700 dark:text-slate-300">
              Computing t-SNE in the background…
              <progress className="w-full max-w-sm" max={1} value={progress} />
            </label>
          ) : null}
          {tsneError ? <Notice tone="error">{tsneError}</Notice> : null}
          {tsneRun && !tsneCurrent && !running ? (
            <p role="note" className="text-xs text-slate-600 dark:text-slate-400">
              Settings changed since the last run. Press Run t-SNE to update the map.
            </p>
          ) : null}
          {tsneCurrent ? (
            <>
              <ScatterPlot
                title="t-SNE map"
                description="Nearby points had similar values in the chosen columns. Distances between clusters and cluster sizes are not meaningful."
                points={tsneCurrent.result.embedding.map<ScatterDatum>((p, i) => ({
                  x: p[0],
                  y: p[1],
                  label: `Row ${tsneCurrent.index[i] + 1}`,
                  group: grouping.labels ? grouping.labels[tsneCurrent.index[i]] : undefined,
                }))}
                groups={grouping.order}
                xLabel="t-SNE 1"
                yLabel="t-SNE 2"
                xFormat={(v) => formatFixed(v, 1)}
                yFormat={(v) => formatFixed(v, 1)}
                summarizeCorrelation={false}
                height={mode === 'embed' ? 260 : 360}
                footer={`Perplexity ${tsneCurrent.result.perplexity}, ${tsneCurrent.result.iterations} iterations, seed ${seed}, final KL divergence ${formatFixed(tsneCurrent.result.kl, 3)}.`}
              />
              <div>
                <Button
                  onClick={() => {
                    download(
                      exportName(table.name, 'tsne'),
                      toCsv(
                        ['row', 'tsne_1', 'tsne_2'],
                        tsneCurrent.result.embedding.map((p, i) => [tsneCurrent.index[i] + 1, p[0], p[1]]),
                      ),
                    );
                    announce('t-SNE coordinates exported as CSV.');
                  }}
                >
                  Export t-SNE CSV
                </Button>
              </div>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
