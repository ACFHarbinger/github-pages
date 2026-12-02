import type { DemoId, DemoMeta } from '../types';

/**
 * Lane 5 (operations research tools) demo copy shown on `/lab/<id>`. Plain data only (no JSX, no imports of
 * components) so server components can import it. Owned exclusively by that lane.
 */
export const orMeta: Partial<Record<DemoId, DemoMeta>> = {};
