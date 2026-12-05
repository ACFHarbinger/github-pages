import React from 'react';
import { symbol, symbolCircle, symbolCross, symbolDiamond, symbolSquare, symbolStar, symbolTriangle, symbolWye } from 'd3';
import type { SymbolType } from 'd3';

/**
 * Marker shapes paired with categorical slots, so series identity never
 * depends on color alone (slot i always gets SERIES_SYMBOLS[i]).
 */
export type SymbolName = 'circle' | 'square' | 'triangle' | 'diamond' | 'cross' | 'star' | 'wye' | 'triangle-down';

export const SERIES_SYMBOLS: readonly SymbolName[] = ['circle', 'square', 'triangle', 'diamond', 'cross', 'star', 'wye', 'triangle-down'];

const TYPES: Record<SymbolName, SymbolType> = {
  circle: symbolCircle,
  square: symbolSquare,
  triangle: symbolTriangle,
  diamond: symbolDiamond,
  cross: symbolCross,
  star: symbolStar,
  wye: symbolWye,
  'triangle-down': symbolTriangle,
};

export function symbolForSlot(slot: number): SymbolName {
  return SERIES_SYMBOLS[((slot % SERIES_SYMBOLS.length) + SERIES_SYMBOLS.length) % SERIES_SYMBOLS.length];
}

/** Path data for a marker of roughly `size` px across, centred on the origin. */
export function symbolPath(name: SymbolName, size: number): string {
  // d3 sizes symbols by area; scale so every shape has similar visual weight.
  const area = size * size * (name === 'circle' ? 0.785 : name === 'cross' || name === 'star' || name === 'wye' ? 0.6 : 0.7);
  return symbol(TYPES[name], area)() ?? '';
}

export interface SeriesSymbolProps {
  name: SymbolName;
  x: number;
  y: number;
  /** Approximate diameter in px (≥ 8 for data markers). */
  size?: number;
  fill: string;
  /** Ring color (use the chart surface for the 2px separating ring). */
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  className?: string;
}

/** A positioned marker. Decorative: the chart's table/tooltip carry its meaning. */
export function SeriesSymbol({ name, x, y, size = 8, fill, stroke, strokeWidth = 0, opacity, className }: SeriesSymbolProps) {
  const rotate = name === 'triangle-down' ? ' rotate(180)' : '';
  return (
    <path
      d={symbolPath(name, size)}
      transform={`translate(${x},${y})${rotate}`}
      fill={fill}
      stroke={stroke}
      strokeWidth={stroke ? strokeWidth : undefined}
      paintOrder="stroke"
      opacity={opacity}
      className={className}
    />
  );
}
