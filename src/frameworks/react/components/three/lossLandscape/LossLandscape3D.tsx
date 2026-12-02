'use client';

/**
 * `loss-landscape-3d` demo (DemoProps contract, src/demos/types.ts).
 * Code-split: reached only through `src/demos/registry/three.ts`.
 *
 * Playback lives here, not in the canvas: a timer advances the shown step
 * only after the visitor presses Play (never on its own), so the SVG
 * fallback and the 3D view share one state and one set of controls.
 */

import { ChevronLeft, ChevronRight, Pause, Play, SkipForward } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { DemoProps } from '../../../../../demos/types';
import { hasStoppedBy, OPTIMIZER_KINDS, OPTIMIZER_LABELS, pointIndexAt, runOptimizer } from '../../../../../simulations/three/optimizers';
import type { Trajectory } from '../../../../../simulations/three/optimizers';
import { keyToStep } from '../../../../../simulations/three/selection';
import { getSurface } from '../../../../../simulations/three/surfaces';
import type { Surface, SurfaceId } from '../../../../../simulations/three/surfaces';
import { SceneDataTable } from '../shared/SceneDataTable';
import { SceneShell } from '../shared/SceneShell';
import { sceneButtonClass, sceneCompactButtonClass, sceneCompactLabelClass, sceneHintClass, sceneStackClass } from '../shared/sceneUi';
import { formatPoint, formatValue } from './encoding';
import { configForSurface, parseLandscapeProps } from './landscapeConfig';
import type { LandscapeConfig } from './landscapeConfig';
import { LossContourPlot } from './LossContourPlot';
import { LossControls } from './LossControls';
import { LossLandscapeScene } from './LossLandscapeScene';

export interface LossLandscape3DProps extends DemoProps {
  /** Heading level for the demo title (default: h2 in full mode, h3 in embed mode). */
  headingLevel?: 2 | 3;
}

/** Ticks per second of the playback timer. */
const TICK_MS = 40;

/** Steps advanced per tick so a full run plays in roughly 3 to 6 seconds. */
export function stepsPerTick(end: number): number {
  const seconds = Math.min(6, Math.max(3, end / 50));
  return Math.max(1, Math.round(end / ((seconds * 1000) / TICK_MS)));
}

function stopNote(trajectory: Trajectory, step: number): string {
  if (!hasStoppedBy(trajectory, step)) return '';
  return trajectory.stop === 'diverged' ? `, diverged at step ${trajectory.stoppedAt}` : `, left the plotted region at step ${trajectory.stoppedAt}`;
}

function minimumSentence(surface: Surface): string {
  if (surface.minValue === null) return 'The surface has no minimum: it falls without bound away from the saddle at (0.00, 0.00).';
  if (surface.minima.length > 1) return `It has ${surface.minima.length} global minima, all with f = 0.`;
  return `Global minimum: f = ${formatValue(surface.minValue)} at ${formatPoint(surface.minima[0])}.`;
}

interface TableRow {
  kind: Trajectory['kind'];
  label: string;
  rate: number;
  step: number;
  point: readonly [number, number];
  value: number;
  status: string;
}

