import type { DemoLoader } from '@/src/demos/types';
import type { OptimConvTokId } from './ids';

/**
 * Lazy loaders for the `optim-conv-tok` unit. Owned by that unit's worker only.
 * Every entry MUST be a dynamic import so each demo is its own chunk:
 *   'optimizer-playground': () => import('../optimizer-playground/OptimizerPlayground'),
 */
export const optimConvTokLoaders: Partial<Record<OptimConvTokId, DemoLoader>> = {};
