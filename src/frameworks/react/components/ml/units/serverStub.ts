import type { DemoLoader } from '@/src/demos/types';

/**
 * Truthy placeholder loader used in the server build only.
 *
 * The `/lab` server pages read `DEMO_LOADERS` just to know which demos exist.
 * If the server graph also saw each demo's `import()`, Next would treat every
 * 'use client' demo as a client reference of those pages and preload them all
 * (the /lab first-load JS jumped from 96.5 kB to 172 kB). Each fragment
 * therefore writes, inline per entry:
 *
 *   'x': typeof window === 'undefined' ? serverStub : () => import('../x/X'),
 *
 * Next replaces `typeof window` with a literal per build, so the dead branch
 * (and its import) is dropped from the server graph while the browser keeps a
 * real code-split loader. The guard must stay inline: hiding the `import()`
 * inside a helper defeats the elimination. Demos never render on the server
 * (DemoEmbed mounts them after hydration), so this stub is never called.
 */
export const serverStub: DemoLoader = () =>
  Promise.reject(new Error('ML demo loaders only run in the browser.'));
