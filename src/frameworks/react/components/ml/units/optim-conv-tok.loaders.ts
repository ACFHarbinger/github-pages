import type { DemoLoader } from '@/src/demos/types';
import { serverStub } from './serverStub';
import type { OptimConvTokId } from './ids';

/**
 * Lazy loaders for the `optim-conv-tok` unit. Owned by that unit's worker only.
 * Every entry MUST be a dynamic import so each demo is its own chunk, behind
 * an inline `typeof window` guard (see ./serverStub.ts for why):
 *   'optimizer-playground': typeof window === 'undefined' ? serverStub : () => import('../optimizer-playground/OptimizerPlayground'),
 */
export const optimConvTokLoaders: Partial<Record<OptimConvTokId, DemoLoader>> = {
  'optimizer-playground': typeof window === 'undefined' ? serverStub : () => import('../optimizer-playground/OptimizerPlayground'),
  'conv-explorer': typeof window === 'undefined' ? serverStub : () => import('../conv-explorer/ConvExplorer'),
  'tokenizer-playground': typeof window === 'undefined' ? serverStub : () => import('../tokenizer-playground/TokenizerPlayground'),
};
