'use client';

import React, { useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { useChartTheme } from '../useChartTheme';
import { useElementSize } from '../useElementSize';
import { formatNumber } from '../format';
import { readableTextOn, type ChartTheme } from '../theme';
import type { ColorFn } from './colorScales';
import ChartTooltip from './ChartTooltip';

export interface HeatCell {
  row: number;
  col: number;
}

export interface HeatmapCellInfo extends HeatCell {
  value: number;
  /** Top-left corner and side length of the cell in SVG px (use for overlays). */
  x: number;
  y: number;
  size: number;
  fill: string;
}

export interface HeatmapProps {
  /** Accessible name. */
  title: string;
  /** Row-major values; every row must have the same length. */
  values: readonly (readonly number[])[];
  /** Value -> fill, e.g. from `sequentialColor` / `divergingColor`. */
  color: ColorFn;
  rowLabels?: readonly string[];
  colLabels?: readonly string[];
  /** Names for the two axes, used in descriptions ("Query", "Key"). */
  rowTitle?: string;
  colTitle?: string;
  maxCellSize?: number;
  minCellSize?: number;
  /** Print values inside cells that are large enough. */
  showValues?: boolean;
  formatValue?: (value: number) => string;
  /** Controlled active cell. Omit for internal state. */
  activeCell?: HeatCell | null;
  onActiveCellChange?: (cell: HeatCell | null) => void;
  /** Enter / Space / click on a cell (e.g. toggle a wall in a gridworld). Makes the heatmap interactive. */
  onCellActivate?: (cell: HeatCell) => void;
  /** Force keyboard inspection even without handlers. */
  interactive?: boolean;
  /** Text for the active cell, read by the live readout. */
  describeCell?: (cell: HeatmapCellInfo) => string;
  /** Extra SVG per cell (arrows, agents, walls), drawn above the fills. */
  renderCellOverlay?: (cell: HeatmapCellInfo) => ReactNode;
  /** Text for the readout when no cell is active. */
  hint?: string;
  theme?: ChartTheme;
}

function estimateTextWidth(text: string, fontSize = 11): number {
  return text.length * fontSize * 0.6;
}

/**
 * SVG heatmap for small matrices (attention maps, kernels, value tables,
 * gridworlds). Interactive heatmaps are one tab stop: arrow keys move the
 * active cell, Home/End jump within the row, Enter/Space activate, Escape
 * clears; a polite readout under the grid describes the active cell.
 * For grids larger than ~40x40, draw with `CanvasLayer` + `drawGrid` instead.
 */
export default function Heatmap({
  title,
  values,
  color,
  rowLabels,
  colLabels,
  rowTitle,
  colTitle,
  maxCellSize = 44,
  minCellSize = 6,
  showValues = false,
  formatValue = (v) => formatNumber(v),
  activeCell,
  onActiveCellChange,
  onCellActivate,
  interactive: interactiveProp,
  describeCell,
  renderCellOverlay,
  hint = 'Focus the grid and use the arrow keys to inspect cells.',
  theme: themeProp,
}: HeatmapProps) {
  const hookTheme = useChartTheme();
  const theme = themeProp ?? hookTheme;
  const uid = useId();
  const hintId = `${uid}-hint`;
  const containerRef = useRef<HTMLDivElement>(null);
  const { width } = useElementSize(containerRef, { width: 360, height: 240 });
  const [innerActive, setInnerActive] = useState<HeatCell | null>(null);
  const [hover, setHover] = useState<HeatCell | null>(null);
  const [focused, setFocused] = useState(false);

  const rows = values.length;
  const cols = rows > 0 ? values[0].length : 0;
  const interactive = interactiveProp ?? Boolean(onCellActivate || onActiveCellChange);
  const active = activeCell !== undefined ? activeCell : innerActive;
  const setActive = (cell: HeatCell | null) => {
    if (activeCell === undefined) setInnerActive(cell);
    onActiveCellChange?.(cell);
  };

  if (rows === 0 || cols === 0) {
    return (
      <p role="img" aria-label={`${title}: no data`} className="text-sm text-slate-500 dark:text-slate-400">
        No data to show.
      </p>
    );
  }

  const rowLabelWidth = rowLabels ? Math.min(120, Math.max(...rowLabels.map((l) => estimateTextWidth(l))) + 10) : 0;
  const cell = Math.max(minCellSize, Math.min(maxCellSize, Math.floor((width - rowLabelWidth - 4) / cols)));
  const longestCol = colLabels ? Math.max(...colLabels.map((l) => estimateTextWidth(l))) : 0;
  const rotateCols = Boolean(colLabels) && longestCol > cell - 4;
  const colLabelHeight = colLabels ? (rotateCols ? Math.min(80, longestCol * 0.82 + 10) : 18) : 0;
  const gap = cell >= 16 ? 2 : cell >= 8 ? 1 : 0;
  const svgWidth = rowLabelWidth + cols * cell;
  const svgHeight = colLabelHeight + rows * cell;

  const info = (r: number, c: number): HeatmapCellInfo => {
    const value = values[r][c];
    return { row: r, col: c, value, x: rowLabelWidth + c * cell, y: colLabelHeight + r * cell, size: cell, fill: color(value) };
  };
  const rowName = (r: number) => rowLabels?.[r] ?? String(r + 1);
  const colName = (c: number) => colLabels?.[c] ?? String(c + 1);
  const describe =
    describeCell ??
    ((cellInfo: HeatmapCellInfo) =>
      `${rowTitle ?? 'Row'} ${rowName(cellInfo.row)}, ${colTitle ?? 'column'} ${colName(cellInfo.col)}: ${formatValue(cellInfo.value)}`);

  const cellFromPointer = (event: PointerEvent<SVGSVGElement>): HeatCell | null => {
    const rect = event.currentTarget.getBoundingClientRect();
    const c = Math.floor((event.clientX - rect.left - rowLabelWidth) / cell);
    const r = Math.floor((event.clientY - rect.top - colLabelHeight) / cell);
    return r >= 0 && r < rows && c >= 0 && c < cols ? { row: r, col: c } : null;
  };

  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    const cur = active ?? { row: 0, col: 0 };
    let next: HeatCell | null | undefined;
    switch (event.key) {
      case 'ArrowUp':
        next = active ? { row: Math.max(0, cur.row - 1), col: cur.col } : cur;
        break;
      case 'ArrowDown':
        next = active ? { row: Math.min(rows - 1, cur.row + 1), col: cur.col } : cur;
        break;
      case 'ArrowLeft':
        next = active ? { row: cur.row, col: Math.max(0, cur.col - 1) } : cur;
        break;
      case 'ArrowRight':
        next = active ? { row: cur.row, col: Math.min(cols - 1, cur.col + 1) } : cur;
        break;
      case 'Home':
        next = { row: cur.row, col: 0 };
        break;
      case 'End':
        next = { row: cur.row, col: cols - 1 };
        break;
      case 'Escape':
        next = null;
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (active) onCellActivate?.(active);
        else setActive(cur);
        return;
      default:
        return;
    }
    event.preventDefault();
    setActive(next);
  };

  const tooltipCell = hover ?? (focused ? active : null);
  const tip = tooltipCell ? info(tooltipCell.row, tooltipCell.col) : null;
  const textSize = Math.min(12, cell * 0.32);

  return (
    <div ref={containerRef} className="flex w-full flex-col gap-1.5">
      <div className="relative max-w-full overflow-x-auto">
        <svg
          width={svgWidth}
          height={svgHeight}
          className="block"
          role={interactive ? 'group' : 'img'}
          aria-roledescription={interactive ? 'heatmap' : undefined}
          aria-label={title}
          aria-describedby={interactive ? hintId : undefined}
          tabIndex={interactive ? 0 : undefined}
          onKeyDown={interactive ? onKeyDown : undefined}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onPointerMove={(e) => setHover(cellFromPointer(e))}
          onPointerLeave={() => setHover(null)}
          onClick={
            interactive
              ? (e) => {
                  const hit = cellFromPointer(e as unknown as PointerEvent<SVGSVGElement>);
                  if (!hit) return;
                  setActive(hit);
                  onCellActivate?.(hit);
                }
              : undefined
          }
        >
          <g aria-hidden="true">
            {colLabels
              ? colLabels.map((label, c) => {
                  const cx = rowLabelWidth + c * cell + cell / 2;
                  return rotateCols ? (
                    <text
                      key={`c${c}`}
                      transform={`translate(${cx},${colLabelHeight - 4}) rotate(-55)`}
                      fill={theme.ink.secondary}
                      style={{ fontSize: 11 }}
                    >
                      {label}
                    </text>
                  ) : (
                    <text key={`c${c}`} x={cx} y={colLabelHeight - 5} textAnchor="middle" fill={theme.ink.secondary} style={{ fontSize: 11 }}>
                      {label}
                    </text>
                  );
                })
              : null}
            {rowLabels
              ? rowLabels.map((label, r) => (
                  <text
                    key={`r${r}`}
                    x={rowLabelWidth - 6}
                    y={colLabelHeight + r * cell + cell / 2}
                    dy="0.32em"
                    textAnchor="end"
                    fill={theme.ink.secondary}
                    style={{ fontSize: 11 }}
                  >
                    {label}
                  </text>
                ))
              : null}
            {values.map((row, r) =>
              row.map((value, c) => {
                const ci = info(r, c);
                return (
                  <g key={`${r}-${c}`}>
                    <rect
                      x={ci.x + gap / 2}
                      y={ci.y + gap / 2}
                      width={cell - gap}
                      height={cell - gap}
                      rx={cell >= 16 ? 2 : 0}
                      fill={ci.fill}
                      data-cell={`${r},${c}`}
                    />
                    {showValues && cell >= 24 ? (
                      <text
                        x={ci.x + cell / 2}
                        y={ci.y + cell / 2}
                        dy="0.35em"
                        textAnchor="middle"
                        fill={readableTextOn(ci.fill)}
                        style={{ fontSize: textSize, fontVariantNumeric: 'tabular-nums' }}
                      >
                        {formatValue(value)}
                      </text>
                    ) : null}
                  </g>
                );
              }),
            )}
            {renderCellOverlay ? values.map((row, r) => row.map((_, c) => <g key={`o${r}-${c}`}>{renderCellOverlay(info(r, c))}</g>)) : null}
            {hover ? (
              <rect
                x={rowLabelWidth + hover.col * cell + 0.5}
                y={colLabelHeight + hover.row * cell + 0.5}
                width={cell - 1}
                height={cell - 1}
                fill="none"
                stroke={theme.ink.primary}
                strokeOpacity={0.5}
                strokeWidth={1}
              />
            ) : null}
            {active ? (
              <rect
                x={rowLabelWidth + active.col * cell + 1}
                y={colLabelHeight + active.row * cell + 1}
                width={cell - 2}
                height={cell - 2}
                fill="none"
                stroke={theme.ink.focus}
                strokeWidth={2}
                data-active-cell={`${active.row},${active.col}`}
              />
            ) : null}
          </g>
        </svg>
        {tip ? (
          <ChartTooltip
            x={tip.x + tip.size}
            y={tip.y + tip.size / 2}
            side={tip.x + tip.size > svgWidth * 0.6 ? 'left' : 'right'}
            rows={[{ id: 'v', value: formatValue(tip.value), label: `${rowName(tip.row)}, ${colName(tip.col)}` }]}
          />
        ) : null}
      </div>
      {rowTitle || colTitle ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {[rowTitle ? `Rows: ${rowTitle}` : null, colTitle ? `columns: ${colTitle}` : null].filter(Boolean).join(', ')}
        </p>
      ) : null}
      {interactive ? (
        <p id={hintId} aria-live="polite" className="min-h-[1.25rem] text-xs text-slate-600 dark:text-slate-300">
          {active ? describe(info(active.row, active.col)) : hint}
        </p>
      ) : null}
    </div>
  );
}
