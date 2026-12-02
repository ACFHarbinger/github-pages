import type { DemoId } from '@/src/demos/types';

/**
 * Which worker unit owns which lane-4 demo. Each unit registers its demos
 * only in its own `units/<unit>.loaders.ts` and `units/<unit>.meta.ts`, so
 * parallel workers never edit the same file. The id unions make the
 * compiler reject a unit registering another unit's id.
 */
export const ML_UNITS = {
  'optim-conv-tok': ['optimizer-playground', 'conv-explorer', 'tokenizer-playground'],
  rl: ['gridworld-rl', 'bandit-rl', 'policy-gradient'],
  'attn-gnn-adv': ['attention-viewer', 'gnn-message-passing', 'adversarial-fgsm-pgd'],
} as const satisfies Record<string, readonly DemoId[]>;

export type MlUnit = keyof typeof ML_UNITS;
export type OptimConvTokId = (typeof ML_UNITS)['optim-conv-tok'][number];
export type RlId = (typeof ML_UNITS)['rl'][number];
export type AttnGnnAdvId = (typeof ML_UNITS)['attn-gnn-adv'][number];
