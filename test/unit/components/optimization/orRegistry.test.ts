import { describe, expect, it } from 'vitest';
import { DEMO_CATALOG } from '@/src/demos/catalog';
import { orMeta } from '@/src/demos/meta/or';
import { orLoaders } from '@/src/demos/registry/or';
import type { DemoId } from '@/src/demos/types';

const EXPECTED: DemoId[] = [
  'simplex-2d',
  'branch-and-bound',
  'tsp-vrp',
  'knapsack-dp',
  'scheduling-gantt',
  'duality-explorer',
  'lp-solver-wasm',
];

describe('OR demo registry and meta', () => {
  it('registers every OR demo id, each an OR-lane catalog entry', () => {
    expect(Object.keys(orLoaders).sort()).toEqual([...EXPECTED].sort());
    for (const id of EXPECTED) expect(DEMO_CATALOG[id].lane).toBe('or');
  });

  it('resolves each loader (through the client trampoline) to a component default export', async () => {
    for (const id of EXPECTED) {
      const mod = await orLoaders[id]!();
      expect(typeof mod.default, id).toBe('function');
    }
  }, 30_000);

  it('gives every registered demo copy and at least one http(s) reference', () => {
    for (const id of EXPECTED) {
      const meta = orMeta[id];
      expect(meta, id).toBeDefined();
      expect(meta?.about?.length ?? 0).toBeGreaterThan(0);
      expect(meta?.howTo?.length ?? 0).toBeGreaterThan(0);
      const refs = meta?.references ?? [];
      expect(refs.length).toBeGreaterThan(0);
      for (const ref of refs) expect(ref.url).toMatch(/^https?:\/\//);
    }
  });
});
