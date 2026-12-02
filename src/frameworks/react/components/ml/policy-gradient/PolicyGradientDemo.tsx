'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DemoProps } from '@/src/demos/types';
import {
  corridorValue,
  initReinforce,
  movingAverage,
  optimalCorridorPolicy,
  reinforceEpisodes,
  rollingVariance,
  sigmoid,
  type ReinforceParams,
  type ReinforceState,
} from '@/src/simulations/ml/policy-gradient';
import DemoFrame from '../shared/DemoFrame';
import PlaybackControls from '../shared/PlaybackControls';
import ParamSlider from '../shared/ParamSlider';
import Readout from '../shared/Readout';
import DataTable from '../shared/DataTable';
import { usePlayback } from '../shared/usePlayback';
import { useAnnouncement } from '../shared/useAnnouncement';
import { useChartTheme } from '../shared/useChartTheme';
import { secondaryButton, stageHeight } from '../shared/styles';
import { formatFixed, formatInt, formatNumber } from '../shared/format';
import LineChart, { type LineChartScales, type LineSeries } from '../shared/plot/LineChart';

const MAX_EPISODES = 1000;
const MAX_STEPS = 1000;
const SMOOTH = 20;
const VAR_WINDOW = 50;
const OPTIMUM = optimalCorridorPolicy();

