import type { DemoId, DemoLoader } from '../types';

/**
 * Lane 3 (3D and interactive) demo loaders. Owned exclusively by that lane.
 *
 * Every entry MUST be a dynamic import so the demo is code-split, e.g.
 *   'some-id': () => import('@/src/frameworks/react/components/<dir>/SomeDemo'),
 * The imported module's default export receives `DemoProps`.
 */
export const threeLoaders: Partial<Record<DemoId, DemoLoader>> = {};
