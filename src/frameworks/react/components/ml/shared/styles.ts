/**
 * Shared Tailwind class strings and layout sizes, so every ML demo reads as
 * one family. Use these instead of restyling buttons per demo.
 */
import type { DemoProps } from '@/src/demos/types';

/** Plot-area height per mode, in px. Embeds must stay compact (whole demo <= ~480px). */
export const STAGE_HEIGHT = { embed: 220, full: 400 } as const;

export function stageHeight(mode: DemoProps['mode']): number {
  return STAGE_HEIGHT[mode];
}

const buttonBase =
  'inline-flex min-h-[2.25rem] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50';

/** Main action (Play, Train, Attack). */
export const primaryButton = `${buttonBase} bg-sky-700 text-white hover:bg-sky-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400`;

/** Secondary actions (Step, Reset, Clear). */
export const secondaryButton = `${buttonBase} border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800`;

/** Small text label above a control. */
export const fieldLabel = 'text-sm font-medium text-slate-700 dark:text-slate-300';

/** Helper text under a control. */
export const fieldHint = 'text-xs text-slate-500 dark:text-slate-400';

/** Native select / text input. */
export const inputControl =
  'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

/** Visually hidden but read by screen readers (same as Tailwind `sr-only`). */
export const srOnly = 'sr-only';
