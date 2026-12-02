'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DemoProps } from '@/src/demos/types';
import {
  ACTION_NAMES,
  countKind,
  findStart,
  greedyPolicy,
  initQLearning,
  initValueIteration,
  isDecisionState,
  isPresetId,
  isTerminalKind,
  makePreset,
  qGreedyPolicy,
  qLearningSteps,
  qStateValues,
  setCell,
  backupNext,
  sweepOnce,
  toCell,
  toIndex,
  type Action,
  type CellKind,
  type GridPresetId,
  type GridWorld,
  type QLearningParams,
  type QLearningState,
  type ValueIterationState,
} from '@/src/simulations/ml/gridworld-rl';
import DemoFrame from '../shared/DemoFrame';
import PlaybackControls from '../shared/PlaybackControls';
import ParamSlider from '../shared/ParamSlider';
import Readout from '../shared/Readout';
import DataTable from '../shared/DataTable';
import { ChoiceGroup, SelectField, type Option } from '../shared/fields';
import { usePlayback } from '../shared/usePlayback';
import { useAnnouncement } from '../shared/useAnnouncement';
import { useChartTheme } from '../shared/useChartTheme';
import { stageHeight, secondaryButton } from '../shared/styles';
import { formatFixed, formatInt, formatNumber, formatSigned } from '../shared/format';
import { readableTextOn } from '../shared/theme';
import Heatmap, { type HeatCell, type HeatmapCellInfo } from '../shared/plot/Heatmap';
import LineChart, { type LineSeries } from '../shared/plot/LineChart';
import { divergingColor } from '../shared/plot/colorScales';

type Algo = 'vi' | 'q';
type Granularity = 'state' | 'sweep';
type Brush = 'wall' | 'empty' | 'goal' | 'pit' | 'start';

const TOLERANCE = 1e-4;
const MAX_EPISODES = 2000;
const SEED = 1;

const PRESET_OPTIONS: readonly Option<GridPresetId>[] = [
  { value: 'classic', label: '4x3 world (Russell & Norvig)' },
  { value: 'cliff', label: 'Cliff-style corridor' },
  { value: 'open', label: '5x5 room' },
];

const ALGO_OPTIONS: readonly Option<Algo>[] = [
  { value: 'vi', label: 'Value iteration' },
  { value: 'q', label: 'Q-learning' },
];

const GRANULARITY_OPTIONS: readonly Option<Granularity>[] = [
  { value: 'state', label: 'One state' },
  { value: 'sweep', label: 'Full sweep' },
];

const BRUSH_OPTIONS: readonly Option<Brush>[] = [
  { value: 'wall', label: 'Wall' },
  { value: 'empty', label: 'Empty' },
  { value: 'goal', label: 'Goal' },
  { value: 'pit', label: 'Pit' },
  { value: 'start', label: 'Start' },
];

