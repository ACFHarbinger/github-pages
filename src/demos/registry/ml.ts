import type { DemoId, DemoLoader } from '../types';
import { optimConvTokLoaders } from '@/src/frameworks/react/components/ml/units/optim-conv-tok.loaders';
import { rlLoaders } from '@/src/frameworks/react/components/ml/units/rl.loaders';
import { attnGnnAdvLoaders } from '@/src/frameworks/react/components/ml/units/attn-gnn-adv.loaders';

/**
 * Lane 4 (interactive ML demos) demo loaders. Owned exclusively by that lane.
 *
 * Loaders live in one fragment per worker unit
 * (`src/frameworks/react/components/ml/units/<unit>.loaders.ts`) so units can
 * register demos in parallel without editing the same file. Every entry is a
 * dynamic import, so each demo is code-split. See
 * `src/frameworks/react/components/ml/README.md`.
 */
export const mlLoaders: Partial<Record<DemoId, DemoLoader>> = {
  ...optimConvTokLoaders,
  ...rlLoaders,
  ...attnGnnAdvLoaders,
};
