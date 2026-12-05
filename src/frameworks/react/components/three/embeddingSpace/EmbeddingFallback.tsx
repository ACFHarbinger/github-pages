'use client';

/**
 * LIGHT 2D fallback for `embedding-space-3d`: an SVG scatter of the first two
 * dimensions plus a table of every word and its nearest neighbours. No three.js.
 */

import { useMemo } from 'react';
import { THEME_LABELS } from '../../../../../simulations/three/embeddingCorpus';
import { nearestNeighbors } from '../../../../../simulations/three/embeddings';
import type { EmbeddingSpace, EmbeddingWord } from '../../../../../simulations/three/embeddings';
import { scenePalette } from '../shared/palette';
import { SceneDataTable } from '../shared/SceneDataTable';
import { sceneHintClass, scenePanelClass } from '../shared/sceneUi';
import { useIsDarkMode } from '../shared/useIsDarkMode';
import { EmbeddingGlyph, glyphPath, themeFill } from './EmbeddingGlyph';

const W = 320;
const H = 240;
const PAD = 14;

interface EmbeddingFallbackProps {
  space: EmbeddingSpace;
  selectedIndex: number | null;
  focus: ReadonlySet<number>;
  onSelect: (index: number) => void;
}

interface Row {
  word: EmbeddingWord;
  neighbors: string;
}

export function EmbeddingFallback({ space, selectedIndex, focus, onSelect }: EmbeddingFallbackProps) {
  const palette = scenePalette(useIsDarkMode());
  let maxX = 0;
  let maxY = 0;
  for (const w of space.words) {
    maxX = Math.max(maxX, Math.abs(w.position[0]));
    maxY = Math.max(maxY, Math.abs(w.position[1]));
  }
  const sx = (x: number) => W / 2 + (x / (maxX || 1)) * (W / 2 - PAD);
  const sy = (y: number) => H / 2 - (y / (maxY || 1)) * (H / 2 - PAD);
  const hasFocus = focus.size > 0;

  const rows: Row[] = useMemo(
    () =>
      space.words.map((word) => ({
        word,
        neighbors: nearestNeighbors(space, word.index, 3)
          .map((n) => `${n.word} (${n.similarity.toFixed(2)})`)
          .join(', '),
      })),
    [space],
  );

  return (
    <div className="flex flex-col gap-3" data-testid="embedding-fallback">
      <figure className={`${scenePanelClass} px-3 py-3`}>
        <figcaption className={`${sceneHintClass} mb-2`}>
          The first two of {space.dimensions} dimensions. Click a mark to select a word; the table below has the same words as text.
        </figcaption>
        {space.words.length === 0 ? (
          <p className={sceneHintClass}>No words to plot.</p>
        ) : (
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full max-w-xl" role="img" aria-label={`Scatter plot of ${space.words.length} words on the first two embedding dimensions.`}>
            <rect x={0.5} y={0.5} width={W - 1} height={H - 1} rx={8} fill="none" stroke={palette.muted} />
            {space.words.map((w) => {
              const x = sx(w.position[0]);
              const y = sy(w.position[1]);
              const selected = w.index === selectedIndex;
              const dim = hasFocus && !focus.has(w.index);
              return (
                <g key={w.index} opacity={dim ? 0.25 : 1} onClick={() => onSelect(w.index)} className="cursor-pointer">
                  <path d={glyphPath(w.theme, x, y, selected ? 5.5 : 4)} fill={themeFill(w.theme, palette)} stroke={selected ? palette.highlight : 'none'} strokeWidth={1.5} />
                  {selected || (hasFocus && focus.has(w.index)) ? (
                    <text x={x + 7} y={y + 3} fontSize={10} fill="currentColor" className="text-slate-700 dark:text-slate-200">
                      {w.word}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>
        )}
      </figure>
      <SceneDataTable<Row>
        caption="Every word with its three nearest neighbours (cosine similarity)"
        columns={[
          {
            key: 'word',
            label: 'Word',
            render: (row) => (
              <button type="button" className="font-medium text-sky-700 underline-offset-2 hover:underline dark:text-sky-300" onClick={() => onSelect(row.word.index)}>
                {row.word.word}
              </button>
            ),
          },
          {
            key: 'theme',
            label: 'Theme',
            render: (row) => (
              <span className="inline-flex items-center gap-1.5">
                <EmbeddingGlyph theme={row.word.theme} palette={palette} />
                {THEME_LABELS[row.word.theme]}
              </span>
            ),
          },
          { key: 'count', label: 'Count', numeric: true, render: (row) => row.word.count },
          { key: 'neighbors', label: 'Nearest neighbours' },
        ]}
        rows={rows}
        rowKey={(row) => String(row.word.index)}
        activeKey={selectedIndex === null ? null : String(selectedIndex)}
        emptyText="The corpus produced no words."
      />
    </div>
  );
}

export default EmbeddingFallback;
