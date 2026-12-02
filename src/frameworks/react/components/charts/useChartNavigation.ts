'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import type { KeyboardEvent } from 'react';

export type ActivationSource = 'pointer' | 'keyboard';

/** Stable ids for the parts of one chart (title, summary, keyboard hint, table). */
export function useChartIds(prefix?: string) {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const base = prefix ? `${prefix}-${reactId}` : `chart-${reactId}`;
  return {
    base,
    title: `${base}-title`,
    summary: `${base}-summary`,
    hint: `${base}-hint`,
    table: `${base}-table`,
    clip: `${base}-clip`,
  };
}

export interface ListNavigation {
  activeIndex: number | null;
  source: ActivationSource | null;
  setActive: (index: number | null, source: ActivationSource) => void;
  clear: () => void;
  onKeyDown: (event: KeyboardEvent<Element>) => void;
  onBlur: () => void;
}

/**
 * Roving "virtual focus" over `count` marks inside one focusable SVG: the
 * chart is a single tab stop; arrows step through marks, Home/End jump,
 * PageUp/PageDown move by 10, Enter/Space call `onSelect`, Escape clears.
 */
export function useListNavigation(count: number, options: { onSelect?: (index: number) => void } = {}): ListNavigation {
  const [state, setState] = useState<{ index: number | null; source: ActivationSource | null }>({ index: null, source: null });
  const { onSelect } = options;

  useEffect(() => {
    // Keep the active index valid when the data changes size.
    setState((s) => (s.index !== null && s.index >= count ? { index: count > 0 ? count - 1 : null, source: s.source } : s));
  }, [count]);

  const setActive = useCallback((index: number | null, source: ActivationSource) => setState({ index, source }), []);
  const clear = useCallback(() => setState({ index: null, source: null }), []);

  const onKeyDown = useCallback(
    (event: KeyboardEvent<Element>) => {
      if (count === 0) return;
      const current = state.index;
      let next: number | null = current;
      switch (event.key) {
        case 'ArrowRight':
        case 'ArrowDown':
          next = current === null ? 0 : Math.min(count - 1, current + 1);
          break;
        case 'ArrowLeft':
        case 'ArrowUp':
          next = current === null ? 0 : Math.max(0, current - 1);
          break;
        case 'Home':
          next = 0;
          break;
        case 'End':
          next = count - 1;
          break;
        case 'PageDown':
          next = current === null ? 0 : Math.min(count - 1, current + 10);
          break;
        case 'PageUp':
          next = current === null ? 0 : Math.max(0, current - 10);
          break;
        case 'Escape':
          if (current === null) return;
          event.preventDefault();
          clear();
          return;
        case 'Enter':
        case ' ':
          if (current !== null && onSelect) {
            event.preventDefault();
            onSelect(current);
          }
          return;
        default:
          return;
      }
      event.preventDefault();
      setState({ index: next, source: 'keyboard' });
    },
    [count, state.index, clear, onSelect],
  );

  return { activeIndex: state.index, source: state.source, setActive, clear, onKeyDown, onBlur: clear };
}

export interface GridCell {
  row: number;
  col: number;
}

export interface GridNavigation {
  active: GridCell | null;
  source: ActivationSource | null;
  setActive: (cell: GridCell | null, source: ActivationSource) => void;
  clear: () => void;
  onKeyDown: (event: KeyboardEvent<Element>) => void;
  onBlur: () => void;
}

/** 2D variant for heatmaps and matrices: arrows move by row/column, Home/End along the row. */
export function useGridNavigation(rows: number, cols: number): GridNavigation {
  const [state, setState] = useState<{ cell: GridCell | null; source: ActivationSource | null }>({ cell: null, source: null });

  useEffect(() => {
    setState((s) =>
      s.cell && (s.cell.row >= rows || s.cell.col >= cols)
        ? { cell: rows > 0 && cols > 0 ? { row: Math.min(s.cell.row, rows - 1), col: Math.min(s.cell.col, cols - 1) } : null, source: s.source }
        : s,
    );
  }, [rows, cols]);

  const setActive = useCallback((cell: GridCell | null, source: ActivationSource) => setState({ cell, source }), []);
  const clear = useCallback(() => setState({ cell: null, source: null }), []);

  const onKeyDown = useCallback(
    (event: KeyboardEvent<Element>) => {
      if (rows === 0 || cols === 0) return;
      const cur = state.cell;
      let next: GridCell;
      if (!cur) {
        if (!['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
        next = { row: 0, col: 0 };
      } else {
        switch (event.key) {
          case 'ArrowRight':
            next = { row: cur.row, col: Math.min(cols - 1, cur.col + 1) };
            break;
          case 'ArrowLeft':
            next = { row: cur.row, col: Math.max(0, cur.col - 1) };
            break;
          case 'ArrowDown':
            next = { row: Math.min(rows - 1, cur.row + 1), col: cur.col };
            break;
          case 'ArrowUp':
            next = { row: Math.max(0, cur.row - 1), col: cur.col };
            break;
          case 'Home':
            next = { row: cur.row, col: 0 };
            break;
          case 'End':
            next = { row: cur.row, col: cols - 1 };
            break;
          case 'Escape':
            event.preventDefault();
            clear();
            return;
          default:
            return;
        }
      }
      event.preventDefault();
      setState({ cell: next, source: 'keyboard' });
    },
    [rows, cols, state.cell, clear],
  );

  return { active: state.cell, source: state.source, setActive, clear, onKeyDown, onBlur: clear };
}
