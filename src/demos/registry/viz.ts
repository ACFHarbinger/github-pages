import type { DemoId, DemoLoader } from '../types';

/**
 * Lane 6 (data visualization) demo loaders. Owned exclusively by that lane.
 *
 * Every entry MUST be a dynamic import so the demo is code-split. Demo
 * implementations live under src/frameworks/react/components/analysis/<unit>/;
 * replace the files, not these entries.
 *
 * Why the `typeof window` guard: `/lab` and `/lab/[id]` are server components
 * that import this registry. In the RSC graph, an `import()` of a
 * `'use client'` module becomes a client reference whose chunks Next preloads
 * on the page, so every demo's JS (d3 + chart kit) landed in `/lab`'s first
 * load. Next inlines `typeof window` per build target, so the server bundle
 * drops the import branch and the client bundle keeps a lazy chunk. Loaders
 * only ever run in the browser (DemoEmbed mounts demos client-side).
 */
const serverStub = (): Promise<never> => Promise.reject(new Error('Demo loaders run only in the browser.'));

export const vizLoaders: Partial<Record<DemoId, DemoLoader>> = {
  'chart-kit-gallery': () =>
    typeof window === 'undefined' ? serverStub() : import('@/src/frameworks/react/components/analysis/gallery/ChartKitGallery'),
  'analysis-sandbox': () =>
    typeof window === 'undefined' ? serverStub() : import('@/src/frameworks/react/components/analysis/sandbox/AnalysisSandbox'),
  'pca-explorer': () =>
    typeof window === 'undefined' ? serverStub() : import('@/src/frameworks/react/components/analysis/sandbox/PcaExplorer'),
  'benchmark-table': () =>
    typeof window === 'undefined' ? serverStub() : import('@/src/frameworks/react/components/analysis/benchmarks/BenchmarkTable'),
  'notebook-viewer': () =>
    typeof window === 'undefined' ? serverStub() : import('@/src/frameworks/react/components/analysis/notebooks/NotebookViewer'),
};
