'use client';

/**
 * `point-cloud-3d` demo (DemoProps contract, src/demos/types.ts). Code-split:
 * reached only through `src/demos/registry/three.ts`.
 */

import { useCallback, useDeferredValue, useId, useMemo, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import type { DemoProps } from '../../../../../demos/types';
import {
  DEFAULT_PIPELINE,
  isShapeId,
  runPointCloudPipeline,
  SAMPLING_LABELS,
  SHAPES,
  shapeInfo,
} from '../../../../../simulations/three/geometry';
import type { PipelineConfig, PipelineResult, SamplingMethod, ShapeId } from '../../../../../simulations/three/geometry';
import { cycleId, keyToStep } from '../../../../../simulations/three/selection';
import { EmbedDisclosure } from '../shared/EmbedDisclosure';
import { SceneShell } from '../shared/SceneShell';
import { sceneToggleClass, sceneButtonClass, sceneHintClass, scenePanelClass, sceneStackClass, sceneToolbarClass } from '../shared/sceneUi';
import { PointCloudProjections } from './PointCloudProjections';
import { PointCloudScene } from './PointCloudScene';
import type { PointCloudDisplay } from './PointCloudScene';

export interface PointCloud3DProps extends DemoProps {
  /** Test seam: replaces the pipeline (for example to simulate a failure). */
  compute?: (config: PipelineConfig) => PipelineResult;
  headingLevel?: 2 | 3;
}

const SAMPLING_ORDER: readonly SamplingMethod[] = ['none', 'random', 'fps', 'voxel'];
const SHAPE_IDS = SHAPES.map((shape) => shape.id);

function clampNumber(value: string | undefined, min: number, max: number, fallback: number): number {
  const parsed = value === undefined ? NaN : Number(value);
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

/** Reads `preset` (a shape id) and `params` (sampling, noise, count, k) from the directive. */
export function initialPointCloudConfig(preset?: string, params?: Readonly<Record<string, string>>): PipelineConfig {
  const sampling = params?.sampling;
  return {
    ...DEFAULT_PIPELINE,
    shape: isShapeId(preset) ? preset : isShapeId(params?.shape) ? (params!.shape as ShapeId) : DEFAULT_PIPELINE.shape,
    sampling: SAMPLING_ORDER.includes(sampling as SamplingMethod) ? (sampling as SamplingMethod) : DEFAULT_PIPELINE.sampling,
    noise: clampNumber(params?.noise, 0, 0.15, DEFAULT_PIPELINE.noise),
    count: clampNumber(params?.count, 200, 2000, DEFAULT_PIPELINE.count),
    k: clampNumber(params?.k, 4, 20, DEFAULT_PIPELINE.k),
  };
}

const formatInt = (value: number) => value.toLocaleString('en-US');
const formatMs = (value: number) => (value < 1 ? '<1 ms' : `${Math.round(value)} ms`);

/** One to three sentences for the live region (counts and accuracy, no timings). */
export function describePointCloud(result: PipelineResult): string {
  const { config } = result;
  const info = shapeInfo(config.shape);
  const source = `${info.label}: ${formatInt(result.sourceCount)} ${info.kind === 'mesh' ? 'vertices' : 'points'}, noise ${config.noise.toFixed(2)}.`;
  let sampled = '';
  if (config.sampling === 'random' || config.sampling === 'fps') {
    sampled = ` ${SAMPLING_LABELS[config.sampling]} kept ${formatInt(result.points.length)}; every original point is within ${result.coverage?.toFixed(2)} of a kept one.`;
  } else if (config.sampling === 'voxel') {
    sampled = ` A ${config.voxelSize.toFixed(2)} voxel grid merged them into ${formatInt(result.points.length)} points.`;
  }
  const normals =
    result.normalError === null
      ? ` Normals from ${config.k} neighbours have no exact reference for this shape.`
      : ` Normals from ${config.k} neighbours are off by ${result.normalError.toFixed(1)}° on average.`;
  return source + sampled + normals;
}

function Field({ label, htmlFor, children, hint }: { label: string; htmlFor: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={htmlFor} className="text-xs font-semibold text-slate-700 dark:text-slate-200">
        {label}
      </label>
      {children}
      {hint ? <span className={sceneHintClass}>{hint}</span> : null}
    </div>
  );
}

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
const rangeClass = 'w-full accent-sky-600 disabled:opacity-50';

export default function PointCloud3D({ mode, preset, params, compute = runPointCloudPipeline, headingLevel }: PointCloud3DProps) {
  const [config, setConfig] = useState<PipelineConfig>(() => initialPointCloudConfig(preset, params));
  const [display, setDisplay] = useState<PointCloudDisplay>(() => ({
    points: true,
    edges: shapeInfo(initialPointCloudConfig(preset, params).shape).kind === 'mesh',
    normals: false,
  }));
  const deferred = useDeferredValue(config);
  const id = useId();
  const titleId = `${id}-title`;

  const outcome = useMemo((): { result: PipelineResult; error: null } | { result: null; error: string } => {
    try {
      return { result: compute(deferred), error: null };
    } catch (error) {
      return { result: null, error: error instanceof Error ? error.message : String(error) };
    }
  }, [compute, deferred]);
  const result = outcome.result;

  const update = useCallback((patch: Partial<PipelineConfig>) => setConfig((current) => ({ ...current, ...patch })), []);
  const setShape = useCallback(
    (shape: ShapeId) => {
      update({ shape });
      setDisplay((current) => ({ ...current, edges: shapeInfo(shape).kind === 'mesh' }));
    },
    [update],
  );
  const toggle = (key: keyof PointCloudDisplay) => setDisplay((current) => ({ ...current, [key]: !current[key] }));

  const handleKey = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const step = keyToStep(event.key);
      if (step !== 0) {
        const next = cycleId(SHAPE_IDS, config.shape, step);
        if (next) setShape(next);
        return true;
      }
      const toggles: Record<string, keyof PointCloudDisplay> = { '1': 'points', '2': 'edges', '3': 'normals' };
      const key = toggles[event.key];
      if (key) {
        setDisplay((current) => ({ ...current, [key]: !current[key] }));
        return true;
      }
      return false;
    },
    [config.shape, setShape],
  );

  const info = shapeInfo(config.shape);
  const isMesh = info.kind === 'mesh';
  const Heading = (headingLevel ?? (mode === 'full' ? 2 : 3)) === 2 ? 'h2' : 'h3';
  const compact = mode !== 'full';
  const edgeLabel = result?.edgeKind === 'mesh' ? 'Wireframe' : 'kNN graph';
  const summary = result ? describePointCloud(result) : 'The point cloud could not be computed.';

  const operations = (
    <div className="grid gap-3 sm:grid-cols-2">
      <fieldset className="flex min-w-0 flex-col gap-1 sm:col-span-2">
        <legend className="mb-1 text-xs font-semibold text-slate-700 dark:text-slate-200">Downsampling</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {SAMPLING_ORDER.map((method) => (
            <label key={method} className="inline-flex min-h-[2rem] items-center gap-1.5 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="radio"
                name={`${id}-sampling`}
                value={method}
                checked={config.sampling === method}
                onChange={() => update({ sampling: method })}
                className="accent-sky-600"
              />
              {SAMPLING_LABELS[method]}
            </label>
          ))}
        </div>
      </fieldset>
      {config.sampling === 'voxel' ? (
        <Field label={`Voxel size: ${config.voxelSize.toFixed(2)}`} htmlFor={`${id}-voxel`}>
          <input
            id={`${id}-voxel`}
            type="range"
            min={0.1}
            max={0.6}
            step={0.05}
            value={config.voxelSize}
            onChange={(e) => update({ voxelSize: Number(e.target.value) })}
            className={rangeClass}
          />
        </Field>
      ) : (
        <Field label={`Sample size: ${config.sampleCount}`} htmlFor={`${id}-sample`}>
          <input
            id={`${id}-sample`}
            type="range"
            min={32}
            max={512}
            step={16}
            value={config.sampleCount}
            disabled={config.sampling === 'none'}
            onChange={(e) => update({ sampleCount: Number(e.target.value) })}
            className={rangeClass}
          />
        </Field>
      )}
      <Field label={`Neighbours for normals (k): ${config.k}`} htmlFor={`${id}-k`}>
        <input id={`${id}-k`} type="range" min={4} max={20} step={1} value={config.k} onChange={(e) => update({ k: Number(e.target.value) })} className={rangeClass} />
      </Field>
    </div>
  );

  // Layer toggles sit in the toolbar in full mode and inside the settings panel in embed mode.
  const displayToggles = (['points', 'edges', 'normals'] as const).map((key) => (
    <button key={key} type="button" aria-pressed={display[key]} className={sceneToggleClass(display[key])} onClick={() => toggle(key)}>
      {key === 'points' ? 'Points' : key === 'edges' ? edgeLabel : 'Normals'}
    </button>
  ));

  const settingsPanel = (
    <div className={`${scenePanelClass} flex flex-col gap-3 px-4 py-3`} role="group" aria-label="Point cloud settings">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Shape" htmlFor={`${id}-shape`}>
          <select id={`${id}-shape`} className={inputClass} value={config.shape} onChange={(e) => setShape(e.target.value as ShapeId)}>
            {SHAPES.map((shape) => (
              <option key={shape.id} value={shape.id}>
                {shape.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={`Points: ${isMesh ? 'fixed by the mesh' : formatInt(config.count)}`} htmlFor={`${id}-count`}>
          <input
            id={`${id}-count`}
            type="range"
            min={200}
            max={2000}
            step={100}
            value={config.count}
            disabled={isMesh}
            onChange={(e) => update({ count: Number(e.target.value) })}
            className={rangeClass}
          />
        </Field>
        <Field label={`Noise (σ): ${config.noise.toFixed(2)}`} htmlFor={`${id}-noise`}>
          <input id={`${id}-noise`} type="range" min={0} max={0.15} step={0.01} value={config.noise} onChange={(e) => update({ noise: Number(e.target.value) })} className={rangeClass} />
        </Field>
      </div>
      <p className={sceneHintClass}>{info.description}</p>
      {operations}
      {compact ? (
        <div className={sceneToolbarClass} role="group" aria-label="Layers shown">
          {displayToggles}
        </div>
      ) : null}
      <div>
        <button type="button" className={sceneButtonClass} onClick={() => update({ seed: config.seed + 1 })}>
          New random draw
        </button>
      </div>
    </div>
  );

  return (
    <section className={sceneStackClass(mode)} aria-labelledby={titleId} data-demo="point-cloud-3d">
      <header className="space-y-1">
        <Heading id={titleId} className="text-lg font-semibold text-slate-900 dark:text-white">
          Point clouds and meshes
        </Heading>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Farthest-point sampling covers a shape more evenly than random sampling, and the flattest direction of a few neighbours is a good estimate of the surface normal.
        </p>
      </header>

      {compact ? null : settingsPanel}

      {outcome.error !== null ? (
        <p role="alert" className={`${scenePanelClass} px-4 py-3 text-sm text-slate-700 dark:text-slate-300`}>
          The point cloud couldn&rsquo;t be computed ({outcome.error}). Try another shape or setting.
        </p>
      ) : null}

      <SceneShell
        mode={mode}
        label="Point cloud, 3D view"
        description={`A 3D point cloud. ${info.description} Teal line segments, when shown, are estimated normals; grey lines are the mesh wireframe or the k-nearest-neighbour graph.`}
        summary={summary}
        initialOrbit={{ distance: 6.5, polar: 1.15 }}
        orbitLimits={{ minDistance: 2.5, maxDistance: 14 }}
        onKeyCommand={handleKey}
        keyHelp="N and P change the shape; 1, 2 and 3 toggle points, edges and normals."
        fallbackToggleLabel="2D projections"
        toolbar={compact ? undefined : <>{displayToggles}</>}
        settings={compact ? settingsPanel : undefined}
        settingsLabel="Settings and layers"
        fallback={<PointCloudProjections points={result?.points ?? []} labels={result?.labels ?? null} shapeLabel={info.label} />}
      >
        {result ? <PointCloudScene result={result} display={display} /> : null}
      </SceneShell>

      {result ? (
        <EmbedDisclosure mode={mode} summary="Statistics" testId="point-cloud-stats-disclosure">
        <dl className={`${scenePanelClass} grid grid-cols-2 gap-x-4 gap-y-1 px-4 py-3 text-sm sm:grid-cols-4`} data-testid="point-cloud-stats">
          <div>
            <dt className={sceneHintClass}>Source</dt>
            <dd className="tabular-nums text-slate-800 dark:text-slate-200">{formatInt(result.sourceCount)}</dd>
          </div>
          <div>
            <dt className={sceneHintClass}>Shown</dt>
            <dd className="tabular-nums text-slate-800 dark:text-slate-200">{formatInt(result.points.length)}</dd>
          </div>
          <div>
            <dt className={sceneHintClass}>{result.edgeKind === 'mesh' ? 'Mesh edges' : 'kNN edges'}</dt>
            <dd className="tabular-nums text-slate-800 dark:text-slate-200">{formatInt(result.edges.length)}</dd>
          </div>
          <div>
            <dt className={sceneHintClass}>Normal error</dt>
            <dd className="tabular-nums text-slate-800 dark:text-slate-200">{result.normalError === null ? 'n/a' : `${result.normalError.toFixed(1)}°`}</dd>
          </div>
          <div className="col-span-2 sm:col-span-4">
            <dt className={sceneHintClass}>Time in this browser</dt>
            <dd className="tabular-nums text-slate-800 dark:text-slate-200">
              generate {formatMs(result.timings.generate)}, sample {formatMs(result.timings.sample)}, kNN {formatMs(result.timings.neighbors)}, normals{' '}
              {formatMs(result.timings.normals)}
            </dd>
          </div>
        </dl>
        </EmbedDisclosure>
      ) : null}
    </section>
  );
}
