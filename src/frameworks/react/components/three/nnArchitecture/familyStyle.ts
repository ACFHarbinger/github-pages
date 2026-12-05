/**
 * How each layer family is drawn in the architecture scene and its legend.
 * Colour plus fill style, so colour is never the only cue: learned weights
 * solid, attention solid with an outline, residual/normalization and
 * parameter-free layers translucent, the input as an outline only.
 * LIGHT: plain data.
 */

import type { LayerFamily } from '../../../../../simulations/three/architectures';
import type { ScenePalette } from '../shared/palette';

export interface FamilyStyle {
  color: string;
  opacity: number;
  outline: boolean;
  /** Fill style in words (legend and screen-reader description). */
  fill: string;
}

export const FAMILY_ORDER: readonly LayerFamily[] = ['input', 'weights', 'attention', 'norm', 'reshape'];

export function familyStyle(family: LayerFamily, palette: ScenePalette): FamilyStyle {
  switch (family) {
    case 'weights':
      return { color: palette.series[0], opacity: 1, outline: false, fill: 'solid' };
    case 'attention':
      return { color: palette.series[1], opacity: 1, outline: true, fill: 'solid, outlined' };
    case 'norm':
      return { color: palette.series[2], opacity: 0.45, outline: true, fill: 'translucent, outlined' };
    case 'input':
      return { color: palette.neutral, opacity: 0.12, outline: true, fill: 'outline only' };
    default:
      return { color: palette.neutral, opacity: 0.4, outline: true, fill: 'translucent grey' };
  }
}
