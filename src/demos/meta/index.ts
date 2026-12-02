import type { DemoId, DemoMeta } from '../types';
import { threeMeta } from './three';
import { mlMeta } from './ml';
import { orMeta } from './or';
import { vizMeta } from './viz';

/** All demo copy, merged from the per-lane files. Do not edit per lane. */
export const DEMO_META: Partial<Record<DemoId, DemoMeta>> = {
  ...threeMeta,
  ...mlMeta,
  ...orMeta,
  ...vizMeta,
};
