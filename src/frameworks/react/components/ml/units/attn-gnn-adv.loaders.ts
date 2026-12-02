import type { DemoLoader } from '@/src/demos/types';
import type { AttnGnnAdvId } from './ids';

/**
 * Lazy loaders for the `attn-gnn-adv` unit. Owned by that unit's worker only.
 * Every entry MUST be a dynamic import so each demo is its own chunk:
 *   'attention-viewer': () => import('../attention-viewer/AttentionViewer'),
 */
export const attnGnnAdvLoaders: Partial<Record<AttnGnnAdvId, DemoLoader>> = {};
