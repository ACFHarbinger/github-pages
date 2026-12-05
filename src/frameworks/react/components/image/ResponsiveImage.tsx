import { withBasePath } from '@/src/utils/basePath';
import type { MediaImage, MediaVariant } from '@/src/media/types';

/** `src` fallback for browsers that ignore srcset: a width near 960px. */
export function fallbackVariant(variants: readonly MediaVariant[]): MediaVariant {
  const target = 960;
  return variants.reduce((best, item) => (Math.abs(item.width - target) < Math.abs(best.width - target) ? item : best));
}

export interface ResponsiveImageProps {
  image: MediaImage;
  /** Overrides the catalog alt. Pass an empty string when adjacent text names the image. */
  alt?: string;
  className?: string;
  sizes?: string;
  /**
   * Load immediately. The default is lazy, which defers the request until the
   * image is near the viewport. The markup is still a plain `<img>`, so the
   * picture is in the static HTML with or without JavaScript.
   */
  priority?: boolean;
  width?: number;
  height?: number;
}

/**
 * Responsive derivative of a licensed original. The original is not exported;
 * `srcset` lists the prebuilt widths and the `src` is one of those files.
 */
export default function ResponsiveImage({
  image,
  alt,
  className,
  sizes = '(min-width: 42rem) 42rem, 100vw',
  priority = false,
  width,
  height,
}: ResponsiveImageProps) {
  const fallback = fallbackVariant(image.variants);
  const largest = image.variants.reduce((best, item) => (item.width > best.width ? item : best));
  const srcSet = image.variants.map((variant) => `${withBasePath(variant.src)} ${variant.width}w`).join(', ');
  return (
    // Static export has no image optimizer. Derivatives are built ahead of time.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={withBasePath(fallback.src)}
      srcSet={srcSet}
      sizes={sizes}
      width={width ?? largest.width}
      height={height ?? largest.height}
      alt={alt ?? image.alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      className={className}
    />
  );
}
