import type { DemoId, DemoMeta } from '../types';

/**
 * Lane 3 (3D and interactive) demo copy shown on `/lab/<id>`. Plain data only (no JSX, no imports of
 * components) so server components can import it. Owned exclusively by that lane.
 */
export const threeMeta: Partial<Record<DemoId, DemoMeta>> = {};