function numParam(params: DemoProps['params'], key: string, min: number, max: number, fallback: number): number {
  const raw = params?.[key];
  if (raw === undefined) return fallback;
  const v = Number(raw);
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

function formatPow2(v: number): string {
  return `2^${formatFixed(Math.log2(v), 1)} (${formatNumber(v)})`;
}

const toPoints = (ys: readonly number[]) => ys.map((y, i) => ({ x: i + 1, y }));

export default function PolicyGradientDemo({ mode, params }: DemoProps) {
  const full = mode === 'full';
  const theme = useChartTheme();
  const [seed, setSeed] = useState(() => Math.round(numParam(params, 'seed', 0, 1e9, 1)));
  const [initialP, setInitialP] = useState(() => numParam(params, 'p', 0.05, 0.95, 0.1));
  const [alphaPlain, setAlphaPlain] = useState(2 ** -12);
  const [alphaBaseline, setAlphaBaseline] = useState(2 ** -9);
  const [alphaW, setAlphaW] = useState(0.1);
  const [state, setState] = useState<ReinforceState>(() => initReinforce(seed, initialP));
  const { announcement, announce } = useAnnouncement();
  const pendingAnnounce = useRef(false);

  const rlParams: ReinforceParams = useMemo(
    () => ({ alphaPlain, alphaBaseline, alphaW, maxSteps: MAX_STEPS }),
    [alphaPlain, alphaBaseline, alphaW],
  );
  const done = state.episode >= MAX_EPISODES;

  const advance = useCallback(
    (steps: number) => setState((s) => reinforceEpisodes(s, rlParams, Math.min(steps, MAX_EPISODES - s.episode))),
    [rlParams],
  );
  const playback = usePlayback({ advance, done, stepsPerSecond: 15, reducedMotionSteps: 50 });

  const pPlain = sigmoid(state.plain.theta);
  const pBase = sigmoid(state.baseline.theta);
  const recentMean = (xs: readonly number[]) => {
    const r = xs.slice(-50);
    return r.length ? r.reduce((a, b) => a + b, 0) / r.length : Number.NaN;
  };

  const progressText = () =>
    `Episode ${state.episode}. p(right): ${formatFixed(pPlain, 3)} without baseline, ${formatFixed(pBase, 3)} with baseline (best ${formatFixed(OPTIMUM.p, 3)}).`;

  useEffect(() => {
    if (!pendingAnnounce.current) return;
    pendingAnnounce.current = false;
    announce(progressText());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const wasDone = useRef(false);
  useEffect(() => {
    if (done && !wasDone.current) {
      pendingAnnounce.current = false;
      announce(`Training finished after ${MAX_EPISODES} episodes. ${progressText()}`);
    }
    wasDone.current = done;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  const restart = (nextSeed: number, nextP: number, message?: string) => {
    playback.pause();
    setState(initReinforce(nextSeed, nextP));
    if (message) announce(message);
  };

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

  const series = useMemo(() => {
    const learning: LineSeries[] = [
      { id: 'plain', label: 'REINFORCE', points: toPoints(movingAverage(state.plain.returns, SMOOTH)), color: 0 },
      { id: 'base', label: 'REINFORCE + baseline', points: toPoints(movingAverage(state.baseline.returns, SMOOTH)), color: 1 },
    ];
    const probs: LineSeries[] = [
      { id: 'plain', label: 'REINFORCE', points: toPoints(state.plain.probs), color: 0 },
      { id: 'base', label: 'REINFORCE + baseline', points: toPoints(state.baseline.probs), color: 1 },
    ];
    const variance: LineSeries[] = [
      { id: 'raw', label: 'Without baseline', points: toPoints(rollingVariance(state.baseline.gradRaw, VAR_WINDOW)), color: 0 },
      { id: 'base', label: 'With learned baseline', points: toPoints(rollingVariance(state.baseline.gradBaseline, VAR_WINDOW)), color: 1 },
    ];
    return { learning, probs, variance };
  }, [state]);

  const valueCurve: LineSeries[] = useMemo(() => {
    const pts = Array.from({ length: 91 }, (_, i) => {
      const p = 0.05 + (0.9 * i) / 90;
      return { x: p, y: corridorValue(p) };
    });
    return [{ id: 'j', label: 'Exact value J(p)', points: pts, color: 2 }];
  }, []);

  const hLine = (value: number, label: string) =>
    function referenceLine({ y, width }: LineChartScales): ReactNode {
      const yy = y(value);
      if (!Number.isFinite(yy)) return null;
      return (
        <g aria-hidden="true">
          <line x1={0} x2={width} y1={yy} y2={yy} stroke={theme.ink.secondary} strokeDasharray="4 4" />
          <text x={width - 4} y={yy - 4} textAnchor="end" fill={theme.ink.secondary} style={{ fontSize: 10 }}>
            {label}
          </text>
        </g>
      );
    };

  const tableRows = useMemo(() => {
    const rows: { ep: number }[] = [];
    for (let ep = 25; ep <= state.episode; ep += 25) rows.push({ ep });
    return rows;
  }, [state.episode]);
  const smoothPlain = useMemo(() => movingAverage(state.plain.returns, 25), [state.plain.returns]);
  const smoothBase = useMemo(() => movingAverage(state.baseline.returns, 25), [state.baseline.returns]);

  const truncated = state.plain.truncated + state.baseline.truncated;
  const empty = 'Press Step or Play to run the first episode.';

  const controls = (
    <>
      <PlaybackControls playback={userPlayback} stepLabel="One episode">
        <button
          type="button"
          className={secondaryButton}
          disabled={done}
          onClick={() => {
            pendingAnnounce.current = true;
            playback.runSteps(200);
          }}
        >
          +200 episodes
        </button>
      </PlaybackControls>
      {full ? (
        <>
          <ParamSlider
            label="Initial p(right)"
            value={initialP}
            min={0.05}
            max={0.95}
            step={0.05}
            onChange={(v) => {
              setInitialP(v);
              restart(seed, v);
            }}
            format={(v) => formatFixed(v, 2)}
            description="Both agents start from this policy. Changing it restarts training."
          />
          <ParamSlider
            label="Step size αθ, no baseline"
            value={alphaPlain}
            min={2 ** -16}
            max={2 ** -6}
            scale="log"
            logSteps={100}
            onChange={setAlphaPlain}
            format={formatPow2}
          />
          <ParamSlider
            label="Step size αθ, with baseline"
            value={alphaBaseline}
            min={2 ** -14}
            max={2 ** -4}
            scale="log"
            logSteps={100}
            onChange={setAlphaBaseline}
            format={formatPow2}
          />
          <ParamSlider
            label="Baseline step size αw"
            value={alphaW}
            min={0.01}
            max={1}
            step={0.01}
            onChange={setAlphaW}
            format={(v) => formatFixed(v, 2)}
            description="Fraction the baseline moves toward each episode's mean return-to-go."
          />
          <button
            type="button"
            className={secondaryButton}
            onClick={() => {
              const next = (seed + 1) % 1_000_000_000;
              setSeed(next);
              restart(next, initialP, `New seed ${next}. Training restarted.`);
            }}
          >
            New seed ({seed + 1})
          </button>
        </>
      ) : null}
    </>
  );

  const learningChart = (
    <LineChart
      title={`Learning curve: return per episode, moving average over ${SMOOTH} episodes. Dashed line: best possible expected return.`}
      series={series.learning}
      height={full ? 220 : stageHeight(mode)}
      xLabel="Episode"
      yLabel="Return"
      formatX={(v) => formatInt(v)}
      emptyMessage={empty}
      overlay={hLine(OPTIMUM.value, `best ${formatFixed(OPTIMUM.value, 1)}`)}
    />
  );

  return (
    <DemoFrame
      mode={mode}
      title="Policy gradient: REINFORCE on the short corridor"
      claim="Subtracting a learned baseline leaves the policy gradient unbiased but shrinks its variance, so REINFORCE can take bigger steps toward the best stochastic policy."
      onReset={() => restart(seed, initialP, 'Training reset to episode 0.')}
      announcement={announcement}
      controls={controls}
      summary={
        <Readout
          items={[
            { label: 'Episode', value: `${formatInt(state.episode)} / ${formatInt(MAX_EPISODES)}` },
            { label: 'p(right), REINFORCE', value: formatFixed(pPlain, 3) },
            { label: 'p(right), + baseline', value: formatFixed(pBase, 3) },
            { label: 'Best p(right)', value: formatFixed(OPTIMUM.p, 3) },
          ]}
          note={
            state.episode === 0
              ? `Every step costs −1; in the second cell left and right are swapped. The best policy picks right with p ≈ ${formatFixed(OPTIMUM.p, 3)} for an expected return of ${formatFixed(OPTIMUM.value, 2)}.`
              : `Mean return over the last 50 episodes: ${formatNumber(recentMean(state.plain.returns))} without baseline, ${formatNumber(recentMean(state.baseline.returns))} with baseline (best ${formatFixed(OPTIMUM.value, 2)}).${truncated > 0 ? ` ${truncated} episodes hit the ${MAX_STEPS}-step cap.` : ''}`
          }
        />
      }
      details={
        full ? (
          <DataTable
            caption="Training progress every 25 episodes (returns averaged over the previous 25)"
            columns={[
              { key: 'ep', header: 'Episode', numeric: true, render: (r) => formatInt(r.ep) },
              { key: 'pp', header: 'p(right), REINFORCE', numeric: true, render: (r) => formatFixed(state.plain.probs[r.ep - 1], 3) },
              { key: 'pb', header: 'p(right), + baseline', numeric: true, render: (r) => formatFixed(state.baseline.probs[r.ep - 1], 3) },
              { key: 'rp', header: 'Return, REINFORCE', numeric: true, render: (r) => formatNumber(smoothPlain[r.ep - 1]) },
              { key: 'rb', header: 'Return, + baseline', numeric: true, render: (r) => formatNumber(smoothBase[r.ep - 1]) },
            ]}
            rows={tableRows}
            rowKey={(r) => String(r.ep)}
            emptyMessage="No episodes yet."
          />
        ) : undefined
      }
      detailsLabel="Show training progress as a table"
    >
      {full ? (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="min-w-0">{learningChart}</div>
          <div className="min-w-0">
            <LineChart
              title="Probability of choosing right after each episode. Dashed line: the optimum."
              series={series.probs}
              height={220}
              xLabel="Episode"
              yLabel="p(right)"
              yDomain={[0, 1]}
              formatX={(v) => formatInt(v)}
              formatY={(v) => formatFixed(v, 1)}
              emptyMessage={empty}
              overlay={hLine(OPTIMUM.p, `p* ${formatFixed(OPTIMUM.p, 2)}`)}
            />
          </div>
          <div className="min-w-0">
            <LineChart
              title={`Variance of the per-episode gradient estimate over the last ${VAR_WINDOW} episodes, with and without the baseline, measured on the same episodes of the baseline agent.`}
              series={series.variance}
              height={220}
              xLabel="Episode"
              yLabel="Gradient variance"
              yScale="log"
              formatX={(v) => formatInt(v)}
              emptyMessage="Run at least two episodes to estimate a variance."
            />
          </div>
          <div className="min-w-0">
            <LineChart
              title="Exact expected return J(p) of the policy 'right with probability p', with both agents' current p marked."
              series={valueCurve}
              height={220}
              xLabel="p(right)"
              yLabel="J(p)"
              yDomain={[-80, -10]}
              formatX={(v) => formatFixed(v, 1)}
              legend={false}
              overlay={({ x, y }) => (
                <g aria-hidden="true">
                  {[
                    { p: pPlain, i: 0 },
                    { p: pBase, i: 1 },
                  ].map(({ p, i }) => {
                    const v = Math.max(-80, corridorValue(p));
                    return <circle key={i} cx={x(p)} cy={y(v)} r={5} fill={theme.series[i]} stroke={theme.ink.surface} strokeWidth={2} />;
                  })}
                </g>
              )}
            />
          </div>
        </div>
      ) : (
        learningChart
      )}
    </DemoFrame>
  );
}
