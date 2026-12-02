import type { DemoLoader } from '@/src/demos/types';
import { serverStub } from './serverStub';
import type { RlId } from './ids';

/**
 * Lazy loaders for the `rl` unit. Owned by that unit's worker only.
 * Every entry MUST be a dynamic import so each demo is its own chunk, behind
 * an inline `typeof window` guard (see ./serverStub.ts for why):
 *   'bandit-rl': typeof window === 'undefined' ? serverStub : () => import('../bandit-rl/BanditDemo'),
 */
export const rlLoaders: Partial<Record<RlId, DemoLoader>> = {
  'gridworld-rl': typeof window === 'undefined' ? serverStub : () => import('../gridworld-rl/GridworldDemo'),
  'bandit-rl': typeof window === 'undefined' ? serverStub : () => import('../bandit-rl/BanditDemo'),
  'policy-gradient': typeof window === 'undefined' ? serverStub : () => import('../policy-gradient/PolicyGradientDemo'),
};
