'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { DemoProps } from '@/src/demos/types';
import { withBasePath } from '@/src/utils/basePath';
import { DemoShell, Notice, SelectField } from '../DemoShell';
import {
  bestInColumns,
  defaultVisibleColumns,
  describeSort,
  filterRows,
  formatCell,
  hasRange,
  parseUrlState,
  sanitizeStateForDataset,
  serializeUrlState,
  sortRows,
  toCsv,
  toggleSort,
  validateDataset,
  validateIndex,
  type BenchmarkColumn,
  type BenchmarkDataset,
  type BenchmarkIndex,
  type NumericRange,
  type SortKey,
  type TableUrlState,
} from './table';

/**
 * benchmark-table demo: a sortable (multi-column), searchable, range-filterable
 * table of published benchmark numbers. Every row links to the page its
 * numbers were copied from. Data lives in `public/data/benchmarks/*.json`
 * (see the "how to add a benchmark" comment in ./table.ts).
 *
 * In `full` mode the table state is mirrored to the URL query string
 * (`bt`, `btq`, `bts`, `btc`, `btr`) with history.replaceState, so a view can be
 * shared; embeds keep their state local so they never rewrite an article URL.
 */

type Load<T> = { state: 'loading' } | { state: 'ready'; value: T } | { state: 'error'; message: string };

const DATA_DIR = '/data/benchmarks';

async function fetchJson(path: string, signal: AbortSignal): Promise<unknown> {
  const res = await fetch(withBasePath(path), { signal });
  if (!res.ok) throw new Error(`Could not load ${path} (HTTP ${res.status}).`);
  return res.json();
}

const inputCls =
  'min-h-[36px] max-w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100';
const buttonCls =
  'min-h-[36px] rounded-md border border-slate-300 bg-white px-3 py-1 text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800';

