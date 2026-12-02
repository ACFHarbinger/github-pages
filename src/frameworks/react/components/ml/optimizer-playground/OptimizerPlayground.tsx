'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { DemoProps } from '@/src/demos/types';
import {
  OPTIMIZERS,
  OPTIMIZER_IDS,
  TEST_FUNCTIONS,
  TEST_FUNCTION_IDS,
  advancePlayground,
  clampToDomain,
  createPlayground,
  hyperparamsFor,
  isOptimizerId,
  isPlaygroundDone,
  isTestFunctionId,
  parsePoint,
  type OptimizerHyperparams,
  type OptimizerId,
  type OptimizerRun,
  type PlaygroundState,
  type Point2,
  type RunStatus,
  type TestFunctionId,
} from '@/src/simulations/ml/optimizer-playground';
import DemoFrame from '../shared/DemoFrame';
import DataTable from '../shared/DataTable';
import LineChart from '../shared/plot/LineChart';
import ParamSlider from '../shared/ParamSlider';
import PlaybackControls from '../shared/PlaybackControls';
import Readout from '../shared/Readout';
import { CheckboxField, SelectField } from '../shared/fields';
import { usePlayback } from '../shared/usePlayback';
import { useAnnouncement } from '../shared/useAnnouncement';
import { useChartTheme } from '../shared/useChartTheme';
import { formatFixed, formatInt, formatNumber } from '../shared/format';
import { fieldHint, stageHeight } from '../shared/styles';
import { seriesColor } from '../shared/theme';
import ContourPlot from './ContourPlot';

const DEFAULT_ENABLED: readonly OptimizerId[] = ['sgd', 'momentum', 'nesterov', 'rmsprop', 'adam'];
const DEFAULT_STEPS = 300;
const LABEL: Record<OptimizerId, string> = Object.fromEntries(OPTIMIZERS.map((o) => [o.id, o.label])) as Record<OptimizerId, string>;

const STATUS_TEXT: Record<RunStatus, string> = {
  running: 'running',
  converged: 'converged',
  diverged: 'diverged (left the region)',
  'max-steps': 'step limit',
};

interface Settings {
  fnId: TestFunctionId;
  start: Point2;
  enabled: OptimizerId[];
  hp: Record<OptimizerId, OptimizerHyperparams>;
  maxSteps: number;
}

function defaultHp(fnId: TestFunctionId): Record<OptimizerId, OptimizerHyperparams> {
  const fn = TEST_FUNCTIONS[fnId];
  return Object.fromEntries(OPTIMIZER_IDS.map((id) => [id, hyperparamsFor(fn, id)])) as Record<OptimizerId, OptimizerHyperparams>;
}

