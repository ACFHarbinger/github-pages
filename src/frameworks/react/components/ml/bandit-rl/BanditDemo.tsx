'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DemoProps } from '@/src/demos/types';
import {
  ALGO_LABELS,
  BANDIT_ALGOS,
  advanceBandit,
  initBandit,
  makeArms,
  posterior,
  posteriorPdf,
  pullFractions,
  validateConfig,
  type ArmKind,
  type BanditConfig,
  type BanditRunState,
} from '@/src/simulations/ml/bandit-rl';
import DemoFrame from '../shared/DemoFrame';
import PlaybackControls from '../shared/PlaybackControls';
import ParamSlider from '../shared/ParamSlider';
import Readout from '../shared/Readout';
import DataTable from '../shared/DataTable';
import { ChoiceGroup, SelectField, type Option } from '../shared/fields';
import { usePlayback } from '../shared/usePlayback';
import { useAnnouncement } from '../shared/useAnnouncement';
import { useChartTheme } from '../shared/useChartTheme';
import { secondaryButton, stageHeight } from '../shared/styles';
import { formatFixed, formatInt, formatNumber, formatPercent } from '../shared/format';
import LineChart, { type LineSeries } from '../shared/plot/LineChart';
import Heatmap from '../shared/plot/Heatmap';
import { sequentialColor } from '../shared/plot/colorScales';

/** Pulls per playback step. */
const PULLS_PER_STEP = 10;
const MAX_ARMS = 8;

const KIND_OPTIONS: readonly Option<ArmKind>[] = [
  { value: 'bernoulli', label: 'Bernoulli' },
  { value: 'gaussian', label: 'Gaussian' },
];

const HORIZON_OPTIONS: readonly Option<string>[] = [
  { value: '500', label: '500 pulls' },
  { value: '1000', label: '1,000 pulls' },
  { value: '2000', label: '2,000 pulls' },
];

