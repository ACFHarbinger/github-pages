import { color as d3Color, interpolateLab, interpolateRgbBasis } from 'd3';

/**
 * Chart colors. Categorical series colors come from the site's CSS variables
 * `--color-chart-1` … `--color-chart-8` (defined per light/dark theme by the
 * design lane). When a variable is missing the validated fallback palette
 * below is used, so the kit renders correctly before and after integration.
 *
 * The fallback palettes passed the six-checks validator (lightness band,
 * chroma floor, adjacent CVD ΔE ≥ 8, normal-vision ΔE ≥ 15) in both modes:
 * light on #ffffff, dark on #000000 and #0f172a. Four light slots sit below
 * 3:1 contrast on white, so every chart ships a table view and series
 * symbols (relief channel); color never carries meaning alone.
 *
 * Optional chrome variables (fallbacks below): `--color-chart-surface`,
 * `--color-chart-text`, `--color-chart-text-muted`, `--color-chart-grid`,
 * `--color-chart-axis`.
 */

export type ColorMode = 'light' | 'dark';

export const CHART_SLOT_COUNT = 8;

export const FALLBACK_CATEGORICAL: Readonly<Record<ColorMode, readonly string[]>> = {
  light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
  dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
};

export interface ChartChrome {
  /** Background behind marks; used for the 2px gap/ring spacers. */
  surface: string;
  /** Primary ink: titles, tooltip values, median lines. */
  text: string;
  /** Secondary ink: axis ticks, legend labels, captions. */
  textMuted: string;
  /** Hairline gridlines. */
  grid: string;
  /** Baseline / axis domain lines. */
  axis: string;
  /** De-emphasis / "Other" fill. */
  muted: string;
}

export const FALLBACK_CHROME: Readonly<Record<ColorMode, ChartChrome>> = {
  light: { surface: '#ffffff', text: '#0f172a', textMuted: '#475569', grid: '#e2e8f0', axis: '#94a3b8', muted: '#94a3b8' },
  dark: { surface: '#000000', text: '#f1f5f9', textMuted: '#94a3b8', grid: '#1e293b', axis: '#475569', muted: '#64748b' },
};

/** Sequential (one hue, light → dark on light surfaces; anchor flips in dark). */
const SEQUENTIAL: Readonly<Record<ColorMode, readonly string[]>> = {
  light: ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'],
  dark: ['#0e3d7e', '#1757ac', '#2370cd', '#338ced', '#6aabf1', '#9dc8f7', '#cce3fd'],
};

/** Diverging: red (negative) ↔ neutral gray ↔ blue (positive); equal lightness arms. */
const DIVERGING: Readonly<Record<ColorMode, { negative: string; midpoint: string; positive: string }>> = {
  light: { negative: '#b8312f', midpoint: '#efefef', positive: '#1b64be' },
  dark: { negative: '#eb6263', midpoint: '#383838', positive: '#338ced' },
};

export interface ChartTheme extends ChartChrome {
  mode: ColorMode;
  /** Exactly 8 categorical colors, slot order fixed. */
  categorical: readonly string[];
  sequential: readonly string[];
  diverging: { negative: string; midpoint: string; positive: string };
}

/**
 * Normalizes a CSS custom-property value into a usable color string.
 * Accepts hex, rgb()/hsl()/oklch()/… functions and named colors as-is, plus
 * Tailwind-style channel lists ("37 125 224" → rgb, "210 40% 50%" → hsl).
 * Returns null for empty/unknown values.
 */
export function normalizeCssColor(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value) return null;
  if (/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)) return value;
  if (/^(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color)\(/i.test(value)) return value;
  const channels = value.split(/[\s,/]+/).filter(Boolean);
  if (channels.length === 3 || channels.length === 4) {
    const [a, b, c] = channels;
    const isNum = (s: string) => /^-?\d*\.?\d+%?$/.test(s);
    if (channels.every(isNum)) {
      const alpha = channels[3] ? ` / ${channels[3]}` : '';
      if (!a.endsWith('%') && b.endsWith('%') && c.endsWith('%')) return `hsl(${a} ${b} ${c}${alpha})`;
      return `rgb(${a} ${b} ${c}${alpha})`;
    }
  }
  if (/^[a-z]+$/i.test(value)) return value;
  return null;
}

/** Reads `--color-chart-*` variables via `readVar` and fills gaps from the fallback palettes. */
export function resolveChartTheme(mode: ColorMode, readVar: (name: string) => string | null | undefined = () => null): ChartTheme {
  const fallback = FALLBACK_CATEGORICAL[mode];
  const categorical = fallback.map((fb, i) => normalizeCssColor(readVar(`--color-chart-${i + 1}`)) ?? fb);
  const chrome = FALLBACK_CHROME[mode];
  const pick = (name: string, fb: string) => normalizeCssColor(readVar(name)) ?? fb;
  return {
    mode,
    categorical,
    surface: pick('--color-chart-surface', chrome.surface),
    text: pick('--color-chart-text', chrome.text),
    textMuted: pick('--color-chart-text-muted', chrome.textMuted),
    grid: pick('--color-chart-grid', chrome.grid),
    axis: pick('--color-chart-axis', chrome.axis),
    muted: chrome.muted,
    sequential: SEQUENTIAL[mode],
    diverging: DIVERGING[mode],
  };
}

/** Light-mode fallback theme (what SSR and tests see before any CSS applies). */
export const DEFAULT_CHART_THEME: ChartTheme = resolveChartTheme('light');

/**
 * Series color by slot. Slots are assigned by an entity's position in the
 * ORIGINAL series list (never by its rank among visible series) so filtering
 * never repaints survivors. Slots past 8 get the muted "Other" color; fold
 * long tails into an "Other" series instead of relying on this.
 */
export function seriesColor(theme: ChartTheme, slot: number): string {
  return slot >= 0 && slot < theme.categorical.length ? theme.categorical[slot] : theme.muted;
}

/** Sequential interpolator t ∈ [0, 1] → color (low → high magnitude). */
export function sequentialInterpolator(theme: ChartTheme): (t: number) => string {
  const ramp = interpolateRgbBasis(theme.sequential as string[]);
  return (t) => ramp(clamp01(t));
}

/** Diverging interpolator t ∈ [0, 1] (0.5 = midpoint) → color. */
export function divergingInterpolator(theme: ChartTheme): (t: number) => string {
  const { negative, midpoint, positive } = theme.diverging;
  const low = interpolateLab(negative, midpoint);
  const high = interpolateLab(midpoint, positive);
  return (t) => {
    const u = clamp01(t);
    return u < 0.5 ? low(u * 2) : high((u - 0.5) * 2);
  };
}

function clamp01(t: number): number {
  return Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0.5;
}

function relativeLuminance(fill: string): number | null {
  const c = d3Color(fill)?.rgb();
  if (!c) return null;
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
}

/** WCAG contrast ratio between two colors (null if either can't be parsed). */
export function contrastRatio(a: string, b: string): number | null {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  if (la === null || lb === null) return null;
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** White or near-black, whichever reads better on `fill` (labels inside cells/bars). */
export function readableTextOn(fill: string): '#ffffff' | '#0b0b0b' {
  const white = contrastRatio('#ffffff', fill) ?? 21;
  const black = contrastRatio('#0b0b0b', fill) ?? 1;
  return white >= black ? '#ffffff' : '#0b0b0b';
}
