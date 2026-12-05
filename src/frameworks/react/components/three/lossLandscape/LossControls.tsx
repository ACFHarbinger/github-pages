'use client';

/** LIGHT: settings panel for `loss-landscape-3d` (works with or without the 3D view). */

import { useId } from 'react';
import { LEARNING_RATES, OPTIMIZER_KINDS, OPTIMIZER_LABELS, STEP_OPTIONS } from '../../../../../simulations/three/optimizers';
import { CONDITION_OPTIONS, SURFACE_IDS, SURFACE_NAMES } from '../../../../../simulations/three/surfaces';
import type { OptimizerKind, Surface, SurfaceId } from '../../../../../simulations/three/surfaces';
import { scenePalette } from '../shared/palette';
import { sceneButtonClass, scenePanelClass } from '../shared/sceneUi';
import { useIsDarkMode } from '../shared/useIsDarkMode';
import { OPTIMIZER_ENCODING } from './encoding';
import type { LandscapeConfig } from './landscapeConfig';
import { OptimizerSwatch } from './LossContourPlot';

interface LossControlsProps {
  config: LandscapeConfig;
  surface: Surface;
  /** Embed mode: fit more controls per row on wide screens. */
  compact: boolean;
  onSurface: (surface: SurfaceId) => void;
  onChange: (patch: Partial<LandscapeConfig>) => void;
}

const selectClass =
  'w-full min-h-[2.25rem] rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
const labelClass = 'flex min-w-0 flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-400';

export function LossControls({ config, surface, compact, onSurface, onChange }: LossControlsProps) {
  const baseId = useId();
  const palette = scenePalette(useIsDarkMode());
  const id = (name: string) => `${baseId}-${name}`;

  const toggle = (kind: OptimizerKind) => onChange({ enabled: { ...config.enabled, [kind]: !config.enabled[kind] } });

  return (
    <div className={`${scenePanelClass} flex flex-col gap-3 px-3 py-3`} data-testid="loss-controls">
      <div className={`grid grid-cols-2 gap-2 ${compact ? 'sm:grid-cols-3 lg:grid-cols-6' : 'sm:grid-cols-3'}`}>
        <label className={labelClass} htmlFor={id('surface')}>
          Surface
          <select id={id('surface')} className={selectClass} value={config.surface} onChange={(event) => onSurface(event.target.value as SurfaceId)}>
            {SURFACE_IDS.map((surfaceId) => (
              <option key={surfaceId} value={surfaceId}>
                {SURFACE_NAMES[surfaceId]}
              </option>
            ))}
          </select>
        </label>
        {config.surface === 'quadratic' ? (
          <label className={labelClass} htmlFor={id('condition')}>
            Condition number κ
            <select
              id={id('condition')}
              className={selectClass}
              value={config.condition}
              onChange={(event) => onChange({ condition: Number(event.target.value) })}
            >
              {CONDITION_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className={labelClass} htmlFor={id('start')}>
          Start point
          <select id={id('start')} className={selectClass} value={config.startId} onChange={(event) => onChange({ startId: event.target.value })}>
            {surface.starts.map((start) => (
              <option key={start.id} value={start.id}>
                {start.label}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass} htmlFor={id('lr')}>
          Learning rate (GD, momentum)
          <select id={id('lr')} className={selectClass} value={config.lr} onChange={(event) => onChange({ lr: Number(event.target.value) })}>
            {LEARNING_RATES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass} htmlFor={id('adam')}>
          Adam step size
          <select id={id('adam')} className={selectClass} value={config.adamLr} onChange={(event) => onChange({ adamLr: Number(event.target.value) })}>
            {LEARNING_RATES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass} htmlFor={id('steps')}>
          Steps
          <select id={id('steps')} className={selectClass} value={config.steps} onChange={(event) => onChange({ steps: Number(event.target.value) })}>
            {STEP_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Optimizers shown">
        {OPTIMIZER_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            aria-pressed={config.enabled[kind]}
            className={`${sceneButtonClass} ${config.enabled[kind] ? '' : 'opacity-60'}`}
            onClick={() => toggle(kind)}
          >
            <OptimizerSwatch kind={kind} color={palette.series[OPTIMIZER_ENCODING[kind].series]} />
            {OPTIMIZER_LABELS[kind]}
          </button>
        ))}
      </div>
    </div>
  );
}

export default LossControls;
