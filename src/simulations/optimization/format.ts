/** Number helpers shared by the optimization solvers and their UIs. */

/** Default absolute tolerance for pivoting and feasibility checks. */
export const EPS = 1e-9;

/** True when |a - b| <= tol * max(1, |a|, |b|). */
export function approxEqual(a: number, b: number, tol = 1e-7): boolean {
  if (a === b) return true;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
}

/** Snap values within `tol` of zero (and -0) to 0. */
export function cleanZero(value: number, tol = 1e-12): number {
  return Math.abs(value) <= tol ? 0 : value;
}

/**
 * Short decimal for display: at most `maxDecimals` digits, trailing zeros
 * removed, no `-0`. Infinities render as `∞` / `−∞`, NaN as `—`.
 */
export function formatNumber(value: number, maxDecimals = 3): string {
  if (Number.isNaN(value)) return '—';
  if (value === Infinity) return '∞';
  if (value === -Infinity) return '−∞';
  const factor = 10 ** maxDecimals;
  const rounded = Math.round(value * factor) / factor;
  if (Object.is(rounded, -0) || rounded === 0) return '0';
  return String(Number(rounded.toFixed(maxDecimals)));
}

/**
 * Best rational approximation with denominator <= `maxDenominator`
 * (continued fractions). Returns null when none is within `tol`.
 */
export function toFraction(
  value: number,
  maxDenominator = 1000,
  tol = 1e-9,
): { numerator: number; denominator: number } | null {
  if (!Number.isFinite(value)) return null;
  const sign = value < 0 ? -1 : 1;
  const x = Math.abs(value);
  let h0 = 0;
  let h1 = 1;
  let k0 = 1;
  let k1 = 0;
  let rest = x;
  for (let i = 0; i < 64; i += 1) {
    const a = Math.floor(rest);
    const h2 = a * h1 + h0;
    const k2 = a * k1 + k0;
    if (k2 > maxDenominator) break;
    h0 = h1;
    h1 = h2;
    k0 = k1;
    k1 = k2;
    if (Math.abs(x - h1 / k1) <= tol * Math.max(1, x)) {
      return { numerator: sign * h1, denominator: k1 };
    }
    const frac = rest - a;
    if (frac < 1e-15) break;
    rest = 1 / frac;
  }
  if (k1 > 0 && Math.abs(x - h1 / k1) <= tol * Math.max(1, x)) {
    return { numerator: sign * h1, denominator: k1 };
  }
  return null;
}

/**
 * Exact-looking display for tableau entries: `3`, `-1/3`, `7/2`; falls back to
 * `formatNumber` when no small fraction matches.
 */
export function formatFraction(value: number, maxDenominator = 100, maxDecimals = 3): string {
  const clean = cleanZero(value, 1e-10);
  const fraction = toFraction(clean, maxDenominator);
  if (!fraction) return formatNumber(clean, maxDecimals);
  if (fraction.numerator === 0) return '0';
  if (fraction.denominator === 1) return String(fraction.numerator);
  return `${fraction.numerator}/${fraction.denominator}`;
}
