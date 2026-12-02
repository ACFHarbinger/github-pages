import type { DemoMeta } from '@/src/demos/types';
import type { RlId } from './ids';

/**
 * Copy for the `rl` unit's demos, shown on `/lab/<id>`. Plain data only
 * (no JSX, no component imports) so server components can import it.
 * References must be real, verifiable links (paper, book or official docs).
 */
export const rlMeta: Partial<Record<RlId, DemoMeta>> = {};
