'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import type { DemoProps } from '@/src/demos/types';
import { DemoShell, Notice, SelectField } from '../DemoShell';
import { MAX_FILE_BYTES, checkFile, formatBytes, loadTable, readFileText } from './analysis';
import type { DataTable } from './infer';
import { numericColumns } from './infer';
import { ProjectionView } from './ProjectionView';
import { SAMPLE_DATASETS, isSampleId, sampleById } from './samples';
import type { SampleDataset, SampleId } from './samples';
import { Button, EmptyView } from './sandboxUi';
import type { WorkerFactory } from './tsneClient';
import { useCsvDownload } from './useCsvDownload';
import { CorrelationView, HistogramsView, RegressionView, ScatterView, SummaryView } from './views';
import type { ViewProps } from './views';

export type SandboxView = 'summary' | 'histograms' | 'correlation' | 'scatter' | 'projection' | 'regression';

export const SANDBOX_VIEWS: ReadonlyArray<{ value: SandboxView; label: string }> = [
  { value: 'summary', label: 'Summary table' },
  { value: 'histograms', label: 'Histograms' },
  { value: 'correlation', label: 'Correlation heatmap' },
  { value: 'scatter', label: 'Scatter plot' },
  { value: 'projection', label: 'Projection (PCA, t-SNE)' },
  { value: 'regression', label: 'Linear regression' },
];

function isView(v: string | undefined): v is SandboxView {
  return SANDBOX_VIEWS.some((o) => o.value === v);
}

type Source = { kind: 'sample'; sample: SampleDataset } | { kind: 'file'; name: string; size: number };

const FILE_SOURCE = '__file__';
const NO_SOURCE = '__none__';

export interface AnalysisSandboxViewProps extends DemoProps {
  /** Test seam: replaces the real t-SNE module worker. */
  workerFactory?: WorkerFactory;
}

/**
 * analysis-sandbox: load a CSV/TSV/JSON file (read locally with FileReader,
 * never uploaded) or a built-in sample, then explore it: summary table,
 * histograms, correlation heatmap, scatter plot, PCA / exact t-SNE projection
 * and OLS regression, each exportable as CSV.
 *
 * Directive options: `preset` or `params.dataset` = iris | penguins | anscombe
 * | none (start empty); `params.view` = one of {@link SandboxView}.
 */
