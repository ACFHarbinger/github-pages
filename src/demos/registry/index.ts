import type { DemoId, DemoLoader } from '../types';
import { threeLoaders } from './three';
import { mlLoaders } from './ml';
import { orLoaders } from './or';
import { vizLoaders } from './viz';

/** All registered demo loaders, merged from the per-lane files. Do not edit per lane. */
export const DEMO_LOADERS: Partial<Record<DemoId, DemoLoader>> = {
  ...threeLoaders,
  ...mlLoaders,
  ...orLoaders,
  ...vizLoaders,
};

export function isDemoRegistered(id: DemoId): boolean {
  return Boolean(DEMO_LOADERS[id]);
}
