'use client';

/**
 * LIGHT: the 2D glyph for each theme (circle, square, diamond, triangle), the
 * same shape language as the 3D scene (sphere, cube, octahedron, tetrahedron).
 */

import type { EmbeddingTheme } from '../../../../../simulations/three/embeddingCorpus';
import type { ScenePalette } from '../shared/palette';

export type ThemeKey = EmbeddingTheme | 'shared';

export function themeFill(theme: ThemeKey, palette: ScenePalette): string {
  if (theme === 'kitchen') return palette.series[0];
  if (theme === 'weather') return palette.series[1];
  if (theme === 'sea') return palette.series[2];
  return palette.neutral;
}

/** SVG path of the theme glyph centred on (x, y) with half-size r. */
export function glyphPath(theme: ThemeKey, x: number, y: number, r: number): string {
  switch (theme) {
    case 'weather':
      return `M${x - r} ${y - r}h${2 * r}v${2 * r}h${-2 * r}z`;
    case 'sea':
      return `M${x} ${y - r * 1.25}L${x + r * 1.25} ${y}L${x} ${y + r * 1.25}L${x - r * 1.25} ${y}z`;
    case 'shared':
      return `M${x} ${y - r * 1.2}L${x + r * 1.1} ${y + r * 0.8}L${x - r * 1.1} ${y + r * 0.8}z`;
    case 'kitchen':
    default:
      return `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  }
}

export function EmbeddingGlyph({ theme, palette, size = 12 }: { theme: ThemeKey; palette: ScenePalette; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" className="inline-block shrink-0">
      <path d={glyphPath(theme, 6, 6, 4.2)} fill={themeFill(theme, palette)} />
    </svg>
  );
}
