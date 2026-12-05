import React from 'react';
import type { Metadata } from 'next';
import GraphicsExperiments from '../_home/GraphicsExperiments';

export const metadata: Metadata = {
  title: 'Graphics experiments',
  robots: { index: false, follow: false },
};

/**
 * Opt-in WebGPU, Gaussian-splat, and WebXR islands.
 * The home page does not import this route. The islands mount only when
 * `NEXT_PUBLIC_GRAPHICS_EXPERIMENTS=1`; otherwise this page is static text.
 */
export default function ExperimentsPage() {
  const enabled = process.env.NEXT_PUBLIC_GRAPHICS_EXPERIMENTS === '1';
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10">
      <header>
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Graphics experiments</h1>
        <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-300">
          Optional WebGPU, Gaussian-splat, and WebXR demos. They are not part of the home page. Each one keeps a static fallback, and nothing immersive starts without an explicit choice on this page.
        </p>
      </header>
      {enabled ? (
        <div className="grid gap-6">
          <GraphicsExperiments />
        </div>
      ) : (
        <p className="rounded-xl border border-slate-200 p-4 text-slate-700 dark:border-slate-700 dark:text-slate-200">
          These experiments are disabled in this build. Set <code>NEXT_PUBLIC_GRAPHICS_EXPERIMENTS=1</code> and rebuild to mount them.
        </p>
      )}
    </div>
  );
}
