'use client';

import React, { useEffect, useId, useMemo, useState } from 'react';
import type { DemoProps } from '@/src/demos/types';
import { pca } from '@/src/utils/stats/pca';
import type { PcaResult } from '@/src/utils/stats/pca';
import { IRIS, IRIS_FEATURES, IRIS_SOURCE, IRIS_SPECIES } from '@/src/utils/stats/datasets/iris';
import { formatPercent } from '../../charts';
import { DemoShell, Notice, SelectField } from '../DemoShell';
import { loadTable } from './analysis';
import { completeRows, groupLabels, groupOrder as orderOfGroups } from './infer';
import { PcaBiplot } from './PcaBiplot';
import { sampleById } from './samples';

type DatasetId = 'iris' | 'penguins';
type AxesId = '0-1' | '0-2' | '1-2';

interface PreparedData {
  id: DatasetId;
  rows: number[][];
  variables: string[];
  groups: string[];
  groupOrder: string[];
  dropped: number;
}

const DATASETS: ReadonlyArray<{ value: DatasetId; label: string }> = [
  { value: 'iris', label: 'Iris (4 measurements)' },
  { value: 'penguins', label: 'Palmer Penguins (4 measurements)' },
];

const AXES: ReadonlyArray<{ value: AxesId; label: string }> = [
  { value: '0-1', label: 'PC1 × PC2' },
  { value: '0-2', label: 'PC1 × PC3' },
  { value: '1-2', label: 'PC2 × PC3' },
];

const PENGUIN_VARIABLES = ['bill_length_mm', 'bill_depth_mm', 'flipper_length_mm', 'body_mass_g'] as const;

function prepareIris(): PreparedData {
  return {
    id: 'iris',
    rows: IRIS.map((r) => [r.sepalLength, r.sepalWidth, r.petalLength, r.petalWidth]),
    variables: IRIS_FEATURES.map((f) => f.label),
    groups: IRIS.map((r) => r.species),
    groupOrder: [...IRIS_SPECIES],
    dropped: 0,
  };
}

async function preparePenguins(): Promise<PreparedData> {
  const sample = sampleById('penguins');
  const table = loadTable(await sample.load(), sample.fileName);
  const complete = completeRows(table, PENGUIN_VARIABLES);
  const species = groupLabels(table, 'species') ?? [];
  const speciesCol = table.columns.find((c) => c.name === 'species');
  return {
    id: 'penguins',
    rows: complete.rows,
    variables: ['Bill length', 'Bill depth', 'Flipper length', 'Body mass'],
    groups: complete.index.map((i) => species[i]),
    groupOrder: speciesCol ? orderOfGroups(speciesCol) : [],
    dropped: complete.dropped,
  };
}

function isDataset(v: string | undefined): v is DatasetId {
  return v === 'iris' || v === 'penguins';
}

/**
 * pca-explorer: a compact biplot for posts. Projects a built-in dataset onto
 * two principal components, with explained-variance bars and loading arrows.
 * `preset="penguins"` picks the dataset; `params.standardize="false"` starts
 * with covariance PCA.
 */
