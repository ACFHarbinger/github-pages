import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import DemoEmbed from '@/src/demos/DemoEmbed';
import { DEMO_CATALOG, DEMO_IDS, isDemoId } from '@/src/demos/catalog';
import { DEMO_META } from '@/src/demos/meta';
import { DEMO_LOADERS } from '@/src/demos/registry';

interface LabDemoPageProps {
  params: Promise<{ id: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  return DEMO_IDS.map((id) => ({ id }));
}

export async function generateMetadata({ params }: LabDemoPageProps): Promise<Metadata> {
  const { id } = await params;
  if (!isDemoId(id)) return {};
  const entry = DEMO_CATALOG[id];
  return {
    title: `${entry.title} | Lab`,
    description: entry.summary,
    robots: DEMO_LOADERS[id] ? undefined : { index: false, follow: true },
  };
}

/** `/lab/<id>`: one catalog demo in full mode, with its copy and references. */
export default async function LabDemoPage({ params }: LabDemoPageProps) {
  const { id } = await params;
  if (!isDemoId(id)) notFound();
  const entry = DEMO_CATALOG[id];
  const meta = DEMO_META[id];

  return (
    <article className="lab-demo space-y-8" aria-labelledby="lab-demo-title">
      <p>
        <Link href="/lab">&larr; Back to the Lab</Link>
      </p>
      <header>
        <h1 id="lab-demo-title" className="text-4xl font-display font-bold text-slate-900 dark:text-white">
          {entry.title}
        </h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">{entry.summary}</p>
      </header>
      <DemoEmbed id={id} mode="full" />
      {meta?.about?.length ? (
        <section aria-labelledby="lab-about">
          <h2 id="lab-about" className="text-2xl font-bold">About this demo</h2>
          {meta.about.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </section>
      ) : null}
      {meta?.howTo?.length ? (
        <section aria-labelledby="lab-howto">
          <h2 id="lab-howto" className="text-2xl font-bold">How to use it</h2>
          <ul>
            {meta.howTo.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {meta?.references?.length ? (
        <section aria-labelledby="lab-refs">
          <h2 id="lab-refs" className="text-2xl font-bold">References</h2>
          <ul>
            {meta.references.map((ref) => (
              <li key={ref.url}>
                <a href={ref.url} rel="noopener noreferrer">
                  {ref.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}