/** Initial settings from `preset` (a function id) and embed `params` (fn, start="x,y", optimizers="sgd,adam", steps). */
export function initialSettings(preset?: string, params?: Readonly<Record<string, string>>): Settings {
  const fromParams = params?.fn ?? params?.function;
  const fnId: TestFunctionId = isTestFunctionId(fromParams) ? fromParams : isTestFunctionId(preset) ? preset : 'rosenbrock';
  const fn = TEST_FUNCTIONS[fnId];
  const parsedStart = parsePoint(params?.start);
  const requested = (params?.optimizers ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(isOptimizerId);
  const steps = Number(params?.steps);
  return {
    fnId,
    start: parsedStart ? clampToDomain(fn, parsedStart) : fn.defaultStart,
    enabled: requested.length > 0 ? Array.from(new Set(requested)) : [...DEFAULT_ENABLED],
    hp: defaultHp(fnId),
    maxSteps: Number.isFinite(steps) && steps >= 10 ? Math.min(2000, Math.floor(steps)) : DEFAULT_STEPS,
  };
}

function build(settings: Settings): PlaygroundState {
  const ordered = OPTIMIZER_IDS.filter((id) => settings.enabled.includes(id));
  return createPlayground(
    settings.fnId,
    settings.start,
    ordered.map((id) => ({ id, hp: settings.hp[id] })),
    settings.maxSteps,
  );
}

const lastLoss = (run: OptimizerRun) => run.losses[run.losses.length - 1];
const lastPoint = (run: OptimizerRun) => run.path[run.path.length - 1];

function describeState(state: PlaygroundState): string {
  if (state.runs.length === 0) return 'No optimizers selected.';
  const parts = state.runs.map((r) => `${LABEL[r.id]} f = ${formatNumber(lastLoss(r))}${r.status === 'running' ? '' : `, ${STATUS_TEXT[r.status]}`}`);
  return `Step ${state.step}. ${parts.join('; ')}.`;
}

export default function OptimizerPlayground({ mode, preset, params }: DemoProps) {
  const full = mode === 'full';
  const theme = useChartTheme();
  const uid = useId();
  const hintId = `${uid}-start-hint`;
  const [settings, setSettings] = useState<Settings>(() => initialSettings(preset, params));
  const [state, setState] = useState<PlaygroundState>(() => build(settings));
  const [editing, setEditing] = useState<OptimizerId>('adam');
  const { announcement, announce } = useAnnouncement();
  const fn = TEST_FUNCTIONS[settings.fnId];
  const done = isPlaygroundDone(state);

  const apply = useCallback((next: Settings) => {
    setSettings(next);
    setState(build(next));
  }, []);

  const playback = usePlayback({
    advance: (steps) => setState((s) => advancePlayground(s, steps)),
    done,
    stepsPerSecond: 40,
    reducedMotionSteps: 25,
  });

  // Announce once per user step, on pause and at the end of a run; never per frame.
  const lastAnnounced = useRef<string>('');
  useEffect(() => {
    if (playback.playing || state.step === 0) return;
    const key = `${state.step}:${done}`;
    if (lastAnnounced.current === key) return;
    lastAnnounced.current = key;
    announce(done ? `Finished. ${describeState(state)}` : describeState(state));
  }, [playback.playing, state, done, announce]);

  const reset = () => {
    lastAnnounced.current = '';
    apply(initialSettings(preset, params));
    announce('Reset to the starting settings.');
  };

  const changeFunction = (fnId: TestFunctionId) => {
    lastAnnounced.current = '';
    apply({ ...settings, fnId, start: TEST_FUNCTIONS[fnId].defaultStart, hp: defaultHp(fnId) });
    announce(`${TEST_FUNCTIONS[fnId].label} selected. ${TEST_FUNCTIONS[fnId].formula}.`);
  };

  const changeStart = (start: Point2) => {
    lastAnnounced.current = '';
    const clamped = clampToDomain(fn, start);
    apply({ ...settings, start: clamped });
    announce(`Start moved to x ${formatFixed(clamped[0])}, y ${formatFixed(clamped[1])}. Runs restarted.`);
  };

  const toggleOptimizer = (id: OptimizerId, on: boolean) => {
    lastAnnounced.current = '';
    const enabled = on ? [...settings.enabled, id] : settings.enabled.filter((e) => e !== id);
    apply({ ...settings, enabled });
  };

  const setHp = (id: OptimizerId, patch: Partial<OptimizerHyperparams>) => {
    lastAnnounced.current = '';
    apply({ ...settings, hp: { ...settings.hp, [id]: { ...settings.hp[id], ...patch } } });
  };

  const colorOf = (id: OptimizerId) => seriesColor(theme, OPTIMIZER_IDS.indexOf(id));
  const paths = state.runs.map((r) => ({ id: r.id, label: LABEL[r.id], color: colorOf(r.id), points: r.path, diverged: r.status === 'diverged' }));

  const gapLabel = fn.fMin === null ? 'f(x, y)' : 'f − f* (log scale)';
  const fMin = fn.fMin;
  const lossSeries = state.runs.map((r) => ({
    id: r.id,
    label: LABEL[r.id],
    color: colorOf(r.id),
    dashed: r.status === 'diverged',
    // Floor at 1e-12 so an exact optimum stays on the log axis.
    points: r.losses.map((v, i) => ({ x: i, y: fMin === null ? v : Math.max(1e-12, v - fMin) })),
  }));

  const best = state.runs.reduce<OptimizerRun | null>((b, r) => (b === null || lastLoss(r) < lastLoss(b) ? r : b), null);
  const editingInfo = OPTIMIZERS.find((o) => o.id === editing)!;
  const editingHp = settings.hp[editing];
  const empty = state.runs.length === 0;

  const controls = (
    <>
      <SelectField
        label="Test function"
        value={settings.fnId}
        options={TEST_FUNCTION_IDS.map((id) => ({ value: id, label: TEST_FUNCTIONS[id].label }))}
        onChange={changeFunction}
        description={full ? fn.formula : undefined}
      />
      <div className="flex flex-col gap-2">
        <PlaybackControls playback={playback} disabled={empty} />
        {full ? null : <p className={fieldHint}>{fn.formula}</p>}
      </div>
      {full ? (
        <>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1 text-sm font-medium text-slate-700 dark:text-slate-300">Optimizers</legend>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
              {OPTIMIZERS.map((o) => (
                <div key={o.id} className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="inline-block h-0.5 w-3 rounded" style={{ backgroundColor: colorOf(o.id) }} />
                  <CheckboxField label={o.label} checked={settings.enabled.includes(o.id)} onChange={(on) => toggleOptimizer(o.id, on)} />
                </div>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-col gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
            <SelectField
              label="Edit hyperparameters of"
              value={editing}
              options={OPTIMIZERS.map((o) => ({ value: o.id, label: o.label }))}
              onChange={setEditing}
            />
            <ParamSlider
              label={`${editingInfo.label} learning rate`}
              value={editingHp.lr}
              min={1e-5}
              max={2}
              scale="log"
              onChange={(lr) => setHp(editing, { lr })}
            />
            {editingInfo.uses.includes('momentum') ? (
              <ParamSlider label="Momentum μ" value={editingHp.momentum} min={0} max={0.99} step={0.01} onChange={(momentum) => setHp(editing, { momentum })} />
            ) : null}
            {editingInfo.uses.includes('rho') ? (
              <ParamSlider label="Decay ρ" value={editingHp.rho} min={0} max={0.999} step={0.001} onChange={(rho) => setHp(editing, { rho })} />
            ) : null}
            {editingInfo.uses.includes('beta1') ? (
              <ParamSlider label="β₁" value={editingHp.beta1} min={0} max={0.999} step={0.001} onChange={(beta1) => setHp(editing, { beta1 })} />
            ) : null}
            {editingInfo.uses.includes('beta2') ? (
              <ParamSlider label="β₂" value={editingHp.beta2} min={0.9} max={0.9999} step={0.0001} onChange={(beta2) => setHp(editing, { beta2 })} />
            ) : null}
            {editingInfo.uses.includes('weightDecay') ? (
              <ParamSlider
                label="Weight decay"
                value={editingHp.weightDecay}
                min={0}
                max={0.5}
                step={0.005}
                onChange={(weightDecay) => setHp(editing, { weightDecay })}
              />
            ) : null}
            {!settings.enabled.includes(editing) ? <p className={fieldHint}>{editingInfo.label} is not shown; tick it above to run it.</p> : null}
          </div>
        </>
      ) : null}
    </>
  );

  const details = (
    <DataTable
      caption={`Optimizer runs on ${fn.label}`}
      columns={[
        { key: 'opt', header: 'Optimizer', render: (r: OptimizerRun) => LABEL[r.id] },
        { key: 'lr', header: 'Learning rate', numeric: true, render: (r: OptimizerRun) => formatNumber(r.hp.lr) },
        { key: 'steps', header: 'Steps', numeric: true, render: (r: OptimizerRun) => formatInt(r.state.t) },
        { key: 'f', header: 'f', numeric: true, render: (r: OptimizerRun) => formatNumber(lastLoss(r)) },
        { key: 'pos', header: 'Position', render: (r: OptimizerRun) => `(${formatFixed(lastPoint(r)[0])}, ${formatFixed(lastPoint(r)[1])})` },
        { key: 'status', header: 'Status', render: (r: OptimizerRun) => STATUS_TEXT[r.status] },
      ]}
      rows={state.runs}
      rowKey={(r) => r.id}
      emptyMessage="No optimizers selected."
    />
  );

  return (
    <DemoFrame
      mode={mode}
      title="Optimizer playground"
      claim="The same gradient, used differently: compare how SGD, momentum and adaptive methods move across a 2D loss surface."
      onReset={reset}
      announcement={announcement}
      controls={controls}
      error={empty ? 'Select at least one optimizer to run.' : null}
      summary={
        <Readout
          items={[
            { label: 'Step', value: `${state.step} / ${settings.maxSteps}` },
            { label: 'Lowest f', value: best ? `${formatNumber(lastLoss(best))} (${LABEL[best.id]})` : '–' },
            ...(full
              ? [
                  { label: 'Start', value: `(${formatFixed(settings.start[0])}, ${formatFixed(settings.start[1])})` },
                  { label: 'Finished', value: `${state.runs.filter((r) => r.status !== 'running').length} of ${state.runs.length}` },
                ]
              : []),
          ]}
          note={full ? describeState(state) : undefined}
        />
      }
      details={details}
    >
      <div className="flex flex-col gap-3">
        <ContourPlot
          fn={fn}
          height={stageHeight(mode)}
          theme={theme}
          paths={paths}
          start={settings.start}
          onStartChange={changeStart}
          onRestart={() => {
            lastAnnounced.current = '';
            apply(settings);
            announce('Runs restarted from the start point.');
          }}
          resolution={full ? 72 : 48}
          hintId={hintId}
        />
        <p id={hintId} className={fieldHint}>
          Click the map, or focus the start marker and use the arrow keys, to move the start; Enter restarts the runs. × marks a global minimum.
          {full ? ' Dashed paths diverged.' : ''}
        </p>
        {!full && state.runs.length > 0 ? (
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300" aria-label="Legend">
            {state.runs.map((r) => (
              <li key={r.id} className="flex items-center gap-1">
                <span aria-hidden="true" className="inline-block h-0.5 w-3 rounded" style={{ backgroundColor: colorOf(r.id) }} />
                {LABEL[r.id]}
              </li>
            ))}
          </ul>
        ) : null}
        {full ? (
          <LineChart
            title={`Loss per step on ${fn.label}`}
            series={lossSeries}
            height={200}
            xLabel="Step"
            yLabel={gapLabel}
            yScale={fn.fMin === null ? 'linear' : 'log'}
            emptyMessage="Select an optimizer to see its loss curve."
            theme={theme}
          />
        ) : null}
      </div>
    </DemoFrame>
  );
}
