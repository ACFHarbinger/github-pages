'use client';

/**
 * `embedding-space-3d` demo (DemoProps contract, src/demos/types.ts). Code-split:
 * reached only through `src/demos/registry/three.ts`.
 *
 * Honesty note: the vectors come from a tiny hand-written corpus processed in
 * the browser (co-occurrence -> PPMI -> eigen-decomposition). They are an
 * illustration of how count-based embeddings work, not any real model's.
 */

import { X } from 'lucide-react';
import { useCallback, useId, useMemo, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import type { DemoProps } from '../../../../../demos/types';
import { useReducedMotion } from '../../../../../hooks/useReducedMotion';
import { THEME_LABELS, THEME_ORDER } from '../../../../../simulations/three/embeddingCorpus';
import type { EmbeddingTheme } from '../../../../../simulations/three/embeddingCorpus';
import { defaultEmbeddingSpace, nearestNeighbors, neighborThemeAgreement, searchWords } from '../../../../../simulations/three/embeddings';
import type { EmbeddingSpace } from '../../../../../simulations/three/embeddings';
import { cycleId, keyToStep } from '../../../../../simulations/three/selection';
import { scenePalette } from '../shared/palette';
import { SceneShell } from '../shared/SceneShell';
import { EmbedDisclosure } from '../shared/EmbedDisclosure';
import { sceneToggleClass, sceneButtonClass, sceneHintClass, scenePanelClass, sceneStackClass, sceneToolbarClass } from '../shared/sceneUi';
import { useIsDarkMode } from '../shared/useIsDarkMode';
import { EmbeddingFallback } from './EmbeddingFallback';
import { EmbeddingGlyph } from './EmbeddingGlyph';
import type { ThemeKey } from './EmbeddingGlyph';
import { EmbeddingSpaceScene } from './EmbeddingSpaceScene';
import type { CameraGoal } from './EmbeddingSpaceScene';

export interface EmbeddingSpace3DProps extends DemoProps {
  /** Test seam: replaces the built-in space. */
  space?: EmbeddingSpace;
  headingLevel?: 2 | 3;
}

const NEIGHBORS = 6;
const OVERVIEW_DISTANCE = 14;
const CLUSTER_DISTANCE = 8;
const WORD_DISTANCE = 6;

const themeName = (theme: ThemeKey) => THEME_LABELS[theme].toLowerCase();

export default function EmbeddingSpace3D({ mode, preset, space: spaceProp, headingLevel }: EmbeddingSpace3DProps) {
  const space = useMemo(() => spaceProp ?? defaultEmbeddingSpace(), [spaceProp]);
  const reducedMotion = useReducedMotion();
  const palette = scenePalette(useIsDarkMode());
  const id = useId();
  const titleId = `${id}-title`;
  const goalKey = useRef(0);

  const [selectedIndex, setSelectedIndex] = useState<number | null>(() => {
    const word = preset ? space.words.find((w) => w.word === preset.toLowerCase()) : undefined;
    return word ? word.index : null;
  });
  const [theme, setTheme] = useState<EmbeddingTheme | null>(null);
  const [goal, setGoal] = useState<CameraGoal | null>(null);
  const [tourPaused, setTourPaused] = useState(true);
  const [query, setQuery] = useState('');

  const agreement = useMemo(() => neighborThemeAgreement(space), [space]);
  const order = useMemo(
    () =>
      space.words
        .slice()
        .sort((a, b) => (a.word < b.word ? -1 : a.word > b.word ? 1 : 0))
        .map((w) => w.index),
    [space],
  );
  const neighbors = useMemo(() => (selectedIndex === null ? [] : nearestNeighbors(space, selectedIndex, NEIGHBORS)), [space, selectedIndex]);
  const neighborIndices = useMemo(() => neighbors.map((n) => n.index), [neighbors]);
  const focus = useMemo(() => {
    if (selectedIndex !== null) return new Set([selectedIndex, ...neighborIndices]);
    if (theme) return new Set(space.words.filter((w) => w.theme === theme).map((w) => w.index));
    return new Set<number>();
  }, [selectedIndex, neighborIndices, theme, space]);
  const results = useMemo(() => searchWords(space, query), [space, query]);
  const themes = useMemo(() => THEME_ORDER.filter((t) => space.themeCenters[t]), [space]);
  const tourStops = useMemo<CameraGoal[]>(
    () => themes.map((t, i) => ({ key: -1 - i, target: space.themeCenters[t]!, distance: CLUSTER_DISTANCE })),
    [themes, space],
  );

  const flyTo = useCallback((target: CameraGoal['target'], distance: number) => {
    goalKey.current += 1;
    setGoal({ key: goalKey.current, target, distance });
  }, []);

  const selectWord = useCallback(
    (index: number | null) => {
      setSelectedIndex(index);
      setTourPaused(true);
      if (index === null) return;
      setTheme(null);
      const word = space.words[index];
      if (word) flyTo(word.position, WORD_DISTANCE);
    },
    [space, flyTo],
  );

  const toggleWord = useCallback((index: number) => selectWord(selectedIndex === index ? null : index), [selectWord, selectedIndex]);

  const showTheme = useCallback(
    (next: EmbeddingTheme | null) => {
      setTourPaused(true);
      setSelectedIndex(null);
      setTheme(next);
      if (next && space.themeCenters[next]) flyTo(space.themeCenters[next]!, CLUSTER_DISTANCE);
      else flyTo([0, 0, 0], OVERVIEW_DISTANCE);
    },
    [space, flyTo],
  );

  const clear = useCallback(() => {
    setSelectedIndex(null);
    setTheme(null);
    setGoal(null);
  }, []);

  const handleKey = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Escape') {
        if (selectedIndex === null && theme === null) return false;
        showTheme(null);
        return true;
      }
      if (event.key === 'c' || event.key === 'C') {
        if (themes.length === 0) return false;
        showTheme(cycleId(themes, theme, 1));
        return true;
      }
      const step = keyToStep(event.key);
      if (step === 0) return false;
      selectWord(cycleId(order, selectedIndex, step));
      return true;
    },
    [order, selectedIndex, selectWord, showTheme, theme, themes],
  );

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    if (results[0]) selectWord(results[0].index);
  };

  const selected = selectedIndex === null ? null : space.words[selectedIndex] ?? null;
  let summary: string;
  if (space.words.length === 0) summary = 'There are no words to show.';
  else if (selected) {
    const list = neighbors
      .slice(0, 3)
      .map((n) => `${n.word} (${n.similarity.toFixed(2)})`)
      .join(', ');
    summary = `Selected “${selected.word}” (${themeName(selected.theme)} theme, ${selected.count} occurrences). Nearest by cosine similarity: ${list}.`;
  } else if (theme) {
    summary = `Showing the ${themeName(theme)} cluster: ${focus.size} words.`;
  } else {
    summary = `${space.words.length} words from ${space.sentences} sentences, in ${space.dimensions} dimensions. For ${Math.round(agreement * 100)}% of the words, the nearest neighbour has the same hand-assigned theme.`;
  }

  const Heading = (headingLevel ?? (mode === 'full' ? 2 : 3)) === 2 ? 'h2' : 'h3';
  const compact = mode !== 'full';
  const legendThemes: ThemeKey[] = [...themes, ...(space.words.some((w) => w.theme === 'shared') ? (['shared'] as const) : [])];

  const settingsPanel = (
    <div className={`${scenePanelClass} flex flex-col gap-3 px-4 py-3`}>
      <form role="search" onSubmit={submitSearch} className="flex flex-col gap-1">
        <label htmlFor={`${id}-search`} className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          Find a word
        </label>
        <input
          id={`${id}-search`}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="for example: storm"
          autoComplete="off"
          aria-describedby={`${id}-search-hint`}
          className="w-full max-w-sm rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
        <span id={`${id}-search-hint`} className={sceneHintClass}>
          {query.trim() === '' ? 'Press Enter to select the first match.' : results.length === 0 ? 'No word matches.' : `${results.length} ${results.length === 1 ? 'match' : 'matches'}.`}
        </span>
        {results.length > 0 ? (
          <ul className="flex flex-wrap gap-1.5" aria-label="Matching words">
            {results.map((w) => (
              <li key={w.index}>
                <button type="button" className={sceneButtonClass} onClick={() => selectWord(w.index)}>
                  <EmbeddingGlyph theme={w.theme} palette={palette} /> {w.word}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </form>

      <div className={sceneToolbarClass} role="group" aria-label="Fly to a cluster">
        <button type="button" className={sceneToggleClass(!theme && selectedIndex === null)} aria-pressed={!theme && selectedIndex === null} onClick={() => showTheme(null)}>
          Overview
        </button>
        {themes.map((t) => (
          <button key={t} type="button" className={sceneToggleClass(theme === t)} aria-pressed={theme === t} onClick={() => showTheme(t)}>
            <EmbeddingGlyph theme={t} palette={palette} /> {THEME_LABELS[t]}
          </button>
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1" aria-label="Legend">
        {legendThemes.map((t) => (
          <li key={t} className={`inline-flex items-center gap-1.5 ${sceneHintClass}`}>
            <EmbeddingGlyph theme={t} palette={palette} />
            {THEME_LABELS[t]} ({t === 'kitchen' ? 'spheres' : t === 'weather' ? 'cubes' : t === 'sea' ? 'octahedra' : 'tetrahedra'})
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <section className={sceneStackClass(mode)} aria-labelledby={titleId} data-demo="embedding-space-3d">
      <header className="space-y-1">
        <Heading id={titleId} className="text-lg font-semibold text-slate-900 dark:text-white">
          Embedding space flythrough
        </Heading>
        {compact ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Words that share contexts end up close together. <span className="font-medium">Illustrative only:</span> these vectors come from{' '}
            {space.sentences} sentences written for this demo, not from any trained language model.
          </p>
        ) : (
          <>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Words that share contexts end up close together: these vectors come from counting which words appear near each other in a small corpus.
            </p>
            <p className={sceneHintClass}>
              Illustrative only: {space.sentences} short sentences written for this demo, processed in your browser (co-occurrence counts, PPMI, then an
              eigen-decomposition). These are not the embeddings of any trained language model.
            </p>
          </>
        )}
      </header>

      {compact ? null : settingsPanel}

      <SceneShell
        mode={mode}
        label="Embedding space, 3D view"
        description="Each word is a shape placed by the first three dimensions of its vector. Spheres are kitchen words, cubes weather words, octahedra sea words. Lines join the selected word to its nearest neighbours."
        summary={summary}
        initialOrbit={{ distance: OVERVIEW_DISTANCE }}
        orbitLimits={{ minDistance: 3, maxDistance: 24 }}
        animated={!reducedMotion && themes.length > 0}
        paused={tourPaused}
        onPausedChange={setTourPaused}
        onReset={clear}
        onKeyCommand={handleKey}
        keyHelp="N and P step through words alphabetically, C flies to the next cluster, Escape returns to the overview. Play motion tours the clusters."
        fallbackToggleLabel="2D view and table"
        settings={compact ? settingsPanel : undefined}
        settingsLabel="Search and clusters"
        fallback={<EmbeddingFallback space={space} selectedIndex={selectedIndex} focus={focus} onSelect={toggleWord} />}
      >
        <EmbeddingSpaceScene
          space={space}
          selectedIndex={selectedIndex}
          focus={focus}
          neighborIndices={neighborIndices}
          goal={goal}
          tourStops={reducedMotion ? [] : tourStops}
          onSelect={toggleWord}
        />
      </SceneShell>

      <EmbedDisclosure mode={mode} summary={selected ? `Nearest neighbours of ${selected.word}` : 'Nearest neighbours'} testId="embedding-neighbors-disclosure">
      <div className={`${scenePanelClass} space-y-2 px-4 py-3`} data-testid="embedding-neighbors">
        {selected ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{THEME_LABELS[selected.theme]}</p>
                <p className="font-semibold text-slate-900 dark:text-white">{selected.word}</p>
              </div>
              <button type="button" className={sceneButtonClass} onClick={() => selectWord(null)}>
                <X aria-hidden="true" size={15} /> Clear
              </button>
            </div>
            <p className={sceneHintClass}>Nearest neighbours by cosine similarity in all {space.dimensions} dimensions (1 = same direction):</p>
            <ol className="flex flex-col gap-1" aria-label={`Nearest neighbours of ${selected.word}`}>
              {neighbors.map((n) => (
                <li key={n.index} className="flex items-center gap-2 text-sm">
                  <button type="button" className="inline-flex items-center gap-1.5 font-medium text-sky-700 underline-offset-2 hover:underline dark:text-sky-300" onClick={() => selectWord(n.index)}>
                    <EmbeddingGlyph theme={space.words[n.index].theme} palette={palette} /> {n.word}
                  </button>
                  <span className="tabular-nums text-slate-600 dark:text-slate-400">{n.similarity.toFixed(2)}</span>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <p className={sceneHintClass}>Select a word (search for it, click it, or focus the scene and press N / P) to list its nearest neighbours.</p>
        )}
      </div>
      </EmbedDisclosure>
    </section>
  );
}