export function AnalysisSandboxView({ mode, preset, params, workerFactory }: AnalysisSandboxViewProps) {
  const requested = params?.dataset ?? preset;
  const initialSample: SampleId | null = requested === 'none' ? null : isSampleId(requested) ? requested : 'penguins';
  const [table, setTable] = useState<DataTable | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [loading, setLoading] = useState<string | null>(initialSample ? 'Loading the sample data…' : null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<SandboxView>(isView(params?.view) ? params.view : 'summary');
  const [status, setStatus] = useState('');
  const [dragging, setDragging] = useState(false);
  const [loadCount, setLoadCount] = useState(0);
  const seq = useRef(0);
  const mounted = useRef(true);
  const fileInput = useRef<HTMLInputElement>(null);
  const download = useCsvDownload();
  const uid = useId().replace(/:/g, '');
  const idBase = `sandbox-${mode}-${uid}`;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      seq.current += 1; // invalidate any in-flight read/parse
    };
  }, []);

  /** Run one load; only the latest load may update state. */
  const runLoad = useCallback(async (label: string, produce: () => Promise<{ table: DataTable; source: Source }>, quiet = false) => {
    seq.current += 1;
    const mine = seq.current;
    // `quiet`: the automatic first load is not a user step, so it is not announced.
    const say = quiet ? () => {} : setStatus;
    setLoading(label);
    setError(null);
    say(label);
    try {
      const next = await produce();
      if (!mounted.current || mine !== seq.current) return;
      setTable(next.table);
      setSource(next.source);
      setLoadCount((c) => c + 1);
      const numeric = numericColumns(next.table).length;
      say(`Loaded ${next.table.name}: ${next.table.rowCount} rows and ${next.table.columns.length} columns, ${numeric} numeric.`);
    } catch (e) {
      if (!mounted.current || mine !== seq.current) return;
      const msg = e instanceof Error ? e.message : 'The data could not be loaded.';
      setError(msg);
      say(`Could not load the data. ${msg}`);
    } finally {
      if (mounted.current && mine === seq.current) setLoading(null);
    }
  }, []);

  const loadSample = useCallback(
    (id: SampleId, quiet = false) => {
      const sample = sampleById(id);
      void runLoad(
        `Loading ${sample.label}…`,
        async () => ({
          table: { ...loadTable(await sample.load(), sample.fileName, sample.label.replace(/\s*\(.*\)$/, '')), hints: sample.hints },
          source: { kind: 'sample', sample },
        }),
        quiet,
      );
    },
    [runLoad],
  );

  const loadFile = useCallback(
    (file: File) => {
      const refusal = checkFile(file);
      if (refusal) {
        seq.current += 1;
        setError(refusal);
        setLoading(null);
        setStatus(`Could not load the file. ${refusal}`);
        return;
      }
      void runLoad(`Reading ${file.name}…`, async () => ({
        table: loadTable(await readFileText(file), file.name),
        source: { kind: 'file', name: file.name, size: file.size },
      }));
    },
    [runLoad],
  );

  useEffect(() => {
    if (initialSample) loadSample(initialSample, true);
    // Initial load only; later loads are user steps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clear = () => {
    seq.current += 1;
    setTable(null);
    setSource(null);
    setError(null);
    setLoading(null);
    setStatus('Data cleared.');
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) loadFile(file);
  };

  const sourceValue = source?.kind === 'sample' ? source.sample.id : source?.kind === 'file' ? FILE_SOURCE : NO_SOURCE;
  const sourceOptions = [
    ...(source ? [] : [{ value: NO_SOURCE, label: 'Choose a sample…' }]),
    ...SAMPLE_DATASETS.map((s) => ({ value: s.id as string, label: s.label })),
    ...(source?.kind === 'file' ? [{ value: FILE_SOURCE, label: `Your file: ${source.name}` }] : []),
  ];

  const viewProps: ViewProps | null = table ? { table, mode, announce: setStatus, download, idBase } : null;

  return (
    <DemoShell
      title="Data analysis sandbox"
      claim="Explore a table of your own or a public sample: everything is computed in this browser tab and your file is never uploaded."
      mode={mode}
      status={status}
      controls={
        <>
          <SelectField
            id={`${idBase}-sample`}
            label="Sample data"
            value={sourceValue}
            options={sourceOptions}
            onChange={(v) => {
              if (isSampleId(v)) loadSample(v);
            }}
          />
          <SelectField<SandboxView>
            id={`${idBase}-view`}
            label="View"
            value={view}
            options={SANDBOX_VIEWS}
            onChange={(v) => {
              setView(v);
              setStatus(`Showing ${SANDBOX_VIEWS.find((o) => o.value === v)?.label}.`);
            }}
          />
          <Button onClick={clear} disabled={!table && !error}>
            Clear data
          </Button>
        </>
      }
      notice={
        error ? (
          <Notice tone="error">{error}</Notice>
        ) : table && table.warnings.length > 0 ? (
          <Notice tone="info">
            {table.warnings.length === 1 ? (
              table.warnings[0]
            ) : (
              <ul className="ml-4 list-disc">
                {table.warnings.slice(0, 6).map((w) => (
                  <li key={w}>{w}</li>
                ))}
                {table.warnings.length > 6 ? <li>…and {table.warnings.length - 6} more.</li> : null}
              </ul>
            )}
          </Notice>
        ) : undefined
      }
      footer={
        source?.kind === 'sample' ? (
          <>
            {source.sample.blurb} License: {source.sample.license}. Sources:{' '}
            {source.sample.sources.map((s, i) => (
              <React.Fragment key={s.url}>
                {i > 0 ? '; ' : ''}
                <a className="underline" href={s.url} target="_blank" rel="noopener noreferrer">
                  {s.title}
                </a>
              </React.Fragment>
            ))}
            .
          </>
        ) : (
          'Files are read with the browser’s FileReader and stay on your device; nothing is sent to a server.'
        )
      }
    >
      <div className="flex flex-col gap-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!dragging) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          data-testid="sandbox-dropzone"
          className={`flex flex-col gap-2 rounded-md border-2 border-dashed px-3 py-3 text-sm transition-colors motion-reduce:transition-none ${
            dragging ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/40' : 'border-slate-300 dark:border-slate-600'
          }`}
        >
          <label htmlFor={`${idBase}-file`} className="font-medium text-slate-800 dark:text-slate-200">
            Your own file (CSV, TSV or JSON, up to {formatBytes(MAX_FILE_BYTES)})
          </label>
          <input
            ref={fileInput}
            id={`${idBase}-file`}
            type="file"
            accept=".csv,.tsv,.tab,.txt,.json,text/csv,text/tab-separated-values,application/json"
            aria-describedby={`${idBase}-file-hint`}
            className="max-w-full text-sm text-slate-700 file:mr-3 file:min-h-[36px] file:rounded-md file:border file:border-slate-300 file:bg-white file:px-3 file:text-sm file:font-medium file:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 dark:text-slate-300 dark:file:border-slate-600 dark:file:bg-slate-900 dark:file:text-slate-100"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) loadFile(file);
              // Allow choosing the same file again.
              if (fileInput.current) fileInput.current.value = '';
            }}
          />
          <p id={`${idBase}-file-hint`} className="text-xs text-slate-600 dark:text-slate-400">
            Or drag and drop a file onto this box. The first row must hold column names; comma, semicolon, tab and pipe delimiters are detected.
          </p>
        </div>

        {loading ? (
          <p role="note" className="text-sm text-slate-600 dark:text-slate-400">
            {loading}
          </p>
        ) : null}

        {!table && !loading ? <EmptyView>No data loaded yet. Choose a sample above or open a file of your own.</EmptyView> : null}

        {table && viewProps ? (
          <>
            <p className="text-sm text-slate-800 dark:text-slate-200">
              <strong className="font-semibold">{table.name}</strong>: {table.rowCount} rows, {table.columns.length} columns ({numericColumns(table).length} numeric,{' '}
              {table.columns.filter((c) => c.kind === 'categorical').length} categorical, {table.columns.filter((c) => c.kind === 'text').length} text).
            </p>
            <div key={`${loadCount}-${view}`} className="min-w-0">
              {view === 'summary' ? <SummaryView {...viewProps} /> : null}
              {view === 'histograms' ? <HistogramsView {...viewProps} /> : null}
              {view === 'correlation' ? <CorrelationView {...viewProps} /> : null}
              {view === 'scatter' ? <ScatterView {...viewProps} /> : null}
              {view === 'projection' ? <ProjectionView {...viewProps} workerFactory={workerFactory} /> : null}
              {view === 'regression' ? <RegressionView {...viewProps} /> : null}
            </div>
          </>
        ) : null}
      </div>
    </DemoShell>
  );
}

export default function AnalysisSandbox(props: DemoProps) {
  return <AnalysisSandboxView {...props} />;
}
