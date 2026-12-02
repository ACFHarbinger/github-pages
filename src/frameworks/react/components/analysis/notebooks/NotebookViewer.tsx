'use client';

import React, { useEffect, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import type { DemoProps } from '@/src/demos/types';
import { withBasePath } from '@/src/utils/basePath';
import { DemoShell, Notice } from '../DemoShell';
import { parseNotebookIndex, type NotebookIndexEntry } from './types';

/**
 * notebook-viewer demo: lists the notebooks exported by
 * scripts/notebooks/export.mjs (allowlist: scripts/notebooks/manifest.json)
 * and links to their static pages at /lab/notebooks/<name>. Every notebook is
 * the author's own work and is shown as a draft pending review.
 */

type Load = { state: 'loading' } | { state: 'ready'; notebooks: NotebookIndexEntry[] } | { state: 'error'; message: string };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export default function NotebookViewer({ mode }: DemoProps) {
  const uid = useId().replace(/:/g, '');
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [query, setQuery] = useState('');

  useEffect(() => {
    const ctrl = new AbortController();
    fetch(withBasePath('/data/notebooks/index.json'), { signal: ctrl.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`Could not load the notebook list (HTTP ${res.status}).`);
        return res.json();
      })
      .then((json: unknown) => setLoad({ state: 'ready', notebooks: parseNotebookIndex(json).notebooks }))
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return;
        setLoad({ state: 'error', message: err instanceof Error ? err.message : 'Could not load the notebook list.' });
      });
    return () => ctrl.abort();
  }, []);

  const shown = useMemo(() => {
    if (load.state !== 'ready') return [];
    const q = query.trim().toLowerCase();
    return q ? load.notebooks.filter((n) => `${n.title} ${n.description}`.toLowerCase().includes(q)) : load.notebooks;
  }, [load, query]);

  const title = 'Notebook results viewer';
  const claim = 'Research notebooks exported at build time into static, readable pages: no Python runtime, no data leaving your browser.';
  const notice = <Notice tone="draft">Notebook outputs are the author&rsquo;s own work, pending review; they are not published results.</Notice>;

  if (load.state === 'error') {
    return (
      <DemoShell title={title} claim={claim} mode={mode} status="The notebook list could not be loaded.">
        <Notice tone="error">{load.message}</Notice>
      </DemoShell>
    );
  }

  const total = load.state === 'ready' ? load.notebooks.length : 0;
  const status =
    load.state !== 'ready'
      ? ''
      : query.trim()
        ? `${plural(shown.length, 'notebook')} of ${total} match “${query.trim()}”.`
        : `${plural(total, 'notebook')} available.`;

  return (
    <DemoShell
      title={title}
      claim={claim}
      mode={mode}
      notice={notice}
      status={status}
      controls={
        total > 1 || query ? (
          <label htmlFor={`${uid}-q`} className="flex flex-col gap-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            Filter notebooks
            <input
              id={`${uid}-q`}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-h-[36px] w-56 rounded-md border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>
        ) : undefined
      }
      footer={
        <>
          Only notebooks on an allowlist are exported. Markdown and HTML are sanitized, local file paths are shortened, and figures are saved as image files. See{' '}
          <Link href="/lab/notebooks" className="underline">
            all notebooks
          </Link>
          .
        </>
      }
    >
      {load.state === 'loading' ? (
        <p className="text-sm text-slate-600 dark:text-slate-400" aria-busy="true">
          Loading notebooks…
        </p>
      ) : total === 0 ? (
        <Notice tone="info">No notebooks have been exported yet.</Notice>
      ) : shown.length === 0 ? (
        <p className="text-sm text-slate-600 dark:text-slate-400">No notebooks match that filter.</p>
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Exported notebooks">
          {shown.map((n) => (
            <li key={n.name} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
              <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                <Link href={`/lab/notebooks/${n.name}`} className="underline decoration-slate-400 underline-offset-2 hover:decoration-current">
                  {n.title}
                </Link>
                <span className="rounded border border-amber-500 px-1 text-[11px] font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-200">
                  Draft
                </span>
              </p>
              {n.description ? <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{n.description}</p> : null}
              <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                <div className="flex gap-1">
                  <dt>Cells</dt>
                  <dd className="font-medium tabular-nums">{n.stats.cells}</dd>
                </div>
                <div className="flex gap-1">
                  <dt>Code cells</dt>
                  <dd className="font-medium tabular-nums">{n.stats.codeCells}</dd>
                </div>
                <div className="flex gap-1">
                  <dt>Figures</dt>
                  <dd className="font-medium tabular-nums">{n.stats.images}</dd>
                </div>
                {n.stats.errors > 0 ? (
                  <div className="flex gap-1">
                    <dt>Recorded errors</dt>
                    <dd className="font-medium tabular-nums">{n.stats.errors}</dd>
                  </div>
                ) : null}
              </dl>
            </li>
          ))}
        </ul>
      )}
    </DemoShell>
  );
}
