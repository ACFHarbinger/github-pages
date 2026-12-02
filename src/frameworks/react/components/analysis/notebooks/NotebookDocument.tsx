import React from 'react';
import { withBasePath } from '@/src/utils/basePath';
import type { CodeToken, NotebookCell, NotebookDoc, NotebookOutput } from './types';

/**
 * Static, notebook-style rendering of an exported notebook. Works without
 * JavaScript: code cells collapse with native <details>. HTML strings were
 * sanitized at export time (scripts/notebooks/convert.mjs); code is rendered
 * from plain token data, never from highlighter HTML.
 */

const CODE_BG = '#24292e'; // github-dark background, matches the exported token colors

function CodeLines({ tokens }: { tokens: CodeToken[][] }) {
  return (
    <>
      {tokens.map((line, i) => (
        <span key={i} className="block min-h-[1.25em]">
          {line.map(([text, color], j) => (
            <span key={j} style={color ? { color } : undefined}>
              {text}
            </span>
          ))}
        </span>
      ))}
    </>
  );
}

/** Typography for sanitized Markdown/HTML (no typography plugin in this project). */
const richCls =
  'relative max-w-none overflow-x-auto text-slate-800 dark:text-slate-200 [&_a]:text-sky-700 [&_a]:underline dark:[&_a]:text-sky-300 [&_blockquote]:border-l-4 [&_blockquote]:border-slate-300 [&_blockquote]:pl-3 [&_code]:font-mono [&_code]:text-[0.9em] [&_h1]:mt-4 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mt-4 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mt-3 [&_h3]:text-lg [&_h3]:font-semibold [&_li]:my-1 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-slate-100 [&_pre]:p-3 dark:[&_pre]:bg-slate-800 [&_table]:border-collapse [&_td]:border [&_td]:border-slate-300 [&_td]:px-2 [&_th]:border [&_th]:border-slate-300 [&_th]:px-2 [&_ul]:list-disc [&_ul]:pl-6';

const preCls = 'relative overflow-x-auto whitespace-pre rounded-md p-3 font-mono text-xs leading-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500';

function Output({ output, label }: { output: NotebookOutput; label: string }) {
  switch (output.type) {
    case 'stream':
    case 'text':
      return (
        <div>
          {output.type === 'stream' && output.name === 'stderr' ? (
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">stderr</p>
          ) : null}
          <pre tabIndex={0} aria-label={`${label} text output`} className={`${preCls} bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100`}>
            {output.text}
          </pre>
        </div>
      );
    case 'image':
      return (
        // Static export: next/image optimization is off, a plain img with fixed dimensions avoids layout shift.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={withBasePath(output.src)}
          alt={output.alt}
          width={output.width}
          height={output.height}
          loading="lazy"
          decoding="async"
          className="h-auto max-w-full rounded-md border border-slate-200 bg-white dark:border-slate-700"
        />
      );
    case 'html':
      return <div className={`nb-html text-sm ${richCls}`} dangerouslySetInnerHTML={{ __html: output.html }} />;
    case 'error':
      return (
        <div className="rounded-md border border-red-400 bg-red-50 p-2 text-sm text-red-900 dark:border-red-500/60 dark:bg-red-950/40 dark:text-red-100">
          <p>
            <strong>Error recorded when the notebook ran:</strong> {output.ename}
            {output.evalue ? `: ${output.evalue}` : ''}
          </p>
          {output.traceback ? (
            <details className="mt-1">
              <summary className="cursor-pointer text-xs font-medium">Traceback</summary>
              <pre tabIndex={0} aria-label={`${label} traceback`} className={`${preCls} mt-1 bg-white/70 text-red-950 dark:bg-black/30 dark:text-red-100`}>
                {output.traceback}
              </pre>
            </details>
          ) : null}
        </div>
      );
    case 'omitted':
      return <p className="text-xs italic text-slate-600 dark:text-slate-400">{output.reason}</p>;
    default:
      return null;
  }
}

function firstLine(source: string): string {
  const line = source.split('\n').find((l) => l.trim() !== '') ?? '';
  return line.length > 60 ? `${line.slice(0, 57)}…` : line;
}

function Cell({ cell }: { cell: NotebookCell }) {
  if (cell.type === 'markdown') {
    return <div className={`nb-markdown ${richCls}`} dangerouslySetInnerHTML={{ __html: cell.html }} />;
  }
  if (cell.type === 'raw') {
    return <pre className={`${preCls} bg-slate-100 dark:bg-slate-800`}>{cell.text}</pre>;
  }
  const label = `Code cell ${cell.index}`;
  const lines = cell.source.split('\n').length;
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <details className="group rounded-md border border-slate-200 dark:border-slate-700">
        <summary className="flex min-h-[36px] cursor-pointer items-center gap-2 px-2 text-sm text-slate-700 dark:text-slate-300">
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">In [{cell.executionCount ?? ' '}]</span>
          <span className="font-medium">
            {label} ({lines} {lines === 1 ? 'line' : 'lines'})
          </span>
          <code className="hidden truncate text-xs text-slate-500 sm:inline dark:text-slate-400">{firstLine(cell.source)}</code>
        </summary>
        <pre tabIndex={0} aria-label={`${label} source`} className={`${preCls} rounded-t-none`} style={{ background: CODE_BG, color: '#e1e4e8' }}>
          <code>
            <CodeLines tokens={cell.tokens} />
          </code>
        </pre>
      </details>
      {cell.outputs.length > 0 ? (
        <div className="flex flex-col gap-2 pl-2 sm:pl-4" aria-label={`${label} outputs`} role="group">
          {cell.outputs.map((o, i) => (
            <Output key={i} output={o} label={label} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function NotebookDocument({ doc }: { doc: NotebookDoc }) {
  const { stats } = doc;
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <p className="text-sm text-slate-600 dark:text-slate-400">
        {stats.cells} cells ({stats.codeCells} code, {stats.markdownCells} Markdown), {stats.outputs} outputs, {stats.images}{' '}
        {stats.images === 1 ? 'figure' : 'figures'}
        {stats.errors > 0 ? `, ${stats.errors} recorded ${stats.errors === 1 ? 'error' : 'errors'}` : ''}. Code cells are collapsed; open one to read its
        source.
      </p>
      {doc.cells.length === 0 ? <p>This notebook has no cells.</p> : doc.cells.map((cell, i) => <Cell key={i} cell={cell} />)}
    </div>
  );
}
