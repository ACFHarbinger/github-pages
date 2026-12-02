/**
 * Colours for lane-3 scenes. LIGHT: plain data.
 *
 * WebGL can't read CSS variables, so scenes take hex values from here and
 * switch with `useIsDarkMode()`. The three categorical slots are the
 * validated dataviz reference palette (slots 1-3: blue, orange, aqua). They
 * pass every all-pairs colour-vision check in both modes, which matters for
 * scatter-like 3D scenes where any two marks can sit side by side. Past three
 * categories, encode identity with shape as well, or fold into "other".
 * In light mode slots 2-3 are below 3:1 contrast on white, so pair them with
 * visible labels or the text/table view (the relief rule).
 */

export interface ScenePalette {
  /** Categorical slots in fixed order. Assign by entity, never by rank. */
  series: readonly [string, string, string];
  /** Neutral marks (tags, context, "other"). */
  neutral: string;
  /** Default edges and grid lines. */
  edge: string;
  /** Edges and outlines for the current selection. */
  edgeActive: string;
  /** Selection ring/highlight. */
  highlight: string;
  /** Marks faded out of the current focus. */
  muted: string;
  /** Diverging/sequential helpers for surfaces (low -> high). */
  surfaceLow: string;
  surfaceHigh: string;
}

export const SCENE_PALETTES: Readonly<{ light: ScenePalette; dark: ScenePalette }> = Object.freeze({
  light: {
    series: ['#257de0', '#f47230', '#00b894'] as const,
    neutral: '#8b93a1',
    edge: '#a3adbb',
    edgeActive: '#334155',
    highlight: '#0f172a',
    muted: '#d5dbe3',
    surfaceLow: '#cce3fd',
    surfaceHigh: '#0f4a96',
  },
  dark: {
    series: ['#338ced', '#e76624', '#00a888'] as const,
    neutral: '#9ca3af',
    edge: '#526075',
    edgeActive: '#e2e8f0',
    highlight: '#f8fafc',
    muted: '#334155',
    surfaceLow: '#0e3d7e',
    surfaceHigh: '#9dc8f7',
  },
});

export function scenePalette(dark: boolean): ScenePalette {
  return dark ? SCENE_PALETTES.dark : SCENE_PALETTES.light;
}
