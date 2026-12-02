import type { DemoId, DemoMeta } from '../types';

/**
 * Lane 4 (interactive ML demos) demo copy shown on `/lab/<id>`. Plain data only (no JSX, no imports of
 * components) so server components can import it. Owned exclusively by that lane.
 */
export const mlMeta: Partial<Record<DemoId, DemoMeta>> = {};
