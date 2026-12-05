/**
 * Chart colours for the ML demos as concrete colour strings, so the same
 * values work for SVG attributes, Canvas 2D `fillStyle` and d3 interpolation
 * (none of which can resolve `var(--x)` themselves).
 *
 * Categorical slots prefer the site's design tokens `--color-chart-1..8`
 * (defined by the design lane) and fall back to the validated reference
 * palette below. Light and dark are separately chosen steps, not an
 * automatic inversion. Plain module: no React, safe in tests and workers.
 */
import { color as d3Color } from 'd3';

export type ThemeMode = 'light' | 'dark';

export interface ChartInk {
  /** Main text: values, titles. */
  primary: string;
  /** Axis ticks, legend text, captions. */
  secondary: string;
  /** Hairline gridlines. */
  grid: string;
  /** Baselines and axis lines. */
  axis: string;
  /** The plot surface (also the ring/gap colour around marks). */
  surface: string;
  /** Focus/selection outline drawn on marks. */
  focus: string;
}

export interface ChartTheme {
  mode: ThemeMode;
  /** Eight categorical colours in fixed order. Assign by entity, never cycle past 8. */
  series: readonly string[];
  ink: ChartInk;
  /** One-hue ramp, "near zero" first (recedes toward the surface). */
  sequential: readonly string[];
  /** Negative pole -> neutral midpoint -> positive pole (blue <-> red). */
  diverging: readonly string[];
}

/** Reference categorical palette (light/dark steps), validated for adjacent-pair CVD separation. */
export const SERIES_FALLBACK: Record<ThemeMode, readonly string[]> = {
  light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
  dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
};

export const INK: Record<ThemeMode, ChartInk> = {
  light: {
    primary: '#0f172a',
    secondary: '#475569',
    grid: '#e2e8f0',
    axis: '#94a3b8',
    surface: '#ffffff',
    focus: '#0284c7',
  },
  dark: {
    primary: '#f1f5f9',
    secondary: '#94a3b8',
    grid: '#1e293b',
    axis: '#475569',
    surface: '#020617',
    focus: '#38bdf8',
  },
};

export const SEQUENTIAL: Record<ThemeMode, readonly string[]> = {
  light: ['#e8f1fd', '#b6d5f8', '#84b9f3', '#519ced', '#257de0', '#1b64be', '#0e3d7e'],
  dark: ['#0b1a33', '#0f3a74', '#1757ac', '#257de0', '#519ced', '#9dc8f7', '#e1eefd'],
};

export const DIVERGING: Record<ThemeMode, readonly string[]> = {
  light: ['#0e3d7e', '#257de0', '#9dc8f7', '#eef0f3', '#f5b4b4', '#ec4647', '#8f2021'],
  dark: ['#b6d5f8', '#338ced', '#1b4a86', '#2a3344', '#8a2a2b', '#eb6263', '#f8c4c4'],
};

const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const TRIPLET_RE = /^\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*$/;
const RGB_FN_RE = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:\s*[,/]\s*[\d.]+%?)?\s*\)$/i;

function toHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

/**
 * Normalise a CSS colour token to `#rrggbb`. Accepts hex, Tailwind-style
 * channel triplets (`37 125 224`), `rgb()`/`rgba()` and anything d3 parses;
 * returns `fallback` for empty or unparseable input (e.g. `oklch()`).
 */
export function normalizeColor(raw: string | null | undefined, fallback: string): string {
  const value = (raw ?? '').trim();
  if (!value) return fallback;
  if (HEX_RE.test(value)) {
    if (value.length === 4) return `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}`.toLowerCase();
    return value.toLowerCase();
  }
  const triplet = TRIPLET_RE.exec(value) ?? RGB_FN_RE.exec(value);
  if (triplet) return toHex(Number(triplet[1]), Number(triplet[2]), Number(triplet[3]));
  const parsed = d3Color(value);
  return parsed ? parsed.formatHex() : fallback;
}

/** Reads a CSS custom property; return '' when it is not defined. */
export type CssVarReader = (name: string) => string;

/** Build the theme for `mode`, preferring `--color-chart-N` tokens when `readVar` finds them. */
export function resolveChartTheme(mode: ThemeMode, readVar: CssVarReader = () => ''): ChartTheme {
  const series = SERIES_FALLBACK[mode].map((fallback, i) => normalizeColor(readVar(`--color-chart-${i + 1}`), fallback));
  return { mode, series, ink: INK[mode], sequential: SEQUENTIAL[mode], diverging: DIVERGING[mode] };
}

export const LIGHT_THEME: ChartTheme = resolveChartTheme('light');
export const DARK_THEME: ChartTheme = resolveChartTheme('dark');

/**
 * Colour for categorical slot `index` (0-based). Slots past 8 do not cycle:
 * they get the secondary ink, so fold extra series into "Other" instead.
 */
export function seriesColor(theme: ChartTheme, index: number): string {
  return index >= 0 && index < theme.series.length ? theme.series[index] : theme.ink.secondary;
}

/** Relative luminance (WCAG) of a `#rrggbb` colour. */
export function relativeLuminance(hex: string): number {
  const h = normalizeColor(hex, '#000000');
  const channel = (i: number) => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** White or near-black text, whichever reads better on `fill`. */
export function readableTextOn(fill: string): '#ffffff' | '#0b0b0b' {
  const l = relativeLuminance(fill);
  const contrastWhite = 1.05 / (l + 0.05);
  const contrastBlack = (l + 0.05) / 0.0545;
  return contrastWhite >= contrastBlack ? '#ffffff' : '#0b0b0b';
}
