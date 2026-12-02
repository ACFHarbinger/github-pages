/**
 * Shared Tailwind class strings so every lane-3 demo's controls look and
 * behave alike (40px tap targets, visible focus, light/dark). LIGHT: plain data.
 */

const sceneButtonBaseClass =
  'inline-flex min-h-[2.5rem] items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium ' +
  'transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ' +
  'disabled:cursor-not-allowed disabled:opacity-50';

const sceneButtonIdleColors =
  'border-slate-300 bg-white/80 text-slate-700 hover:bg-slate-100 ' +
  'dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-800';

const sceneButtonPressedColors =
  'border-slate-800 bg-slate-800 text-white hover:bg-slate-700 ' +
  'dark:border-slate-200 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-slate-300';

/** Ordinary action button. */
export const sceneButtonClass = `${sceneButtonBaseClass} ${sceneButtonIdleColors}`;

/**
 * Toggle button (pair with `aria-pressed`). Emits exactly one colour set:
 * concatenating idle and pressed utilities lets CSS source order pick the
 * winner, which made pressed labels invisible in dark mode.
 */
export function sceneToggleClass(pressed: boolean): string {
  return `${sceneButtonBaseClass} ${pressed ? sceneButtonPressedColors : sceneButtonIdleColors}`;
}

export const sceneToolbarClass = 'flex flex-wrap items-center gap-2';

/**
 * Label of a toolbar button in embed mode: visually hidden below the `sm`
 * breakpoint (the button shows its icon, keeps its accessible name and gets a
 * `title`), visible from `sm` up. Keeps a 360px-wide embed toolbar to one row.
 */
export const sceneCompactLabelClass = 'sr-only sm:not-sr-only';

/** Narrower padding for those icon-only buttons below `sm` (still 40px tall, about 37px wide). */
export const sceneCompactButtonClass = `${sceneButtonClass} max-sm:px-2.5`;

/** Gap between a demo's blocks: tighter in embed mode. */
export function sceneStackClass(mode: 'embed' | 'full' | undefined): string {
  return `flex flex-col ${mode === 'full' ? 'gap-3' : 'gap-2'}`;
}

/** Panel around a scene, card or fallback list. */
export const scenePanelClass =
  'rounded-2xl border border-slate-200 bg-white/70 dark:border-slate-800 dark:bg-slate-900/50';

/** Small secondary text (key help, captions). */
export const sceneHintClass = 'text-xs leading-relaxed text-slate-500 dark:text-slate-400';

/**
 * Viewport heights per demo mode. Embed mode also collapses settings and
 * secondary panels so the whole demo stays near the contract's ~480px.
 */
export const SCENE_HEIGHT_CLASS: Record<'embed' | 'full', string> = {
  embed: 'h-[200px] sm:h-[240px]',
  full: 'h-[360px] sm:h-[500px]',
};
