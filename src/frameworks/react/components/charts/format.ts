import { format as d3Format } from 'd3';

/** Turns a number into display text. */
export type NumberFormatter = (value: number) => string;

const MISSING = '—';
const compactSi = d3Format('.3~s');
const grouped = d3Format(',');
const fixed2 = d3Format(',.2~f');
const sig3 = d3Format('.3~g');
const fixed0 = d3Format(',.0f');

function siToCompact(text: string): string {
  // d3 uses SI prefixes; readers expect K / M / B.
  return text.replace(/k$/, 'K').replace(/G$/, 'B');
}

/**
 * General-purpose value formatter: integers in full with grouping
 * (12,345), compact from 10,000 when `compact` (12.3K), two decimals for
 * |v| ≥ 1, three significant digits below 1. Non-finite → "—".
 */
export function formatNumber(value: number | null | undefined, options: { compact?: boolean } = {}): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return MISSING;
  const abs = Math.abs(value);
  if (options.compact && abs >= 10_000) return siToCompact(compactSi(value));
  if (Number.isInteger(value)) return grouped(value);
  if (abs >= 1000) return fixed0(value);
  if (abs >= 1) return fixed2(value);
  if (abs === 0) return '0';
  return sig3(value);
}

/** Percent with `digits` decimals from a fraction (0.123 → "12.3%"). */
export function formatPercent(fraction: number | null | undefined, digits = 1): string {
  if (fraction === null || fraction === undefined || !Number.isFinite(fraction)) return MISSING;
  return `${(fraction * 100).toFixed(digits)}%`;
}

/** Fixed decimals with grouping ("1,234.50" for digits = 2). */
export function formatFixed(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return MISSING;
  return d3Format(`,.${digits}f`)(value);
}

interface TickScale {
  domain(): number[];
  tickFormat?(count?: number, specifier?: string): (d: number) => string;
}

/**
 * Tick formatter for a continuous scale: d3's precision-aware formatter, with
 * compact K/M/B once the axis reaches 10,000 (one style per axis).
 */
export function axisTickFormat(scale: TickScale, count: number): NumberFormatter {
  const domain = scale.domain();
  const maxAbs = Math.max(...domain.map((d) => Math.abs(d)));
  if (maxAbs >= 10_000) return (v) => siToCompact(d3Format('~s')(v));
  if (scale.tickFormat) {
    const f = scale.tickFormat(count, ',~f');
    return (v) => f(v);
  }
  return (v) => formatNumber(v);
}

/** Rough rendered width of `text` at `fontSize` px in the UI sans (for layout without measuring). */
export function estimateTextWidth(text: string, fontSize = 11): number {
  return text.length * fontSize * 0.58;
}

/** Shortens long labels with an ellipsis (full text stays in tooltips and the table). */
export function truncateLabel(text: string, maxChars: number): string {
  return text.length > maxChars ? `${text.slice(0, Math.max(1, maxChars - 1))}…` : text;
}