export default function PcaExplorer({ mode, preset, params }: DemoProps) {
  const initial: DatasetId = isDataset(params?.dataset) ? params.dataset : isDataset(preset) ? preset : 'iris';
  const [datasetId, setDatasetId] = useState<DatasetId>(initial);
  const [data, setData] = useState<PreparedData | null>(() => (initial === 'iris' ? prepareIris() : null));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [standardize, setStandardize] = useState(params?.standardize !== 'false');
  const [axes, setAxes] = useState<AxesId>('0-1');
  const [showLoadings, setShowLoadings] = useState(true);
  const [status, setStatus] = useState('');
  // Set by steps whose result is computed later (dataset load, re-fit); the effect below announces it.
  const [announcePending, setAnnouncePending] = useState(false);

  useEffect(() => {
    if (data?.id === datasetId) return;
    if (datasetId === 'iris') {
      setData(prepareIris());
      return;
    }
    let cancelled = false;
    setLoadError(null);
    preparePenguins()
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((e: unknown) => {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : 'The sample could not be loaded.');
      });
    return () => {
      cancelled = true;
    };
  }, [datasetId, data]);

  const ready = data && data.id === datasetId ? data : null;
  const analysis = useMemo<{ result: PcaResult | null; error: string | null }>(() => {
    if (!ready) return { result: null, error: null };
    try {
      return { result: pca(ready.rows, { standardize }), error: null };
    } catch (e) {
      return { result: null, error: e instanceof Error ? e.message : 'PCA failed.' };
    }
  }, [ready, standardize]);

  const [pcX, pcY] = axes.split('-').map(Number) as [number, number];
  const result = analysis.result;

  const describeState = (r: PcaResult, x: number, y: number) =>
    `PC${x + 1} explains ${formatPercent(r.explainedVarianceRatio[x])} and PC${y + 1} ${formatPercent(r.explainedVarianceRatio[y])} of the variance.`;

  // Announce once per user step, after the new projection exists (never on first render).
  const announce = (text: string) => setStatus(text);
  useEffect(() => {
    if (!announcePending) return;
    const label = DATASETS.find((d) => d.value === datasetId)?.label ?? datasetId;
    if (result) {
      setStatus(`Showing ${label}${standardize ? ', standardized' : ', unstandardized'}. ${describeState(result, pcX, pcY)}`);
      setAnnouncePending(false);
    } else if (analysis.error || loadError) {
      setStatus(analysis.error ?? loadError ?? '');
      setAnnouncePending(false);
    }
  }, [announcePending, result, analysis.error, loadError, datasetId, standardize, pcX, pcY]);

  const uid = useId().replace(/:/g, '');
  const idBase = `pca-explorer-${mode}-${uid}`;
  const citation =
    datasetId === 'iris' ? (
      <>
        Data: Fisher&rsquo;s Iris measurements (
        <a className="underline" href={IRIS_SOURCE.url} target="_blank" rel="noopener noreferrer">
          Fisher 1936
        </a>
        ;{' '}
        <a className="underline" href={IRIS_SOURCE.datasetUrl} target="_blank" rel="noopener noreferrer">
          UCI, CC BY 4.0
        </a>
        ).
      </>
    ) : (
      <>
        Data: Palmer Penguins (
        <a className="underline" href="https://doi.org/10.1371/journal.pone.0090081" target="_blank" rel="noopener noreferrer">
          Gorman, Williams &amp; Fraser 2014
        </a>
        ;{' '}
        <a className="underline" href="https://doi.org/10.5281/zenodo.3960218" target="_blank" rel="noopener noreferrer">
          palmerpenguins, CC0
        </a>
        ).
      </>
    );

  return (
    <DemoShell
      title="PCA explorer"
      claim="Principal component analysis rotates the data so the first axes carry the most variance; the arrows show how each original measurement points in that new space."
      mode={mode}
      status={status}
      controls={
        <>
          <SelectField<DatasetId>
            id={`${idBase}-dataset`}
            label="Dataset"
            value={datasetId}
            options={DATASETS}
            onChange={(v) => {
              setDatasetId(v);
              setAnnouncePending(true);
            }}
          />
          <SelectField<AxesId>
            id={`${idBase}-axes`}
            label="Components"
            value={axes}
            options={AXES}
            onChange={(v) => {
              setAxes(v);
              const [x, y] = v.split('-').map(Number) as [number, number];
              if (result) announce(`Showing ${AXES.find((a) => a.value === v)?.label}. ${describeState(result, x, y)}`);
            }}
          />
          <label className="flex min-h-[36px] items-center gap-2 text-sm text-slate-800 dark:text-slate-200">
            <input
              type="checkbox"
              checked={standardize}
              onChange={(e) => {
                setStandardize(e.target.checked);
                setAnnouncePending(true);
              }}
              className="h-4 w-4"
            />
            Standardize variables
          </label>
          <label className="flex min-h-[36px] items-center gap-2 text-sm text-slate-800 dark:text-slate-200">
            <input
              type="checkbox"
              checked={showLoadings}
              onChange={(e) => {
                setShowLoadings(e.target.checked);
                announce(e.target.checked ? 'Loading arrows shown.' : 'Loading arrows hidden.');
              }}
              className="h-4 w-4"
            />
            Loading arrows
          </label>
        </>
      }
      notice={
        loadError ? (
          <Notice tone="error">{loadError}</Notice>
        ) : analysis.error ? (
          <Notice tone="error">{analysis.error}</Notice>
        ) : ready && ready.dropped > 0 ? (
          <Notice tone="info">
            {ready.dropped} of {ready.rows.length + ready.dropped} rows have a missing measurement and are left out.
          </Notice>
        ) : undefined
      }
      footer={
        <>
          {citation} {standardize ? 'Correlation-matrix PCA (each variable scaled to unit variance).' : 'Covariance PCA (variables keep their units, so large-unit variables dominate).'}
        </>
      }
    >
      {!ready && !loadError ? (
        <p role="note" className="text-sm text-slate-600 dark:text-slate-400">
          Loading the sample data…
        </p>
      ) : null}
      {ready && result ? (
        <PcaBiplot
          result={result}
          variables={ready.variables}
          groups={ready.groups}
          groupOrder={ready.groupOrder}
          pcX={pcX}
          pcY={pcY}
          showLoadings={showLoadings}
          title={`Scores on PC${pcX + 1} and PC${pcY + 1}`}
          height={mode === 'embed' ? 260 : 340}
          idPrefix={idBase}
        />
      ) : null}
    </DemoShell>
  );
}
