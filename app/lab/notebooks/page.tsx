import type { Metadata } from 'next';
import Link from 'next/link';
import { listNotebooks } from '@/src/frameworks/react/components/analysis/notebooks/load';

export const metadata: Metadata = {
  title: 'Notebooks | Lab',
  description: 'Static, notebook-style pages exported from an allowlist of research notebooks. All are drafts pending author review.',
  robots: { index: false, follow: true },
};

/** `/lab/notebooks`: every exported notebook (all drafts). */
export default function NotebooksIndexPage() {
  const { notebooks } = listNotebooks();
  return (
    <div className="space-y-6">
      <p>
        <Link href="/lab">&larr; Back to the Lab</Link>
      </p>
      <header>
        <h1 className="text-4xl font-display font-bold text-slate-900 dark:text-white">Notebooks</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">
          Read-only pages exported from research notebooks at build time. Every notebook here is a draft: its outputs are pending author review.
        </p>
      </header>
      {notebooks.length === 0 ? (
        <p>No notebooks have been exported yet.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {notebooks.map((n) => (
            <li key={n.name} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
              <h2 className="font-semibold">
                <Link href={`/lab/notebooks/${n.name}`}>{n.title}</Link>{' '}
                <span className="ml-1 rounded border border-amber-500 px-1 text-xs font-semibold text-amber-800 dark:text-amber-200">Draft</span>
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{n.description}</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {n.stats.cells} cells, {n.stats.images} {n.stats.images === 1 ? 'figure' : 'figures'}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
