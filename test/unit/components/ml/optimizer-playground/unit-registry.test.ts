import { describe, expect, it } from 'vitest';
import { optimConvTokLoaders } from '@/src/frameworks/react/components/ml/units/optim-conv-tok.loaders';
import { optimConvTokMeta } from '@/src/frameworks/react/components/ml/units/optim-conv-tok.meta';

/** Registry fragment for the optim-conv-tok unit (optimizer-playground, conv-explorer, tokenizer-playground). */
describe('optim-conv-tok unit registry', () => {
  const ids = ['optimizer-playground', 'conv-explorer', 'tokenizer-playground'] as const;

  it.each(ids)('%s lazily loads a default component', async (id) => {
    const loader = optimConvTokLoaders[id];
    expect(loader).toBeTypeOf('function');
    const mod = await loader!();
    expect(mod.default).toBeTypeOf('function');
  });

  it.each(ids)('%s has copy with https references', (id) => {
    const meta = optimConvTokMeta[id];
    expect(meta?.about?.length).toBeGreaterThan(0);
    expect(meta?.howTo?.length).toBeGreaterThan(0);
    expect(meta?.references?.length).toBeGreaterThan(0);
    for (const ref of meta!.references!) expect(ref.url).toMatch(/^https:\/\/[^\s]+$/);
  });
});
