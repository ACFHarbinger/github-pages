/**
 * Helpers for reading `DemoProps.preset` / `DemoProps.params` (strings from
 * Markdown `::demo{...}` attributes). Never throw: bad input falls back.
 */

/** The preset whose id matches `requested`, else `list[fallbackIndex]`. */
export function pickPreset<T extends { id: string }>(list: readonly T[], requested: string | undefined, fallbackIndex = 0): T {
  return list.find((item) => item.id === requested) ?? list[Math.min(Math.max(0, fallbackIndex), list.length - 1)];
}

/** Numeric param clamped to [min, max] and optionally rounded to an integer. */
export function paramNumber(
  params: Readonly<Record<string, string>> | undefined,
  key: string,
  fallback: number,
  options: { min?: number; max?: number; integer?: boolean } = {},
): number {
  const raw = params?.[key];
  const parsed = raw === undefined || raw.trim() === '' ? NaN : Number(raw);
  let value = Number.isFinite(parsed) ? parsed : fallback;
  if (options.integer) value = Math.round(value);
  if (options.min !== undefined) value = Math.max(options.min, value);
  if (options.max !== undefined) value = Math.min(options.max, value);
  return value;
}

/** Seed param: a number or any string (hashed by `createRng`). */
export function paramSeed(params: Readonly<Record<string, string>> | undefined, fallback: number | string = 1): number | string {
  const raw = params?.seed?.trim();
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : raw;
}

/** One of `allowed`, else `fallback`. */
export function paramChoice<T extends string>(params: Readonly<Record<string, string>> | undefined, key: string, allowed: readonly T[], fallback: T): T {
  const raw = params?.[key];
  return (allowed as readonly string[]).includes(raw ?? '') ? (raw as T) : fallback;
}
