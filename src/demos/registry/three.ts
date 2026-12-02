import type { DemoId, DemoLoader } from '../types';

/**
 * Lane 3 (3D and interactive) demo loaders. Owned exclusively by that lane.
 *
 * Every entry MUST be a dynamic import so the demo is code-split, e.g.
 *   'some-id': () => import('@/src/frameworks/react/components/<dir>/SomeDemo'),
 * The imported module's default export receives `DemoProps`.
 *
 * Why the `typeof window` guard: `app/lab/**` are server components that
 * import this registry. A bare `import()` of a `'use client'` module from the
 * server graph makes Next.js add that module (and three.js) to the route's
 * client entry, i.e. to the first-load JS of every `/lab` page. Next's SWC
 * inlines `typeof window` per compilation, so the server build drops the
 * `import()` (keeping a truthy stub, so the demo still counts as registered)
 * while the browser build keeps a normal lazy chunk. Write the guard inline,
 * exactly like this, for every entry.
 */
const SERVER_STUB: DemoLoader = () => Promise.reject(new Error('3D demos load in the browser only.'));

export const threeLoaders: Partial<Record<DemoId, DemoLoader>> = {
  'research-map-3d':
    typeof window === 'undefined' ? SERVER_STUB : () => import('@/src/frameworks/react/components/three/researchMap/ResearchMap3D'),
  'loss-landscape-3d':
    typeof window === 'undefined' ? SERVER_STUB : () => import('@/src/frameworks/react/components/three/lossLandscape/LossLandscape3D'),
  'nn-architecture-3d':
    typeof window === 'undefined' ? SERVER_STUB : () => import('@/src/frameworks/react/components/three/nnArchitecture/NNArchitecture3D'),
  'point-cloud-3d':
    typeof window === 'undefined' ? SERVER_STUB : () => import('@/src/frameworks/react/components/three/pointCloud/PointCloud3D'),
  'embedding-space-3d':
    typeof window === 'undefined' ? SERVER_STUB : () => import('@/src/frameworks/react/components/three/embeddingSpace/EmbeddingSpace3D'),
};
