// Planning rules for responsive image derivatives.
//
// Licensed originals are inputs only. This module never writes a file; the
// CLI does, and only after `assertSafeDerivative` accepts the destination.

import path from 'node:path';

/** Directory, relative to the repo root, that is allowed to receive derivatives. */
export const DERIVATIVES_DIR = path.join('public', 'media', 'derivatives');

/**
 * Refuse to write a derivative anywhere that could replace a licensed original.
 * `source` and `dest` are repo-relative or absolute paths.
 */
export function assertSafeDerivative(source, dest, derivativesDir = DERIVATIVES_DIR) {
  const src = path.resolve(source);
  const out = path.resolve(dest);
  const root = path.resolve(derivativesDir);
  if (src === out) {
    throw new Error(`Refusing to overwrite a licensed original (${src}). Emit a derivative and keep the original.`);
  }
  const relative = path.relative(root, out);
  if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Derivative ${out} must be created under ${root}, never beside or on top of the original.`);
  }
  const sourceRelative = path.relative(root, src);
  if (sourceRelative === '' || (!sourceRelative.startsWith('..') && !path.isAbsolute(sourceRelative))) {
    throw new Error(`Refusing to treat ${src} as a source; files under ${root} are derivatives, not originals.`);
  }
}

/**
 * Widths to encode. Never upscales. When every requested width is larger than
 * the original, one derivative is emitted at the original width.
 */
export function widthsFor(originalWidth, requested) {
  const unique = [...new Set(requested.filter((width) => Number.isInteger(width) && width > 0))].sort((a, b) => a - b);
  if (!unique.length) throw new Error('At least one positive width is required.');
  if (!Number.isInteger(originalWidth) || originalWidth <= 0) throw new Error(`Invalid original width ${originalWidth}.`);
  const smaller = unique.filter((width) => width < originalWidth);
  return smaller.length ? smaller : [originalWidth];
}

/** Public URL path (no basePath) for one derivative. */
export function derivativePublicPath(id, width) {
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`Image id ${JSON.stringify(id)} must be lowercase letters, numbers, and hyphens.`);
  return `/media/derivatives/${id}/${width}.webp`;
}

/** Repo-relative file for that public path. */
export function derivativeFile(id, width) {
  return path.join(DERIVATIVES_DIR, id, `${width}.webp`);
}

/**
 * The `src` fallback for browsers that ignore `srcset`. Prefer a width near
 * 960px so the fallback is neither the tiny nor the largest file.
 */
export function selectFallback(variants) {
  if (!variants.length) throw new Error('An image needs at least one derivative.');
  const target = 960;
  return variants.reduce((best, item) => (Math.abs(item.width - target) < Math.abs(best.width - target) ? item : best));
}

/** Sum of derivative bytes versus the untouched original. */
export function derivativeSavings(images) {
  return images.reduce(
    (totals, image) => {
      totals.originalBytes += image.sourceBytes;
      totals.derivativeBytes += image.variants.reduce((sum, variant) => sum + variant.bytes, 0);
      totals.images += 1;
      return totals;
    },
    { images: 0, originalBytes: 0, derivativeBytes: 0 },
  );
}
