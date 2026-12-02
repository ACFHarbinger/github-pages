/** Number formatting for readouts, axes and tables. Non-finite values read as words, not "NaN". */

export function formatNumber(value: number, significant = 3): string {
  if (Number.isNaN(value)) return 'n/a';
  if (value === Infinity) return '∞';
  if (value === -Infinity) return '−∞';
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e5 || abs < 1e-3) return value.toExponential(Math.max(0, significant - 1)).replace(/-/g, '−');
  return Number(value.toPrecision(significant)).toLocaleString('en-US', { maximumFractionDigits: 6 }).replace(/-/g, '−');
}

export function formatFixed(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return formatNumber(value);
  return value.toFixed(digits).replace(/-/g, '−');
}

/** `0.1234` -> `12.3%`. */
export function formatPercent(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return formatNumber(value);
  return `${(value * 100).toFixed(digits)}%`;
}

/** Signed value with an explicit + for positives (for deltas). */
export function formatSigned(value: number, significant = 3): string {
  const text = formatNumber(value, significant);
  return value > 0 ? `+${text}` : text;
}

/** Integer with thousands separators. */
export function formatInt(value: number): string {
  if (!Number.isFinite(value)) return formatNumber(value);
  return Math.round(value).toLocaleString('en-US');
}