function parseInputNumber(raw: string): number | undefined {
  if (raw.trim() === '') return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

export default function BenchmarkTable({ mode, preset, params }: DemoProps) {
  const uid = useId().replace(/:/g, '');
  const syncUrl = mode === 'full';
  // URL state is read once, on mount (client only: demos never prerender).
  const initialUrl = useRef<TableUrlState | null>(null);
  if (initialUrl.current === null) {
    initialUrl.current =
      syncUrl && typeof window !== 'undefined' ? parseUrlState(window.location.search) : { query: '', sort: [], ranges: {} };
  }

  const [index, setIndex] = useState<Load<BenchmarkIndex>>({ state: 'loading' });
  const [datasetId, setDatasetId] = useState<string | undefined>(initialUrl.current.dataset ?? params?.dataset ?? preset);
  const [data, setData] = useState<Load<BenchmarkDataset>>({ state: 'loading' });

  const [query, setQuery] = useState(initialUrl.current.query);
  const [sort, setSort] = useState<SortKey[]>(initialUrl.current.sort);
  const [visible, setVisible] = useState<string[] | undefined>(initialUrl.current.columns);
  const [ranges, setRanges] = useState<Record<string, NumericRange>>(initialUrl.current.ranges);
  const [rangeColumn, setRangeColumn] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const appliedUrlFor = useRef<string | null>(null);

  // Object URLs created for CSV downloads are revoked shortly after the click and on unmount.
  const objectUrls = useRef<Set<string>>(new Set());
  const timers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  useEffect(() => {
    const urls = objectUrls.current;
    const pending = timers.current;
    return () => {
      pending.forEach((t) => clearTimeout(t));
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls.clear();
    };
  }, []);

  // Load the index once.
  useEffect(() => {
    const ctrl = new AbortController();
    fetchJson(`${DATA_DIR}/index.json`, ctrl.signal)
      .then((json) => {
        const value = validateIndex(json);
        setIndex({ state: 'ready', value });
        setDatasetId((cur) => (cur && value.datasets.some((d) => d.id === cur) ? cur : value.datasets[0]?.id));
      })
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return;
        setIndex({ state: 'error', message: err instanceof Error ? err.message : 'Could not load the benchmark index.' });
      });
    return () => ctrl.abort();
  }, []);

  const entry = index.state === 'ready' ? index.value.datasets.find((d) => d.id === datasetId) : undefined;

  // Load the selected dataset.
  useEffect(() => {
    if (!entry) return;
    const ctrl = new AbortController();
    setData({ state: 'loading' });
    fetchJson(`${DATA_DIR}/${entry.file}`, ctrl.signal)
      .then((json) => {
        const ds = validateDataset(json);
        setData({ state: 'ready', value: ds });
        // Apply URL state only for the dataset it was written for (first load); otherwise reset.
        const url = initialUrl.current;
        const fromUrl = url && appliedUrlFor.current === null && (url.dataset === undefined || url.dataset === ds.id);
        appliedUrlFor.current = ds.id;
        if (fromUrl && url) {
          const clean = sanitizeStateForDataset(url, ds);
          setSort(clean.sort);
          setVisible(clean.columns);
          setRanges(clean.ranges);
          setQuery(clean.query);
        } else {
          setSort([]);
          setVisible(undefined);
          setRanges({});
          setQuery('');
        }
        const firstNumeric = ds.columns.find((c) => c.type === 'number');
        setRangeColumn(firstNumeric?.key ?? '');
      })
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return;
        setData({ state: 'error', message: err instanceof Error ? err.message : 'Could not load the dataset.' });
      });
    return () => ctrl.abort();
  }, [entry]);

  const dataset = data.state === 'ready' ? data.value : undefined;
  const visibleKeys = useMemo(() => (dataset ? visible ?? defaultVisibleColumns(dataset) : []), [dataset, visible]);
  const columns = useMemo<BenchmarkColumn[]>(
    () => (dataset ? dataset.columns.filter((c) => visibleKeys.includes(c.key)) : []),
    [dataset, visibleKeys],
  );
  const numericColumns = useMemo(() => (dataset ? dataset.columns.filter((c) => c.type === 'number') : []), [dataset]);

  const rows = useMemo(() => {
    if (!dataset) return [];
    return sortRows(filterRows(dataset.rows, columns, { query, ranges }), sort);
  }, [dataset, columns, query, ranges, sort]);
  const best = useMemo(() => bestInColumns(rows, columns), [rows, columns]);

  // Mirror state to the URL (full mode only).
  useEffect(() => {
    if (!syncUrl || !dataset || typeof window === 'undefined') return;
    const defaults = defaultVisibleColumns(dataset);
    const sameAsDefault = visibleKeys.length === defaults.length && visibleKeys.every((k, i) => k === defaults[i]);
    const next = serializeUrlState(
      { dataset: dataset.id, query, sort, columns: sameAsDefault ? undefined : visibleKeys, ranges },
      window.location.search,
    );
    if (next !== window.location.search) {
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${next}${window.location.hash}`);
    }
  }, [syncUrl, dataset, query, sort, visibleKeys, ranges]);

  const activeRanges = Object.entries(ranges).filter(([, r]) => hasRange(r));
  const filtersActive = query.trim() !== '' || activeRanges.length > 0;

  const summary = dataset
    ? `Showing ${rows.length} of ${dataset.rows.length} rows, sorted by ${describeSort(sort, dataset.columns)}${
        filtersActive ? ', filtered' : ''
      }.`
    : '';
  const status = message ? `${message} ${summary}` : summary;

  const onSort = useCallback(
    (col: BenchmarkColumn) => {
      setSort((s) => toggleSort(s, col));
      setMessage('');
    },
    [],
  );

  const setRange = (key: string, patch: NumericRange) => {
    setRanges((r) => ({ ...r, [key]: { ...r[key], ...patch } }));
    setMessage('');
  };

  const toggleColumn = (key: string) => {
    if (!dataset) return;
    const current = visibleKeys;
    const next = current.includes(key) ? current.filter((k) => k !== key) : dataset.columns.map((c) => c.key).filter((k) => k === key || current.includes(k));
    if (next.length === 0) return;
    setVisible(next);
    setSort((s) => s.filter((k) => next.includes(k.key)));
    const label = dataset.columns.find((c) => c.key === key)?.label ?? key;
    setMessage(`${label} column ${next.includes(key) ? 'shown' : 'hidden'}.`);
  };

  const clearFilters = () => {
    setQuery('');
    setRanges({});
    setMessage('Filters cleared.');
  };

  const downloadCsv = () => {
    if (!dataset) return;
    if (typeof URL.createObjectURL !== 'function') {
      setMessage('CSV download is not supported in this browser.');
      return;
    }
    const blob = new Blob([toCsv(rows, columns)], { type: 'text/csv;charset=utf-8' });
    const href = URL.createObjectURL(blob);
    objectUrls.current.add(href);
    const a = document.createElement('a');
    a.href = href;
    a.download = `${dataset.id}.csv`;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    const t = setTimeout(() => {
      URL.revokeObjectURL(href);
      objectUrls.current.delete(href);
      timers.current.delete(t);
    }, 1000);
    timers.current.add(t);
    setMessage(`Downloaded ${rows.length} rows as ${dataset.id}.csv.`);
  };

  const title = 'Benchmark comparison table';
  const claim = 'Published benchmark numbers you can sort, filter and export, each row linked to the page it was copied from.';

  if (index.state === 'error' || data.state === 'error') {
    return (
      <DemoShell title={title} claim={claim} mode={mode} status="The benchmark data could not be loaded.">
        <Notice tone="error">{index.state === 'error' ? index.message : data.state === 'error' ? data.message : ''}</Notice>
      </DemoShell>
    );
  }

  if (index.state === 'ready' && index.value.datasets.length === 0) {
    return (
      <DemoShell title={title} claim={claim} mode={mode} status="No benchmark datasets are available.">
        <Notice tone="info">No benchmark datasets are available yet.</Notice>
      </DemoShell>
    );
  }

  if (!dataset || index.state !== 'ready') {
    return (
      <DemoShell title={title} claim={claim} mode={mode}>
        <p className="text-sm text-slate-600 dark:text-slate-400" aria-busy="true">
          Loading benchmark data…
        </p>
      </DemoShell>
    );
  }

  const rangeCol = numericColumns.find((c) => c.key === rangeColumn);
  const currentRange = rangeCol ? ranges[rangeCol.key] ?? {} : {};
  const captionId = `${uid}-caption`;

  const controls = (
    <>
      {index.value.datasets.length > 1 ? (
        <SelectField
          id={`${uid}-dataset`}
          label="Dataset"
          value={dataset.id}
          options={index.value.datasets.map((d) => ({ value: d.id, label: d.title }))}
          onChange={(v) => {
            setDatasetId(v);
            setMessage(`Loaded ${index.value.datasets.find((d) => d.id === v)?.title ?? v}.`);
          }}
        />
      ) : null}
      <label htmlFor={`${uid}-q`} className="flex flex-col gap-1 text-xs font-medium text-slate-700 dark:text-slate-300">
        Search rows
        <input
          id={`${uid}-q`}
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setMessage('');
          }}
          placeholder="e.g. Concorde"
          className={`${inputCls} w-44`}
        />
      </label>
      {numericColumns.length > 0 ? (
        <fieldset className="flex flex-wrap items-end gap-2 rounded-md border border-slate-200 px-2 pb-2 pt-1 dark:border-slate-700">
          <legend className="px-1 text-xs font-medium text-slate-700 dark:text-slate-300">Numeric range filter</legend>
          <SelectField
            id={`${uid}-rcol`}
            label="Column"
            value={rangeColumn}
            options={numericColumns.map((c) => ({ value: c.key, label: c.label + (hasRange(ranges[c.key]) ? ' (active)' : '') }))}
            onChange={setRangeColumn}
          />
          <label htmlFor={`${uid}-min`} className="flex flex-col gap-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            Min
            <input
              id={`${uid}-min`}
              type="number"
              step="any"
              inputMode="decimal"
              value={currentRange.min ?? ''}
              onChange={(e) => rangeCol && setRange(rangeCol.key, { min: parseInputNumber(e.target.value) })}
              className={`${inputCls} w-24`}
            />
          </label>
          <label htmlFor={`${uid}-max`} className="flex flex-col gap-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            Max
            <input
              id={`${uid}-max`}
              type="number"
              step="any"
              inputMode="decimal"
              value={currentRange.max ?? ''}
              onChange={(e) => rangeCol && setRange(rangeCol.key, { max: parseInputNumber(e.target.value) })}
              className={`${inputCls} w-24`}
            />
          </label>
        </fieldset>
      ) : null}
      <details className="relative text-sm">
        <summary className={`${buttonCls} inline-flex cursor-pointer items-center`}>Columns ({columns.length}/{dataset.columns.length})</summary>
        <fieldset className="mt-1 flex flex-col gap-1 rounded-md border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
          <legend className="sr-only">Visible columns</legend>
          {dataset.columns.map((c) => {
            const checked = visibleKeys.includes(c.key);
            return (
              <label key={c.key} className="flex min-h-[28px] items-center gap-2 text-slate-800 dark:text-slate-200">
                <input type="checkbox" checked={checked} disabled={checked && visibleKeys.length === 1} onChange={() => toggleColumn(c.key)} />
                {c.label}
              </label>
            );
          })}
        </fieldset>
      </details>
      <button type="button" className={buttonCls} onClick={() => { setSort([]); setMessage('Sort cleared.'); }} disabled={sort.length === 0}>
        Clear sort
      </button>
      <button type="button" className={buttonCls} onClick={clearFilters} disabled={!filtersActive}>
        Clear filters
      </button>
      <button type="button" className={buttonCls} onClick={downloadCsv} disabled={rows.length === 0}>
        Download CSV
      </button>
    </>
  );

  const footer = (
    <div className="flex flex-col gap-1">
      <p>
        Source:{' '}
        <a href={dataset.citation.url} rel="noopener noreferrer" className="underline">
          {dataset.citation.title}
        </a>
        . Numbers checked against the source on {dataset.verified}.
      </p>
      {dataset.notes?.length ? (
        <ul className="list-disc pl-4">
          {dataset.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );

  return (
    <DemoShell
      title={title}
      claim={claim}
      mode={mode}
      controls={controls}
      status={status}
      notice={
        dataset.synthetic ? (
          <Notice tone="synthetic">These numbers are illustrative and do not come from a published benchmark.</Notice>
        ) : undefined
      }
      footer={footer}
    >
      <p className="mb-2 text-sm text-slate-700 dark:text-slate-300">{dataset.description}</p>
      <p className="mb-2 text-xs text-slate-600 dark:text-slate-400" aria-hidden="true">
        {summary} Select a column header to sort by it; earlier choices become tie-breakers.
        {Object.keys(best).length > 0 ? ' Bold values marked “best” are the best in their column among the rows shown.' : ''}
      </p>
      <div role="region" aria-labelledby={captionId} tabIndex={0} className="relative overflow-x-auto rounded-md border border-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 dark:border-slate-700">
        <table className="min-w-full border-collapse text-sm">
          <caption id={captionId} className="sr-only">
            {dataset.title}. {summary}
          </caption>
          <thead className="bg-slate-50 dark:bg-slate-800/60">
            <tr>
              {columns.map((c) => {
                const pos = sort.findIndex((s) => s.key === c.key);
                const dir = pos >= 0 ? sort[pos].dir : undefined;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={pos === 0 ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}
                    className={`whitespace-nowrap px-2 py-1 font-semibold text-slate-800 dark:text-slate-100 ${c.type === 'number' ? 'text-right' : 'text-left'}`}
                  >
                    <button
                      type="button"
                      onClick={() => onSort(c)}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded px-1 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500"
                    >
                      {c.label}
                      {c.unit ? <span className="font-normal text-slate-500 dark:text-slate-400"> ({c.unit})</span> : null}
                      <span aria-hidden="true" className="text-xs text-slate-500 dark:text-slate-400">
                        {dir ? `${dir === 'asc' ? '▲' : '▼'}${sort.length > 1 ? pos + 1 : ''}` : '↕'}
                      </span>
                      {dir ? (
                        <span className="sr-only">
                          , sorted {dir === 'asc' ? 'ascending' : 'descending'}
                          {sort.length > 1 ? `, sort priority ${pos + 1}` : ''}
                        </span>
                      ) : null}
                    </button>
                  </th>
                );
              })}
              <th scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold text-slate-800 dark:text-slate-100">
                Source
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length + 1} className="px-2 py-4 text-center text-slate-600 dark:text-slate-400">
                  No rows match the current filters.
                </td>
              </tr>
            ) : (
              rows.map((row, i) => (
                <tr key={`${row.source}-${String(row[dataset.columns[0].key])}-${i}`} className="border-t border-slate-200 dark:border-slate-700">
                  {columns.map((c, ci) => {
                    const isBest = best[c.key]?.has(i) ?? false;
                    const text = formatCell(row[c.key], c);
                    const Cell = ci === 0 ? 'th' : 'td';
                    return (
                      <Cell
                        key={c.key}
                        scope={ci === 0 ? 'row' : undefined}
                        className={`whitespace-nowrap px-2 py-1 ${c.type === 'number' ? 'text-right tabular-nums' : 'text-left'} ${
                          ci === 0 ? 'font-medium' : 'font-normal'
                        } ${isBest ? 'bg-emerald-50 font-semibold text-slate-900 dark:bg-emerald-950/40 dark:text-white' : 'text-slate-800 dark:text-slate-200'}`}
                      >
                        {text === '' ? (
                          <>
                            <span aria-hidden="true">–</span>
                            <span className="sr-only">not reported</span>
                          </>
                        ) : isBest ? (
                          <>
                            <strong>{text}</strong>{' '}
                            <span className="rounded border border-emerald-700 px-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-800 dark:border-emerald-400 dark:text-emerald-200">
                              best
                            </span>
                          </>
                        ) : (
                          text
                        )}
                        {ci === 0 && row.note ? (
                          <span className="ml-1 cursor-help text-slate-500" title={row.note}>
                            <span aria-hidden="true">*</span>
                            <span className="sr-only"> (note: {row.note})</span>
                          </span>
                        ) : null}
                      </Cell>
                    );
                  })}
                  <td className="whitespace-nowrap px-2 py-1">
                    <a href={row.source} rel="noopener noreferrer" className="text-sky-700 underline dark:text-sky-300">
                      {row.sourceNote ?? 'Source'}
                      <span className="sr-only"> for {String(row[dataset.columns[0].key] ?? 'this row')}</span>
                    </a>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </DemoShell>
  );
}
