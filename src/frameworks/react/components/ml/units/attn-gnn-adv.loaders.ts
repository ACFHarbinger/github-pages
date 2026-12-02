import type { DemoLoader } from '@/src/demos/types';
import { serverStub } from './serverStub';
import type { AttnGnnAdvId } from './ids';

/**
 * Lazy loaders for the `attn-gnn-adv` unit. Owned by that unit's worker only.
 * Every entry MUST be a dynamic import so each demo is its own chunk, behind
 * an inline `typeof window` guard (see ./serverStub.ts for why):
 *   'attention-viewer': typeof window === 'undefined' ? serverStub : () => import('../attention-viewer/AttentionViewer'),
 */
export const attnGnnAdvLoaders: Partial<Record<AttnGnnAdvId, DemoLoader>> = {
  'attention-viewer': typeof window === 'undefined' ? serverStub : () => import('../attention-viewer/AttentionViewer'),
  'gnn-message-passing': typeof window === 'undefined' ? serverStub : () => import('../gnn-message-passing/GnnMessagePassing'),
  'adversarial-fgsm-pgd': typeof window === 'undefined' ? serverStub : () => import('../adversarial-fgsm-pgd/AdversarialDemo'),
};