export default function LossLandscape3D({ mode, preset, params, headingLevel }: LossLandscape3DProps) {
  const [config, setConfig] = useState<LandscapeConfig>(() => parseLandscapeProps(preset, params));
  // Shown step; values past the end mean "show the whole run".
  const [step, setStep] = useState(Number.MAX_SAFE_INTEGER);
  const [playing, setPlaying] = useState(false);
  const titleId = useId();

  const surface = useMemo(() => getSurface(config.surface, { condition: config.condition }), [config.surface, config.condition]);
  const start = (surface.starts.find((option) => option.id === config.startId) ?? surface.starts[0]).point;

  const trajectories = useMemo(
    () =>
      OPTIMIZER_KINDS.filter((kind) => config.enabled[kind]).map((kind) =>
        runOptimizer(kind, surface, start, { lr: kind === 'adam' ? config.adamLr : config.lr, steps: config.steps, bounds: surface.domain }),
      ),
    [surface, start, config.enabled, config.lr, config.adamLr, config.steps],
  );

  const end = trajectories.reduce((max, trajectory) => Math.max(max, trajectory.points.length - 1), 0);
  const shown = Math.min(step, end);

  // Playback timer: runs only while playing; cleared on pause, change and unmount.
  useEffect(() => {
    if (!playing) return undefined;
    const increment = stepsPerTick(end);
    const timer = window.setInterval(() => {
      setStep((current) => Math.min(end, Math.min(current, end) + increment));
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [playing, end]);

  useEffect(() => {
    if (playing && shown >= end) setPlaying(false);
  }, [playing, shown, end]);

  const showEnd = useCallback(() => {
    setPlaying(false);
    setStep(Number.MAX_SAFE_INTEGER);
  }, []);

  const update = useCallback(
    (patch: Partial<LandscapeConfig>) => {
      setConfig((current) => ({ ...current, ...patch }));
      showEnd();
    },
    [showEnd],
  );

  const chooseSurface = useCallback(
    (surfaceId: SurfaceId) => {
      setConfig((current) => configForSurface(surfaceId, { condition: current.condition, steps: current.steps, enabled: current.enabled }));
      showEnd();
    },
    [showEnd],
  );

  const togglePlay = useCallback(() => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (end === 0) return;
    if (shown >= end) setStep(0);
    setPlaying(true);
  }, [playing, shown, end]);

  const stepBy = useCallback(
    (delta: number) => {
      setPlaying(false);
      setStep(Math.max(0, Math.min(end, shown + delta)));
    },
    [shown, end],
  );

  const handleKey = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const direction = keyToStep(event.key);
      if (direction !== 0) {
        stepBy(direction * (event.shiftKey ? 10 : 1));
        return true;
      }
      if (event.key === 'Home') {
        stepBy(-end);
        return true;
      }
      if (event.key === 'End') {
        showEnd();
        return true;
      }
      if (event.key === ' ' || event.key === 'k' || event.key === 'K') {
        togglePlay();
        return true;
      }
      return false;
    },
    [stepBy, end, showEnd, togglePlay],
  );

  let summary: string;
  if (trajectories.length === 0) {
    summary = `${surface.label}. No optimizer is selected; turn one on to draw a trajectory.`;
  } else if (playing) {
    summary = `Playing ${end} steps on the ${surface.label}. Pause or step to read the values.`;
  } else {
    const parts = trajectories.map((trajectory) => {
      const index = pointIndexAt(trajectory, shown);
      return `${OPTIMIZER_LABELS[trajectory.kind]} f = ${formatValue(trajectory.values[index])} at ${formatPoint(trajectory.points[index])}${stopNote(trajectory, shown)}`;
    });
    summary = `${surface.label}, step ${shown} of ${end}: ${parts.join('; ')}. ${minimumSentence(surface)}`;
  }

  const rows: TableRow[] = trajectories.map((trajectory) => {
    const index = pointIndexAt(trajectory, shown);
    const note = stopNote(trajectory, shown).replace(/^, /, '');
    return {
      kind: trajectory.kind,
      label: OPTIMIZER_LABELS[trajectory.kind],
      rate: trajectory.kind === 'adam' ? config.adamLr : config.lr,
      step: index,
      point: trajectory.points[index],
      value: trajectory.values[index],
      status: note ? note.charAt(0).toUpperCase() + note.slice(1) : index === trajectory.points.length - 1 ? 'Finished' : 'Running',
    };
  });

  const Heading = (headingLevel ?? (mode === 'full' ? 2 : 3)) === 2 ? 'h2' : 'h3';
  const compact = mode !== 'full';
  // Embed mode: toolbar buttons are icon-only below `sm` (labels stay as sr-only text) so the toolbar fits in fewer rows.
  const iconOnly = (text: string) => (compact ? <span className={sceneCompactLabelClass}>{text}</span> : text);
  // Step buttons stay icon-only at every width in embed mode; Play shows its label from `sm` up.
  const stepLabel = (text: string) => (compact ? <span className="sr-only">{text}</span> : text);
  const buttonClass = compact ? sceneCompactButtonClass : sceneButtonClass;
  const playText = playing ? 'Pause motion' : 'Play motion';

  const toolbar = (
    <>
      <button type="button" className={buttonClass} onClick={togglePlay} disabled={end === 0} title={compact ? playText : undefined}>
        {playing ? <Pause aria-hidden="true" size={15} /> : <Play aria-hidden="true" size={15} />}
        {iconOnly(playText)}
      </button>
      <button type="button" className={buttonClass} onClick={() => stepBy(-1)} disabled={shown === 0} title={compact ? 'Step back' : undefined}>
        <ChevronLeft aria-hidden="true" size={15} /> {stepLabel('Step back')}
      </button>
      <button type="button" className={buttonClass} onClick={() => stepBy(1)} disabled={shown >= end} title={compact ? 'Step forward' : undefined}>
        {stepLabel('Step forward')} <ChevronRight aria-hidden="true" size={15} />
      </button>
      <button type="button" className={buttonClass} onClick={showEnd} disabled={shown >= end && !playing} title={compact ? 'Show end' : undefined}>
        <SkipForward aria-hidden="true" size={15} /> {stepLabel('Show end')}
      </button>
    </>
  );

  return (
    <section className={sceneStackClass(mode)} aria-labelledby={titleId} data-demo="loss-landscape-3d">
      <header className="space-y-1">
        <Heading id={titleId} className="text-lg font-semibold text-slate-900 dark:text-white">
          Loss landscapes in 3D
        </Heading>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Gradient descent, momentum and Adam start from the same point on a classic test surface and take different paths downhill.
        </p>
        {compact ? null : (
          <p className={sceneHintClass}>
            <span className="font-medium">{surface.formula}.</span> {surface.note}
          </p>
        )}
      </header>

      {compact ? null : <LossControls config={config} surface={surface} compact={false} onSurface={chooseSurface} onChange={update} />}

      <SceneShell
        mode={mode}
        label={`${surface.label}, 3D view`}
        description="A height-mapped surface, lighter where the function is low and darker where it is high, with one line per optimizer showing its path from the shared start ring. Small markers show the known minima."
        summary={summary}
        initialOrbit={{ distance: mode === 'embed' ? 9.5 : 8.5, polar: 0.95, azimuth: Math.PI / 6, target: [0, 0.6, 0] }}
        orbitLimits={{ minDistance: 3.5, maxDistance: 18 }}
        onReset={showEnd}
        onKeyCommand={handleKey}
        keyHelp="N and P step the optimizers (Shift for 10 steps), Home rewinds, End shows the whole run, Space plays or pauses."
        toolbar={toolbar}
        settings={compact ? <LossControls config={config} surface={surface} compact onSurface={chooseSurface} onChange={update} /> : undefined}
        fallbackToggleLabel="Contour view"
        fallback={
          <div className="flex flex-col gap-3">
            <LossContourPlot surface={surface} trajectories={trajectories} step={shown} start={start} />
            <SceneDataTable<TableRow>
              caption={`Optimizer state at step ${shown}`}
              columns={[
                { key: 'label', label: 'Optimizer' },
                { key: 'rate', label: 'Step size', numeric: true },
                { key: 'step', label: 'Step', numeric: true },
                { key: 'point', label: 'Position (x, y)', render: (row) => formatPoint(row.point) },
                { key: 'value', label: 'f', numeric: true, render: (row) => formatValue(row.value) },
                { key: 'status', label: 'Status' },
              ]}
              rows={rows}
              rowKey={(row) => row.kind}
              emptyText="No optimizer selected."
            />
          </div>
        }
      >
        <LossLandscapeScene surface={surface} trajectories={trajectories} step={shown} start={start} />
      </SceneShell>
    </section>
  );
}
