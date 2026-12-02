import type { DemoMeta } from '@/src/demos/types';
import type { OptimConvTokId } from './ids';

/**
 * Copy for the `optim-conv-tok` unit's demos, shown on `/lab/<id>`. Plain data only
 * (no JSX, no component imports) so server components can import it.
 * References must be real, verifiable links (paper, book or official docs).
 */
export const optimConvTokMeta: Partial<Record<OptimConvTokId, DemoMeta>> = {};
