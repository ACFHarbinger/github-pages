'use client';

/**
 * `nn-architecture-3d` demo (DemoProps contract, src/demos/types.ts).
 * Code-split: reached only through `src/demos/registry/three.ts`.
 * The scene is static (nothing animates), so there is no Pause button.
 */

import { X } from 'lucide-react';
import { useCallback, useId, useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { DemoProps } from '../../../../../demos/types';
import {
  ARCHITECTURE_IDS,
  buildArchitecture,
  cumulativeParams,
  formatCount,
  formatShape,
  LAYER_FAMILY_LABELS,
  resolveArchitecturePreset,
  shapeSize,
} from '../../../../../simulations/three/architectures';
import type { ArchitectureId, Layer } from '../../../../../simulations/three/architectures';
import { cycleId, keyToStep } from '../../../../../simulations/three/selection';
import { scenePalette } from '../shared/palette';
import { SceneDataTable } from '../shared/SceneDataTable';
import { SceneShell } from '../shared/SceneShell';
import { EmbedDisclosure } from '../shared/EmbedDisclosure';
import { sceneToggleClass, sceneButtonClass, sceneHintClass, scenePanelClass, sceneStackClass, sceneToolbarClass } from '../shared/sceneUi';
import { useIsDarkMode } from '../shared/useIsDarkMode';
import { FAMILY_ORDER, familyStyle } from './familyStyle';
import { NNArchitectureScene } from './NNArchitectureScene';

export interface NNArchitecture3DProps extends DemoProps {
  /** Heading level for the demo title (default: h2 in full mode, h3 in embed mode). */
  headingLevel?: 2 | 3;
}

const SHORT_NAMES: Readonly<Record<ArchitectureId, string>> = {
  mlp: 'MLP',
  cnn: 'LeNet-like CNN',
  transformer: 'Transformer block',
};

function plural(count: number, word: string): string {
  return `${formatCount(count)} ${word}${count === 1 ? '' : 's'}`;
}

export function layerSentence(layer: Layer, index: number, total: number): string {
  const values = shapeSize(layer.shape);
  const params = layer.params > 0 ? `${plural(layer.params, 'parameter')} (${layer.formula})` : 'no parameters';
  return `Layer ${index + 1} of ${total}: ${layer.name}, ${layer.kind}. Output ${formatShape(layer.shape)} (${layer.axes.join(' × ')}), ${plural(values, 'value')}; ${params}.`;
}

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export default function NNArchitecture3D({ mode, preset, params, headingLevel }: NNArchitecture3DProps) {
  const [archId, setArchId] = useState<ArchitectureId>(
    () => resolveArchitecturePreset(params?.architecture) ?? resolveArchitecturePreset(preset) ?? 'mlp',
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const titleId = useId();
  const palette = scenePalette(useIsDarkMode());

  const architecture = useMemo(() => buildArchitecture(archId), [archId]);
  const order = useMemo(() => architecture.layers.map((layer) => layer.id), [architecture]);
  const selectedIndex = selectedId ? order.indexOf(selectedId) : -1;
  const selected = selectedIndex >= 0 ? architecture.layers[selectedIndex] : null;
  const families = useMemo(() => FAMILY_ORDER.filter((family) => architecture.layers.some((layer) => layer.family === family)), [architecture]);

  const chooseArchitecture = (id: ArchitectureId) => {
    setArchId(id);
    setSelectedId(null);
  };
  const select = useCallback((id: string) => setSelectedId((current) => (current === id ? null : id)), []);
  const clear = useCallback(() => setSelectedId(null), []);

  const handleKey = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Escape') {
        if (!selectedId) return false;
        setSelectedId(null);
        return true;
      }
      if (event.key === 'Home' || event.key === 'End') {
        setSelectedId(event.key === 'Home' ? order[0] : order[order.length - 1]);
        return true;
      }
      const step = keyToStep(event.key);
      if (step === 0) return false;
      setSelectedId((current) => cycleId(order, current, step));
      return true;
    },
    [order, selectedId],
  );

  const summary = selected
    ? `${layerSentence(selected, selectedIndex, order.length)} Running total: ${plural(cumulativeParams(architecture, selectedIndex), 'parameter')}.`
    : `${architecture.title}: ${order.length} layers and ${plural(architecture.totalParams, 'parameter')} in total. Select a layer to see its shape and parameter count.`;

  const Heading = (headingLevel ?? (mode === 'full' ? 2 : 3)) === 2 ? 'h2' : 'h3';
  const compact = mode !== 'full';

  // Embed mode swaps the toggle row for a compact select in the scene toolbar.
  const architectureSelect = (
    <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
      <span className="sr-only">Network</span>
      <select
        className="min-h-[2.5rem] rounded-full border border-slate-300 bg-white px-3 text-sm text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        value={archId}
        onChange={(event) => chooseArchitecture(event.target.value as ArchitectureId)}
      >
        {ARCHITECTURE_IDS.map((id) => (
          <option key={id} value={id}>
            {SHORT_NAMES[id]}
          </option>
        ))}
      </select>
    </label>
  );

  const architecturePicker = (
    <div className={sceneToolbarClass} role="group" aria-label="Architecture">
      {ARCHITECTURE_IDS.map((id) => (
        <button
          key={id}
          type="button"
          aria-pressed={archId === id}
          className={sceneToggleClass(archId === id)}
          onClick={() => chooseArchitecture(id)}
        >
          {SHORT_NAMES[id]}
        </button>
      ))}
    </div>
  );

  return (
    <section className={sceneStackClass(mode)} aria-labelledby={titleId} data-demo="nn-architecture-3d">
      <header className="space-y-1">
        <Heading id={titleId} className="text-lg font-semibold text-slate-900 dark:text-white">
          Neural network architecture explorer
        </Heading>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Each block is one layer&rsquo;s output tensor, sized by its shape, so you can see where a network keeps its values and where it keeps its parameters.
        </p>
      </header>

      {compact ? null : architecturePicker}
      {compact ? null : <p className={sceneHintClass}>{architecture.description}</p>}

      <SceneShell
        mode={mode}
        label={`${architecture.title}, 3D view`}
        description="Layers stand left to right in data-flow order. Each box's height and width follow the layer's output shape on a logarithmic scale; its thickness follows the channel or head count. Colour and fill style mark the layer family, as listed in the legend."
        summary={summary}
        initialOrbit={{ distance: mode === 'embed' ? 14 : 12.5, azimuth: 0.55, polar: 1.15 }}
        orbitLimits={{ minDistance: 3, maxDistance: 26 }}
        onReset={clear}
        onKeyCommand={handleKey}
        keyHelp="N and P step through layers, Home and End jump to the first and last, Escape clears the selection."
        fallbackToggleLabel="Table view"
        toolbar={compact ? architectureSelect : undefined}
        fallback={
          <SceneDataTable<Layer & { index: number }>
            caption={`${architecture.title}: layers, output shapes and parameters (total ${formatCount(architecture.totalParams)})`}
            columns={[
              { key: 'index', label: '#', numeric: true, render: (row) => row.index + 1 },
              {
                key: 'name',
                label: 'Layer',
                render: (row) => (
                  <button
                    type="button"
                    aria-pressed={row.id === selectedId}
                    className="text-left font-medium text-slate-800 underline decoration-dotted underline-offset-2 hover:text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 dark:text-slate-200 dark:hover:text-white"
                    onClick={() => select(row.id)}
                  >
                    {row.name}
                  </button>
                ),
              },
              { key: 'kind', label: 'Operation' },
              { key: 'shape', label: 'Output shape', render: (row) => formatShape(row.shape) },
              { key: 'params', label: 'Parameters', numeric: true, render: (row) => formatCount(row.params) },
            ]}
            rows={architecture.layers.map((layer, index) => ({ ...layer, index }))}
            rowKey={(row) => row.id}
            activeKey={selectedId}
            emptyText="This architecture has no layers."
          />
        }
      >
        <NNArchitectureScene architecture={architecture} selectedId={selectedId} onSelect={select} />
      </SceneShell>

      <EmbedDisclosure mode={mode} summary="Legend and layer details" testId="nn-details-disclosure">
      <div className={sceneStackClass(mode)}>
      {compact ? <p className={sceneHintClass}>{architecture.description}</p> : null}
      <ul className="flex flex-wrap gap-x-4 gap-y-1" aria-label="Legend">
        {families.map((family) => {
          const style = familyStyle(family, palette);
          return (
            <li key={family} className={cx(sceneHintClass, 'flex items-center gap-1.5')}>
              <span
                aria-hidden="true"
                className="inline-block h-3 w-3 rounded-sm border-2"
                style={{ borderColor: style.color, backgroundColor: style.opacity >= 1 ? style.color : style.opacity > 0.3 ? `${style.color}73` : 'transparent' }}
              />
              {LAYER_FAMILY_LABELS[family]} ({style.fill})
            </li>
          );
        })}
      </ul>

      {selected ? (
        <div className={cx(scenePanelClass, 'space-y-1 px-4 py-3')} data-testid="nn-layer-card">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Layer {selectedIndex + 1} of {order.length} · {LAYER_FAMILY_LABELS[selected.family]}
              </p>
              <p className="font-semibold text-slate-900 dark:text-white">
                {selected.name}: {selected.kind}
              </p>
            </div>
            <button type="button" className={sceneButtonClass} onClick={clear}>
              <X aria-hidden="true" size={15} /> Clear
            </button>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm text-slate-700 dark:text-slate-300">
            <dt className="text-slate-500 dark:text-slate-400">Output</dt>
            <dd>
              {formatShape(selected.shape)} <span className={sceneHintClass}>({selected.axes.join(' × ')})</span>
            </dd>
            <dt className="text-slate-500 dark:text-slate-400">Parameters</dt>
            <dd>{selected.params > 0 ? `${formatCount(selected.params)} = ${selected.formula}` : 'None'}</dd>
            <dt className="text-slate-500 dark:text-slate-400">Running total</dt>
            <dd>
              {formatCount(cumulativeParams(architecture, selectedIndex))} of {formatCount(architecture.totalParams)}
            </dd>
          </dl>
        </div>
      ) : (
        <p className={cx(scenePanelClass, sceneHintClass, 'px-4 py-3')} data-testid="nn-layer-card">
          Select a layer (click a block, use the table, or focus the scene and press N / P) to see its shape and how its parameters are counted.
        </p>
      )}
      </div>
      </EmbedDisclosure>
    </section>
  );
}
