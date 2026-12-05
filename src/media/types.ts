/** How an original is allowed to be treated. Neither value may be recompressed in place. */
export type MediaLicense = 'owned' | 'third-party';

export interface MediaVariant {
  width: number;
  height: number;
  /** Site-relative path under `public/`, without the GitHub Pages basePath. */
  src: string;
  bytes: number;
}

/** A responsive image whose licensed original is not part of the static export. */
export interface MediaImage {
  id: string;
  alt: string;
  license: MediaLicense;
  width: number;
  height: number;
  variants: MediaVariant[];
}
