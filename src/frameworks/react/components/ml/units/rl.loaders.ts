import type { DemoLoader } from '@/src/demos/types';
import type { RlId } from './ids';

/**
 * Lazy loaders for the `rl` unit. Owned by that unit's worker only.
 * Every entry MUST be a dynamic import so each demo is its own chunk:
 *   'bandit-rl': () => import('../bandit-rl/BanditDemo'),
 */
export const rlLoaders: Partial<Record<RlId, DemoLoader>> = {};
