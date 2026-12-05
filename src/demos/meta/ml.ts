import type { DemoId, DemoMeta } from '../types';
import { optimConvTokMeta } from '@/src/frameworks/react/components/ml/units/optim-conv-tok.meta';
import { rlMeta } from '@/src/frameworks/react/components/ml/units/rl.meta';
import { attnGnnAdvMeta } from '@/src/frameworks/react/components/ml/units/attn-gnn-adv.meta';

/**
 * Lane 4 (interactive ML demos) demo copy shown on `/lab/<id>`. Plain data only (no JSX, no imports of
 * components) so server components can import it. Owned exclusively by that lane.
 *
 * Copy lives in one plain-data fragment per worker unit
 * (`src/frameworks/react/components/ml/units/<unit>.meta.ts`).
 */
export const mlMeta: Partial<Record<DemoId, DemoMeta>> = {
  ...optimConvTokMeta,
  ...rlMeta,
  ...attnGnnAdvMeta,
};
