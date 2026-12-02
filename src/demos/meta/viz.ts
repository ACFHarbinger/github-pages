import type { DemoId, DemoMeta } from '../types';
import { benchmarksMeta } from '@/src/frameworks/react/components/analysis/benchmarks/meta';
import { galleryMeta } from '@/src/frameworks/react/components/analysis/gallery/meta';
import { notebooksMeta } from '@/src/frameworks/react/components/analysis/notebooks/meta';
import { sandboxMeta } from '@/src/frameworks/react/components/analysis/sandbox/meta';

/**
 * Lane 6 (data visualization) demo copy shown on `/lab/<id>`. Plain data only (no JSX, no imports of
 * components) so server components can import it. Owned exclusively by that lane.
 *
 * Each worker unit owns its own plain-data `meta.ts` next to its components;
 * this file only merges them, so parallel units never edit the same file.
 */
export const vizMeta: Partial<Record<DemoId, DemoMeta>> = {
  ...galleryMeta,
  ...sandboxMeta,
  ...benchmarksMeta,
  ...notebooksMeta,
};
