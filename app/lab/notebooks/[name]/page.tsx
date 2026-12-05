import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Notice } from '@/src/frameworks/react/components/analysis/DemoShell';
import { NotebookDocument } from '@/src/frameworks/react/components/analysis/notebooks/NotebookDocument';
import { listNotebooks, loadNotebook } from '@/src/frameworks/react/components/analysis/notebooks/load';

interface NotebookPageProps {
  params: Promise<{ name: string }>;
}

/** Placeholder param so the static export still builds when no notebook has been exported. */
const NONE = 'none';

export const dynamicParams = false;

export function generateStaticParams() {
  const names = listNotebooks().notebooks.map((n) => ({ name: n.name }));
  return names.length > 0 ? names : [{ name: NONE }];
}

export async function generateMetadata({ params }: NotebookPageProps): Promise<Metadata> {
  const { name } = await params;
  const doc = loadNotebook(name);
  return {
    title: doc ? `${doc.title} | Notebooks | Lab` : 'Notebooks | Lab',
    description: doc?.description,
    // Notebook outputs are the author's own work, pending review: never indexed.
    robots: { index: false, follow: true },
  };
}

/** `/lab/notebooks/<name>`: a static, notebook-style page from public/data/notebooks/<name>.json. */
export default async function NotebookPage({ params }: NotebookPageProps) {
  const { name } = await params;
  const doc = loadNotebook(name);
  if (!doc) {
    if (name !== NONE) notFound();
    return (
      <article className="space-y-6">
        <p>
          <Link href="/lab/notebooks">&larr; All notebooks</Link>
        </p>
        <h1 className="text-3xl font-display font-bold text-slate-900 dark:text-white">Notebooks</h1>
        <p>No notebooks have been exported yet. Run <code>node scripts/notebooks/export.mjs</code>.</p>
      </article>
    );
  }
  return (
    <article className="nb-page min-w-0 space-y-6" aria-labelledby="nb-title">
      <p>
        <Link href="/lab/notebooks">&larr; All notebooks</Link>
      </p>
      <header className="space-y-2">
        <h1 id="nb-title" className="text-3xl font-display font-bold text-slate-900 dark:text-white sm:text-4xl">
          {doc.title}
        </h1>
        {doc.description ? <p className="text-slate-600 dark:text-slate-400">{doc.description}</p> : null}
      </header>
      <Notice tone="draft">{doc.draftReason || 'Outputs pending author review.'} Nothing on this page is a reviewed or published result.</Notice>
      <NotebookDocument doc={doc} />
      <footer className="text-xs text-slate-600 dark:text-slate-400">
        Exported from <code>{doc.sourcePath}</code> at build time. Local file paths in outputs are shortened to <code>~</code>; HTML outputs are sanitized and
        interactive widgets are not shown.
      </footer>
    </article>
  );
}