function intParam(params: DemoProps['params'], key: string, min: number, max: number, fallback: number): number {
  const raw = params?.[key];
  if (raw === undefined) return fallback;
  const v = Math.round(Number(raw));
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

function parseMeans(raw: string | undefined): number[] | null {
  if (raw === undefined) return null;
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .map(Number);
}

export default function BanditDemo({ mode, preset, params }: DemoProps) {
  const full = mode === 'full';
  const theme = useChartTheme();
  const customMeans = useMemo(() => parseMeans(params?.means), [params?.means]);
  const initialKind: ArmKind = preset === 'gaussian' || params?.kind === 'gaussian' ? 'gaussian' : 'bernoulli';

  const [kind, setKind] = useState<ArmKind>(initialKind);
  const [k, setK] = useState(() => (customMeans ? Math.min(MAX_ARMS, customMeans.length) : intParam(params, 'arms', 2, MAX_ARMS, 5)));
  const [seed, setSeed] = useState(() => intParam(params, 'seed', 0, 1e9, 7));
  const [horizon, setHorizon] = useState(() => intParam(params, 'horizon', 100, 2000, 1000));
  const [runs, setRuns] = useState(() => intParam(params, 'runs', 1, 30, full ? 20 : 10));
  const [epsilon, setEpsilon] = useState(0.1);
  const [useCustom, setUseCustom] = useState(customMeans !== null);

  const config: BanditConfig = useMemo(
    () => ({
      kind,
      means: useCustom && customMeans ? customMeans.slice(0, MAX_ARMS) : makeArms(kind, k, seed),
      horizon,
      runs,
      epsilon,
      seed,
    }),
    [kind, k, seed, horizon, runs, epsilon, useCustom, customMeans],
  );
  const error = validateConfig(config);
  const [state, setState] = useState<BanditRunState>(() => initBandit(config));
  const { announcement, announce } = useAnnouncement();
  const pendingAnnounce = useRef(false);

  // Any configuration change restarts the runs.
  const configKey = `${config.kind}|${config.means.join(',')}|${config.horizon}|${config.runs}|${config.epsilon}|${config.seed}`;
  const lastKey = useRef(configKey);
  useEffect(() => {
    if (lastKey.current === configKey) return;
    lastKey.current = configKey;
    setState(error ? initBandit({ ...config, means: [0, 0] }) : initBandit(config));
  }, [configKey, config, error]);

  const done = Boolean(error) || state.t >= config.horizon;
  const advance = useCallback(
    (steps: number) => {
      if (error) return;
      setState((s) => advanceBandit(config, s, steps * PULLS_PER_STEP));
    },
    [config, error],
  );
  const playback = usePlayback({ advance, done, stepsPerSecond: 10, reducedMotionSteps: 10 });

  const regretAt = (algo: (typeof BANDIT_ALGOS)[number]) => state.curves[algo][state.t - 1] ?? 0;
  const summaryText = () =>
    BANDIT_ALGOS.map((a) => `${ALGO_LABELS[a]} ${formatNumber(regretAt(a))}`).join(', ');

  useEffect(() => {
    if (!pendingAnnounce.current) return;
    pendingAnnounce.current = false;
    announce(`${formatInt(state.t)} pulls. Average regret: ${summaryText()}.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const wasDone = useRef(false);
  useEffect(() => {
    const finished = !error && state.t >= config.horizon;
    if (finished && !wasDone.current) {
      pendingAnnounce.current = false;
      announce(`Finished ${formatInt(config.horizon)} pulls over ${config.runs} runs. Average regret: ${summaryText()}.`);
    }
    wasDone.current = finished;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.t, config.horizon, error]);

  const userPlayback = {
    ...playback,
    step: () => {
      pendingAnnounce.current = true;
      playback.step();
    },
    play: () => {
      if (playback.reducedMotion) pendingAnnounce.current = true;
      playback.play();
    },
    toggle: () => {
      if (playback.reducedMotion) pendingAnnounce.current = true;
      playback.toggle();
    },
  };

  const onReset = () => {
    playback.pause();
    setState(initBandit(error ? { ...config, means: [0, 0] } : config));
    announce('Runs reset to zero pulls.');
  };

  const bestMean = error ? Number.NaN : Math.max(...config.means);
  const bestArm = error ? -1 : config.means.indexOf(bestMean);

  const regretSeries: LineSeries[] = BANDIT_ALGOS.map((algo, i) => ({
    id: algo,
    label: ALGO_LABELS[algo],
    points: state.curves[algo].map((y, t) => ({ x: t + 1, y })),
    color: i,
  }));

  // Thompson posteriors for run 1.
  const posteriorSeries: LineSeries[] = useMemo(() => {
    if (error || !full) return [];
    const agent = state.agents.thompson[0];
    const lo = config.kind === 'bernoulli' ? 0 : Math.min(...config.means) - 2.5;
    const hi = config.kind === 'bernoulli' ? 1 : Math.max(...config.means) + 2.5;
    const xs = Array.from({ length: 121 }, (_, i) => lo + ((hi - lo) * i) / 120);
    return config.means.map((_, arm) => {
      const p = posterior(config.kind, agent.counts[arm], agent.sums[arm]);
      return { id: `arm${arm}`, label: `Arm ${arm + 1}`, points: xs.map((x) => ({ x, y: Math.min(posteriorPdf(p, x), 60) })), color: arm };
    });
  }, [state, config, error, full]);

  const fractions = error ? [] : pullFractions(state);
  const armLabels = config.means.map((_, i) => `Arm ${i + 1}`);

  const controls = (
    <>
      <PlaybackControls playback={userPlayback} stepLabel={`${PULLS_PER_STEP} pulls`} disabled={Boolean(error)}>
        <button
          type="button"
          className={secondaryButton}
          disabled={done}
          onClick={() => {
            pendingAnnounce.current = true;
            playback.runSteps(Math.ceil((config.horizon - state.t) / PULLS_PER_STEP));
          }}
        >
          Run to end
        </button>
      </PlaybackControls>
      <ChoiceGroup
        label="Reward type"
        value={kind}
        options={KIND_OPTIONS}
        onChange={(v) => {
          playback.pause();
          setKind(v);
          setUseCustom(false);
          announce(`${v === 'bernoulli' ? 'Bernoulli' : 'Gaussian'} arms. Runs restarted.`);
        }}
      />
      {full ? (
        <>
          <ParamSlider
            label="Arms k"
            value={k}
            min={2}
            max={MAX_ARMS}
            step={1}
            onChange={(v) => {
              playback.pause();
              setK(v);
              setUseCustom(false);
            }}
            format={(v) => formatInt(v)}
          />
          <ParamSlider
            label="Runs averaged"
            value={runs}
            min={1}
            max={30}
            step={1}
            onChange={(v) => {
              playback.pause();
              setRuns(v);
            }}
            format={(v) => formatInt(v)}
            description="Independent seeded runs on the same arms; curves show their average."
          />
          <ParamSlider
            label="ε for ε-greedy"
            value={epsilon}
            min={0}
            max={0.5}
            step={0.01}
            onChange={(v) => {
              playback.pause();
              setEpsilon(v);
            }}
            format={(v) => formatFixed(v, 2)}
          />
          <SelectField
            label="Horizon"
            value={String(horizon)}
            options={HORIZON_OPTIONS}
            onChange={(v) => {
              playback.pause();
              setHorizon(Number(v));
            }}
          />
          <button
            type="button"
            className={secondaryButton}
            onClick={() => {
              playback.pause();
              setUseCustom(false);
              setSeed((s) => (s + 1) % 1_000_000_000);
              announce('New random arms drawn. Runs restarted.');
            }}
          >
            New arms (seed {seed + 1})
          </button>
        </>
      ) : null}
    </>
  );

  const readoutItems = [
    { label: 'Pulls per run', value: `${formatInt(state.t)} / ${formatInt(config.horizon)}` },
    ...BANDIT_ALGOS.map((algo) => ({ label: `Regret, ${ALGO_LABELS[algo]}`, value: formatNumber(regretAt(algo)) })),
  ];

  return (
    <DemoFrame
      mode={mode}
      title="Multi-armed bandits: ε-greedy, UCB1 and Thompson sampling"
      claim="Optimism (UCB1) and posterior sampling (Thompson) keep regret growing roughly logarithmically, while fixed-ε exploration keeps paying for random pulls forever."
      onReset={onReset}
      announcement={announcement}
      error={error}
      controls={controls}
      summary={
        <Readout
          items={readoutItems}
          note={
            error
              ? undefined
              : `${config.means.length} ${config.kind} arms, best is arm ${bestArm + 1} (mean ${formatFixed(bestMean, 3)}). Regret = Σ (best mean − pulled arm's mean), averaged over ${config.runs} runs.`
          }
        />
      }
      details={
        error ? undefined : (
          <DataTable
            caption="Arms, true means and share of pulls per algorithm (average over runs)"
            columns={[
              { key: 'arm', header: 'Arm', render: (row) => `Arm ${row.arm + 1}${row.arm === bestArm ? ' (best)' : ''}` },
              { key: 'mean', header: 'True mean', numeric: true, render: (row) => formatFixed(row.mean, 3) },
              ...BANDIT_ALGOS.map((algo, ai) => ({
                key: algo,
                header: ALGO_LABELS[algo],
                numeric: true,
                render: (row: { arm: number }) => formatPercent(fractions[ai]?.[row.arm] ?? 0),
              })),
            ]}
            rows={config.means.map((mean, arm) => ({ arm, mean }))}
            rowKey={(row) => String(row.arm)}
          />
        )
      }
      detailsLabel="Show arms and pull shares as a table"
    >
      <div className="flex flex-col gap-4">
        <LineChart
          title="Average cumulative regret against pulls"
          series={error ? [] : regretSeries}
          height={full ? 260 : stageHeight(mode)}
          xLabel="Pull"
          yLabel="Cumulative regret"
          formatX={(v) => formatInt(v)}
          emptyMessage={error ? 'Fix the arm settings to run the bandits.' : 'Press Play or Step to start pulling arms.'}
        />
        {full && !error ? (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="min-w-0">
              <h3 className="mb-1 text-sm font-medium text-slate-700 dark:text-slate-300">Share of pulls per arm</h3>
              <Heatmap
                title="Share of pulls per arm for each algorithm"
                values={fractions}
                color={sequentialColor(theme, [0, 1])}
                rowLabels={BANDIT_ALGOS.map((a) => ALGO_LABELS[a])}
                colLabels={armLabels}
                rowTitle="Algorithm"
                colTitle="Arm"
                showValues
                formatValue={(v) => `${Math.round(v * 100)}%`}
                interactive
                maxCellSize={48}
              />
            </div>
            <div className="min-w-0">
              <h3 className="mb-1 text-sm font-medium text-slate-700 dark:text-slate-300">Thompson posteriors (run 1)</h3>
              <LineChart
                title={`Thompson sampling posterior density per arm, run 1, after ${state.t} pulls. Dashed lines mark the true means.`}
                series={posteriorSeries}
                height={200}
                xLabel={config.kind === 'bernoulli' ? 'Success probability' : 'Mean reward'}
                yLabel="Density"
                formatX={(v) => formatFixed(v, 2)}
                overlay={({ x, height }) => (
                  <g aria-hidden="true">
                    {config.means.map((m, arm) => (
                      <line key={arm} x1={x(m)} x2={x(m)} y1={0} y2={height} stroke={theme.series[arm] ?? theme.ink.secondary} strokeDasharray="3 3" strokeWidth={1.5} />
                    ))}
                  </g>
                )}
              />
            </div>
          </div>
        ) : null}
      </div>
    </DemoFrame>
  );
}