function numParam(params: DemoProps['params'], key: string, min: number, max: number, fallback: number): number {
  const raw = params?.[key];
  if (raw === undefined) return fallback;
  const v = Number(raw);
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

function cellName(row: number, col: number): string {
  return `row ${row + 1}, column ${col + 1}`;
}

function kindLabel(grid: GridWorld, kind: CellKind): string {
  switch (kind) {
    case 'wall':
      return 'wall';
    case 'goal':
      return `goal (${formatSigned(grid.goalReward)} on entry)`;
    case 'pit':
      return `pit (${formatSigned(grid.pitReward)} on entry)`;
    case 'start':
      return 'start';
    default:
      return 'empty';
  }
}

/** Arrow pointing in the direction of `action`, centred in the cell. */
function PolicyArrow({ cell, action, color }: { cell: HeatmapCellInfo; action: Action; color: string }) {
  const L = cell.size * 0.3;
  const cx = cell.x + cell.size / 2;
  const cy = cell.y + cell.size / 2;
  return (
    <g transform={`translate(${cx},${cy}) rotate(${action * 90})`} fill={color} stroke={color} data-arrow={ACTION_NAMES[action]}>
      <line x1={0} y1={L * 0.75} x2={0} y2={-L * 0.3} strokeWidth={Math.max(1.5, cell.size / 20)} strokeLinecap="round" />
      <polygon points={`0,${-L} ${-L * 0.5},${-L * 0.25} ${L * 0.5},${-L * 0.25}`} stroke="none" />
    </g>
  );
}

export default function GridworldDemo({ mode, preset, params }: DemoProps) {
  const full = mode === 'full';
  const theme = useChartTheme();
  const initialPreset: GridPresetId = isPresetId(preset) ? preset : 'classic';
  const initialAlgo: Algo = params?.algo === 'q' || params?.algo === 'q-learning' ? 'q' : 'vi';

  const [presetId, setPresetId] = useState<GridPresetId>(initialPreset);
  const [grid, setGrid] = useState<GridWorld>(() => {
    const g = makePreset(initialPreset);
    return { ...g, slip: numParam(params, 'slip', 0, 1, g.slip) };
  });
  const [algo, setAlgo] = useState<Algo>(initialAlgo);
  const [granularity, setGranularity] = useState<Granularity>(full ? 'state' : 'sweep');
  const [gamma, setGamma] = useState(() => numParam(params, 'gamma', 0, 0.999, 0.9));
  const [alpha, setAlpha] = useState(0.5);
  const [epsilon, setEpsilon] = useState(0.1);
  const [brush, setBrush] = useState<Brush>('wall');
  const [vi, setVi] = useState<ValueIterationState>(() => initValueIteration(grid));
  const [ql, setQl] = useState<QLearningState>(() => initQLearning(grid, SEED));
  const [active, setActive] = useState<HeatCell | null>(null);
  const { announcement, announce } = useAnnouncement();
  const pendingAnnounce = useRef(false);

  const qParams: QLearningParams = useMemo(
    () => ({ alpha, gamma, epsilon, maxEpisodeSteps: grid.rows * grid.cols * 8 }),
    [alpha, gamma, epsilon, grid.rows, grid.cols],
  );

  const hasStart = findStart(grid) !== null;
  const error = algo === 'q' && !hasStart ? 'Q-learning needs a start cell. Choose the Start brush and place one on the grid.' : null;
  const done = algo === 'vi' ? vi.converged : !hasStart || ql.episode >= MAX_EPISODES;

  const advance = useCallback(
    (steps: number) => {
      if (algo === 'vi') {
        setVi((s) => {
          let next = s;
          for (let i = 0; i < steps && !next.converged; i += 1)
            next = granularity === 'state' ? backupNext(grid, next, gamma, TOLERANCE) : sweepOnce(grid, next, gamma, TOLERANCE);
          return next;
        });
      } else {
        setQl((s) => qLearningSteps(grid, s, qParams, steps));
      }
    },
    [algo, granularity, grid, gamma, qParams],
  );

  const playback = usePlayback({
    advance,
    done,
    stepsPerSecond: algo === 'vi' ? (granularity === 'state' ? 6 : 2) : 20,
    reducedMotionSteps: algo === 'vi' ? (granularity === 'state' ? 10 : 5) : 200,
  });

  // Announce once after a user-initiated step or batch, never during autoplay.
  const userPlayback = useMemo(
    () => ({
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
    }),
    [playback],
  );

  const resetLearning = useCallback((g: GridWorld) => {
    setVi(initValueIteration(g));
    setQl(initQLearning(g, SEED));
  }, []);

  const describeProgress = useCallback((): string => {
    if (algo === 'vi') {
      if (vi.last && granularity === 'state') {
        const { row, col } = toCell(grid, vi.last.state);
        return `Backed up ${cellName(row, col)}: V went from ${formatFixed(vi.last.before, 3)} to ${formatFixed(vi.last.after, 3)}, best move ${ACTION_NAMES[vi.last.best]}.`;
      }
      const delta = vi.deltas[vi.deltas.length - 1];
      return `Sweep ${vi.sweep} done, largest change ${delta === undefined ? 'n/a' : formatNumber(delta)}.`;
    }
    const last = ql.last;
    const move = last ? `Moved ${ACTION_NAMES[last.action]}${last.explored ? ' (exploring)' : ''}, reward ${formatSigned(last.reward)}. ` : '';
    return `${move}Step ${formatInt(ql.totalSteps)}, episode ${ql.episode + 1}.`;
  }, [algo, granularity, grid, vi, ql]);

  useEffect(() => {
    if (!pendingAnnounce.current) return;
    pendingAnnounce.current = false;
    announce(describeProgress());
  }, [vi, ql, announce, describeProgress]);

  // Announce convergence once when it happens.
  const wasConverged = useRef(vi.converged);
  useEffect(() => {
    if (algo === 'vi' && vi.converged && !wasConverged.current && vi.sweep > 0) {
      announce(`Value iteration converged after ${vi.sweep} sweeps (largest change below ${formatNumber(TOLERANCE)}).`);
    }
    wasConverged.current = vi.converged;
  }, [algo, vi.converged, vi.sweep, announce]);

  const applyGrid = (next: GridWorld, message: string) => {
    playback.pause();
    setGrid(next);
    resetLearning(next);
    announce(message);
  };

  const onCellActivate = (cell: HeatCell) => {
    const current = grid.cells[cell.row][cell.col];
    const target: CellKind = full ? brush : current === 'wall' ? 'empty' : current === 'empty' ? 'wall' : current;
    if (target === current) {
      announce(`${cellName(cell.row, cell.col)} is already ${kindLabel(grid, current)}.`);
      return;
    }
    applyGrid(setCell(grid, cell.row, cell.col, target), `${cellName(cell.row, cell.col)} set to ${kindLabel(grid, target)}. Values reset.`);
  };

  const onReset = () => {
    playback.pause();
    const g = makePreset(presetId);
    setGrid(g);
    resetLearning(g);
    setActive(null);
    announce('Grid and learning reset.');
  };

  const changePreset = (id: GridPresetId) => {
    setPresetId(id);
    const g = makePreset(id);
    setActive(null);
    applyGrid(g, `Loaded the ${PRESET_OPTIONS.find((o) => o.value === id)?.label ?? id}. Values reset.`);
  };

  const changeAlgo = (next: Algo) => {
    playback.pause();
    setAlgo(next);
    announce(next === 'vi' ? 'Value iteration selected.' : 'Q-learning selected.');
  };

  const changeMdp = (patch: Partial<GridWorld>) => {
    playback.pause();
    const g = { ...grid, ...patch };
    setGrid(g);
    resetLearning(g);
  };

  // What the grid shows.
  const displayValues = algo === 'vi' ? vi.values : qStateValues(grid, ql.q);
  const policy = algo === 'vi' ? (vi.sweep > 0 || vi.last ? greedyPolicy(grid, vi.values, gamma) : []) : qGreedyPolicy(grid, ql.q);
  let maxAbs = 0;
  displayValues.forEach((v, s) => {
    if (isDecisionState(grid, s)) maxAbs = Math.max(maxAbs, Math.abs(v));
  });
  const color = divergingColor(theme, maxAbs > 0 ? maxAbs : 1);
  const matrix = grid.cells.map((row, r) =>
    row.map((kind, c) => {
      if (kind === 'wall') return Number.NaN;
      if (kind === 'goal') return grid.goalReward + grid.stepReward;
      if (kind === 'pit') return grid.pitReward + grid.stepReward;
      return displayValues[toIndex(grid, r, c)];
    }),
  );

  const stage = stageHeight(mode);
  const maxCellSize = Math.max(18, Math.min(64, Math.floor((stage - 28) / grid.rows)));
  const lastBackup = algo === 'vi' && granularity === 'state' ? vi.last?.state ?? null : null;

  const renderOverlay = (cell: HeatmapCellInfo) => {
    const s = toIndex(grid, cell.row, cell.col);
    const kind = grid.cells[cell.row][cell.col];
    const ink = kind === 'wall' ? theme.ink.surface : readableTextOn(cell.fill);
    const fontSize = Math.max(9, Math.min(13, cell.size * 0.28));
    if (kind === 'wall') {
      return <rect x={cell.x + 1} y={cell.y + 1} width={cell.size - 2} height={cell.size - 2} rx={2} fill={theme.ink.secondary} data-wall="" />;
    }
    if (isTerminalKind(kind)) {
      return (
        <text x={cell.x + cell.size / 2} y={cell.y + cell.size / 2} dy="0.35em" textAnchor="middle" fill={ink} style={{ fontSize, fontWeight: 600 }}>
          {kind === 'goal' ? 'G' : 'P'}
        </text>
      );
    }
    const a = policy[s];
    const isAgent = algo === 'q' && ql.position === s;
    return (
      <g>
        {a !== null && a !== undefined ? <PolicyArrow cell={cell} action={a} color={ink} /> : null}
        {kind === 'start' ? (
          <text x={cell.x + 3} y={cell.y + fontSize} fill={ink} style={{ fontSize: fontSize * 0.85 }}>
            S
          </text>
        ) : null}
        {isAgent ? (
          <circle cx={cell.x + cell.size / 2} cy={cell.y + cell.size / 2} r={cell.size * 0.2} fill={theme.series[1]} stroke={theme.ink.surface} strokeWidth={2} data-agent="" />
        ) : null}
        {lastBackup === s ? (
          <rect x={cell.x + 2} y={cell.y + 2} width={cell.size - 4} height={cell.size - 4} fill="none" stroke={theme.ink.primary} strokeWidth={2} strokeDasharray="4 3" data-last-backup="" />
        ) : null}
      </g>
    );
  };

  const describeCell = (cell: HeatmapCellInfo) => {
    const s = toIndex(grid, cell.row, cell.col);
    const kind = grid.cells[cell.row][cell.col];
    const name = cellName(cell.row, cell.col);
    if (kind === 'wall' || isTerminalKind(kind)) return `${name}: ${kindLabel(grid, kind)}.`;
    const a = policy[s];
    const label = algo === 'vi' ? 'V' : 'max Q';
    const best = a !== null && a !== undefined ? `, best move ${ACTION_NAMES[a]}` : '';
    const agent = algo === 'q' && ql.position === s ? ', agent here' : '';
    return `${name}${kind === 'start' ? ' (start)' : ''}: ${label} = ${formatFixed(displayValues[s], 3)}${best}${agent}.`;
  };

  // Chart data (full mode).
  const chartSeries: LineSeries[] = useMemo(() => {
    if (algo === 'vi') {
      return [{ id: 'delta', label: 'Largest |ΔV| per sweep', points: vi.deltas.map((d, i) => ({ x: i + 1, y: Math.max(d, 1e-12) })), color: 0 }];
    }
    const window = 20;
    const avg: { x: number; y: number }[] = [];
    let acc = 0;
    ql.returns.forEach((r, i) => {
      acc += r;
      if (i >= window) acc -= ql.returns[i - window];
      avg.push({ x: i + 1, y: acc / Math.min(window, i + 1) });
    });
    return [
      { id: 'ret', label: 'Episode return', points: ql.returns.map((r, i) => ({ x: i + 1, y: r })), color: 0 },
      { id: 'avg', label: `Moving average (${window})`, points: avg, color: 1 },
    ];
  }, [algo, vi.deltas, ql.returns]);

  const lastDelta = vi.deltas[vi.deltas.length - 1];
  const truncatedCount = ql.truncated.filter(Boolean).length;
  const recent = ql.returns.slice(-20);
  const recentMean = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : Number.NaN;

  const readoutItems =
    algo === 'vi'
      ? [
          { label: 'Sweeps', value: formatInt(vi.sweep) },
          { label: 'Last sweep max |ΔV|', value: lastDelta === undefined ? 'n/a' : formatNumber(lastDelta) },
          { label: 'Discount γ', value: formatFixed(gamma, 2) },
          { label: 'Status', value: vi.converged ? 'Converged' : 'Running' },
        ]
      : [
          { label: 'Episodes', value: formatInt(ql.episode) },
          { label: 'Steps', value: formatInt(ql.totalSteps) },
          { label: 'Mean return (last 20)', value: formatNumber(recentMean) },
          { label: 'Truncated episodes', value: formatInt(truncatedCount) },
        ];

  const readoutNote =
    algo === 'vi'
      ? vi.last && granularity === 'state'
        ? (() => {
            const { row, col } = toCell(grid, vi.last.state);
            const qs = vi.last.q.map((v, i) => `${ACTION_NAMES[i]} ${formatFixed(v, 3)}`).join(', ');
            return `Last backup at ${cellName(row, col)}: V = max(${qs}) = ${formatFixed(vi.last.after, 3)}.`;
          })()
        : 'Each step applies V(s) ← maxₐ Σ p(s′|s,a)[r + γV(s′)].'
      : `Agent explores with probability ε = ${formatFixed(epsilon, 2)}; Q(s,a) ← Q(s,a) + α[r + γ maxₐ′ Q(s′,a′) − Q(s,a)].`;

  const tableRows = useMemo(
    () =>
      grid.cells.flatMap((row, r) =>
        row.map((kind, c) => ({ r, c, kind, s: toIndex(grid, r, c) })).filter((x) => x.kind !== 'wall' && !isTerminalKind(x.kind)),
      ),
    [grid],
  );

  const controls = (
    <>
      <ChoiceGroup label="Algorithm" value={algo} options={ALGO_OPTIONS} onChange={changeAlgo} />
      <PlaybackControls
        playback={userPlayback}
        stepLabel={algo === 'vi' ? (granularity === 'state' ? 'Back up one state' : 'One sweep') : 'One move'}
        disabled={Boolean(error)}
      >
        {algo === 'q' && full ? (
          <button
            type="button"
            className={secondaryButton}
            disabled={done}
            onClick={() => {
              pendingAnnounce.current = true;
              playback.runSteps(1000);
            }}
          >
            +1000 moves
          </button>
        ) : null}
      </PlaybackControls>
      {full ? (
        <>
          <SelectField label="Grid" value={presetId} options={PRESET_OPTIONS} onChange={changePreset} />
          <ChoiceGroup
            label="Edit brush (Enter or click on a cell)"
            value={brush}
            options={BRUSH_OPTIONS}
            onChange={(b) => {
              setBrush(b);
              announce(`Brush: ${b}.`);
            }}
          />
          {algo === 'vi' ? (
            <ChoiceGroup label="Step size" value={granularity} options={GRANULARITY_OPTIONS} onChange={setGranularity} />
          ) : null}
          <ParamSlider label="Discount γ" value={gamma} min={0} max={0.99} step={0.01} onChange={(v) => { setGamma(v); playback.pause(); resetLearning(grid); }} format={(v) => formatFixed(v, 2)} />
          <ParamSlider
            label="Slip probability"
            value={grid.slip}
            min={0}
            max={0.6}
            step={0.05}
            onChange={(v) => changeMdp({ slip: v })}
            format={(v) => formatFixed(v, 2)}
            description="Chance of moving sideways instead of where the agent chose."
          />
          <ParamSlider label="Step reward" value={grid.stepReward} min={-1} max={0} step={0.01} onChange={(v) => changeMdp({ stepReward: v })} format={(v) => formatFixed(v, 2)} />
          {algo === 'q' ? (
            <>
              <ParamSlider label="Learning rate α" value={alpha} min={0.01} max={1} step={0.01} onChange={setAlpha} format={(v) => formatFixed(v, 2)} />
              <ParamSlider label="Exploration ε" value={epsilon} min={0} max={1} step={0.01} onChange={setEpsilon} format={(v) => formatFixed(v, 2)} />
            </>
          ) : null}
        </>
      ) : null}
    </>
  );

  const noTerminal = countKind(grid, 'goal') + countKind(grid, 'pit') === 0;

  return (
    <DemoFrame
      mode={mode}
      title="Gridworld: value iteration and Q-learning"
      claim="Bellman backups spread reward outward from the goal until every cell knows its best move, and Q-learning finds the same policy by trial and error."
      onReset={onReset}
      announcement={announcement}
      error={error}
      controls={controls}
      summary={<Readout items={readoutItems} note={noTerminal ? 'This grid has no goal or pit, so every value is just the discounted living cost.' : readoutNote} />}
      details={
        full ? (
          <DataTable
            caption={algo === 'vi' ? 'State values and greedy moves' : 'Learned values max Q and greedy moves'}
            columns={[
              { key: 'cell', header: 'Cell', render: (row) => `${row.r + 1}, ${row.c + 1}${row.kind === 'start' ? ' (start)' : ''}` },
              { key: 'v', header: algo === 'vi' ? 'V(s)' : 'max Q(s,a)', numeric: true, render: (row) => formatFixed(displayValues[row.s], 3) },
              { key: 'a', header: 'Greedy move', render: (row) => { const a = policy[row.s]; return a === null || a === undefined ? 'none yet' : ACTION_NAMES[a]; } },
            ]}
            rows={tableRows}
            rowKey={(row) => String(row.s)}
          />
        ) : undefined
      }
      detailsLabel="Show the values as a table"
    >
      <div className={full ? 'flex flex-col gap-4' : ''}>
        <Heatmap
          title={`Gridworld, ${grid.rows} by ${grid.cols}. Colour shows ${algo === 'vi' ? 'state value V' : 'max Q'}; arrows show the greedy move.`}
          values={matrix}
          color={color}
          maxCellSize={maxCellSize}
          activeCell={active}
          onActiveCellChange={setActive}
          onCellActivate={onCellActivate}
          describeCell={describeCell}
          renderCellOverlay={renderOverlay}
          hint={full ? 'Focus the grid, move with the arrow keys and press Enter to paint the cell with the brush.' : 'Focus the grid, move with the arrow keys and press Enter to toggle a wall.'}
        />
        {full ? (
          <LineChart
            title={algo === 'vi' ? 'Convergence: largest value change per sweep' : 'Learning curve: return per episode'}
            series={chartSeries}
            height={180}
            xLabel={algo === 'vi' ? 'Sweep' : 'Episode'}
            yLabel={algo === 'vi' ? 'max |ΔV|' : 'Return'}
            yScale={algo === 'vi' ? 'log' : 'linear'}
            formatX={(v) => formatInt(v)}
            emptyMessage={algo === 'vi' ? 'Run a full sweep to see convergence.' : 'Finish an episode to see the learning curve.'}
          />
        ) : null}
      </div>
    </DemoFrame>
  );
}
