/**
 * Canvas helpers for dense value grids (decision boundaries, feature maps,
 * images). Pure drawing: pass the context from `CanvasLayer`.
 */
import type { ColorFn } from './colorScales';

export interface GridRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Fill `rect` with one cell per value. Cells are snapped to whole pixels so
 * neighbours don't leave hairline seams. `gap` (px) leaves surface between cells.
 */
export function drawGrid(
  ctx: CanvasRenderingContext2D,
  values: readonly (readonly number[])[],
  color: ColorFn,
  rect: GridRect,
  gap = 0,
): void {
  const rows = values.length;
  const cols = rows > 0 ? values[0].length : 0;
  if (rows === 0 || cols === 0) return;
  const cw = rect.width / cols;
  const ch = rect.height / rows;
  for (let r = 0; r < rows; r += 1) {
    const y0 = Math.round(rect.y + r * ch);
    const y1 = Math.round(rect.y + (r + 1) * ch);
    for (let c = 0; c < cols; c += 1) {
      const x0 = Math.round(rect.x + c * cw);
      const x1 = Math.round(rect.x + (c + 1) * cw);
      ctx.fillStyle = color(values[r][c]);
      ctx.fillRect(x0 + gap / 2, y0 + gap / 2, Math.max(0, x1 - x0 - gap), Math.max(0, y1 - y0 - gap));
    }
  }
}

/**
 * Sample `fn(x, y)` on a `resolution x resolution` grid over a data-space
 * window, row 0 at the top (max y), ready for `drawGrid` or `Heatmap`.
 */
export function sampleField(
  fn: (x: number, y: number) => number,
  xDomain: readonly [number, number],
  yDomain: readonly [number, number],
  resolution: number,
): number[][] {
  const n = Math.max(2, Math.floor(resolution));
  const out: number[][] = [];
  for (let r = 0; r < n; r += 1) {
    const y = yDomain[1] - ((r + 0.5) / n) * (yDomain[1] - yDomain[0]);
    const row: number[] = [];
    for (let c = 0; c < n; c += 1) {
      const x = xDomain[0] + ((c + 0.5) / n) * (xDomain[1] - xDomain[0]);
      row.push(fn(x, y));
    }
    out.push(row);
  }
  return out;
}
