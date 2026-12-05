import type { Metadata } from 'next';
import Link from 'next/link';
import { DEMO_CATALOG, DEMO_IDS } from '@/src/demos/catalog';
import { DEMO_LOADERS } from '@/src/demos/registry';
import type { DemoLane } from '@/src/demos/types';

export const metadata: Metadata = {
  title: 'Lab | ACF Harbinger',
  description: 'Interactive, in-browser demos for machine learning, reinforcement learning, operations research and data analysis.',
};

const LANE_HEADINGS: Record<DemoLane, string> = {
  ml: 'Machine learning and reinforcement learning',
  or: 'Operations research and optimization',
  viz: 'Data visualization and analysis',
  three: '3D and spatial',
};

const LANE_ORDER: DemoLane[] = ['ml', 'or', 'viz', 'three'];

/** `/lab` index: every implemented demo from the catalog, grouped by lane. */
export default function LabIndexPage() {
  const ready = DEMO_IDS.filter((id) => Boolean(DEMO_LOADERS[id]));

  return (
    <div className="lab-index space-y-10">
      <header>
        <h1 className="text-4xl font-display font-bold text-slate-900 dark:text-white">Lab</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">
          Interactive demos that run entirely in your browser. No data leaves your device.
        </p>
      </header>
      {ready.length === 0 ? <p>No interactive demos are available yet.</p> : null}
      {LANE_ORDER.map((lane) => {
        const ids = ready.filter((id) => DEMO_CATALOG[id].lane === lane);
        if (ids.length === 0) return null;
        return (
          <section key={lane} aria-labelledby={`lab-${lane}`}>
            <h2 id={`lab-${lane}`} className="text-2xl font-bold text-slate-900 dark:text-white">
              {LANE_HEADINGS[lane]}
            </h2>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2">
              {ids.map((id) => (
                <li key={id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                  <h3 className="font-semibold">
                    <Link href={`/lab/${id}`}>{DEMO_CATALOG[id].title}</Link>
                  </h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{DEMO_CATALOG[id].summary}</p>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
