'use client';

import React, { useId, useMemo, useState } from 'react';
import type { DemoProps } from '@/src/demos/types';
import { DEMO_CATALOG } from '@/src/demos/catalog';
import { IP_PRESETS_2D } from '@/src/simulations/optimization/lp/presets';
import type { LpPreset } from '@/src/simulations/optimization/lp/presets';
import { feasibleRegion, isFeasible2 } from '@/src/simulations/optimization/lp/geometry2d';
import { BNB_STRATEGIES, latticePoints, nodeModel, nodeStateAt, solveBranchAndBound } from '@/src/simulations/optimization/bnb/branchAndBound';
import type { BnbStrategy } from '@/src/simulations/optimization/bnb/branchAndBound';
import { formatNumber } from '@/src/simulations/optimization/format';
import { DemoFrame, LpEditor, PlaybackControls, Plot2D, labelClass, paramChoice, pickPreset, selectClass, statClass, tableClass, usePlayback, useLpModel, OR_COLORS } from '../shared';
import { RegionLayers } from '../lp-common/RegionLayers';
import { lpPicture } from '../lp-common/picture';
import BnbTree, { OUTCOME_LABELS } from './BnbTree';

const STRATEGY_IDS = BNB_STRATEGIES.map((s) => s.id);
const f = (v: number) => formatNumber(v, 3);

export default function BranchAndBoundDemo({ mode, preset, params }: DemoProps) {
  const meta = DEMO_CATALOG['branch-and-bound'];
  const embed = mode === 'embed';
  const initialPreset = pickPreset(IP_PRESETS_2D, preset);
  const initialStrategy = paramChoice<BnbStrategy>(params, 'strategy', STRATEGY_IDS, 'dfs');
  const [presetId, setPresetId] = useState(initialPreset.id);
  const [strategy, setStrategy] = useState<BnbStrategy>(initialStrategy);
  const lp = useLpModel(initialPreset.text, { exactVariables: 2, requireInteger: true });
  const model = lp.model;
  const strategyId = useId();

  const result = useMemo(() => (model ? solveBranchAndBound(model, { strategy, maxNodes: 80 }) : null), [model, strategy]);
  const picture = useMemo(() => (model ? lpPicture(model) : null), [model]);
  const lattice = useMemo(() => {
    // Lattice dots only make sense when both variables are integer (mixed models show the region only).
    if (!model || !picture || !model.integer.every(Boolean)) return [];
    const b = picture.bounds;
    return latticePoints(b.xMin, b.xMax, b.yMin, b.yMax, 1500).map((p) => ({ ...p, feasible: isFeasible2(model, p) }));
  }, [model, picture]);

  const steps = result?.steps ?? [];
  const pb = usePlayback({ length: Math.max(1, steps.length), resetKey: `${lp.modelVersion}|${strategy}`, intervalMs: 1100 });
  const step = steps[Math.min(pb.index, steps.length - 1)];
  const current = result && step && step.nodeId !== null ? result.nodes[step.nodeId] : null;
  const currentRegion = useMemo(() => {
    if (!model || !picture || !current || current.path.length === 0) return null;
    return feasibleRegion(nodeModel(model, current.path), picture.bounds);
  }, [model, picture, current]);

  const onPresetChange = (p: LpPreset) => {
    setPresetId(p.id);
    lp.setText(p.text);
  };
  const onTextChange = (text: string) => {
    lp.setText(text);
    setPresetId(IP_PRESETS_2D.find((p) => p.text === text)?.id ?? '');
  };
  const reset = () => {
    setPresetId(initialPreset.id);
    lp.setText(initialPreset.text);
    setStrategy(initialStrategy);
    pb.reset();
  };

  const editor = (
    <LpEditor
      value={lp.text}
      onChange={onTextChange}
      state={lp.state}
      presets={IP_PRESETS_2D}
      presetId={presetId}
      onPresetChange={onPresetChange}
      rows={embed ? 4 : 6}
      help='Two variables, at least one marked integer ("int x, y"). Keep the region bounded so every relaxation has an optimum.'
    />
  );

  const controls = (
    <>
      <div className={labelClass}>
        <label htmlFor={strategyId}>Node selection</label>
        <select id={strategyId} className={selectClass} value={strategy} onChange={(e) => setStrategy(e.target.value as BnbStrategy)}>
          {BNB_STRATEGIES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <PlaybackControls playback={pb} stepNoun="Step" compact={embed} label="Step through the branch-and-bound nodes" />
      {embed ? (
        <details className="w-full text-sm">
          <summary className="cursor-pointer select-none py-1 font-medium">Edit the model</summary>
          <div className="pt-2">{editor}</div>
        </details>
      ) : (
        <div className="w-full">{editor}</div>
      )}
    </>
  );

  const incumbent = step?.incumbent ?? null;
  const lpPoint = current?.lpX ?? null;

  const latticePlot =
    model && picture ? (
      <Plot2D
        title="Integer lattice and LP relaxation"
        description={`Feasible integer points are filled. ${current ? `Current node ${current.id}.` : 'Before the root is solved.'}${incumbent ? ` Incumbent (${incumbent.x.map(f).join(', ')}).` : ''}`}
        xDomain={[picture.bounds.xMin, picture.bounds.xMax]}
        yDomain={[picture.bounds.yMin, picture.bounds.yMax]}
        equalAspect
        height={embed ? 280 : 340}
        xLabel={model.variables[0]}
        yLabel={model.variables[1]}
      >
        {(s) => (
          <g>
            <RegionLayers scales={s} bounds={picture.bounds} region={picture.region} lines={picture.lines} labels={!embed} />
            {currentRegion && currentRegion.vertices.length >= 2 ? (
              <path
                d={`M${currentRegion.vertices.map((p) => s.toPx(p).join(',')).join('L')}${currentRegion.vertices.length > 2 ? 'Z' : ''}`}
                fill={OR_COLORS.feasible}
                stroke={OR_COLORS.current}
                strokeWidth={2.5}
              >
                <title>{`Region of node ${current?.id} (${current?.path.map((b) => b.label).join(', ')})`}</title>
              </path>
            ) : null}
            {lattice.map((p) => {
              const [px, py] = s.toPx(p);
              return (
                <circle key={`${p.x},${p.y}`} cx={px} cy={py} r={p.feasible ? 3.5 : 2} fill={p.feasible ? OR_COLORS.ink : OR_COLORS.grid} stroke={p.feasible ? 'none' : OR_COLORS.axis} strokeWidth={0.75}>
                  <title>{`(${p.x}, ${p.y}) ${p.feasible ? 'feasible integer point' : 'infeasible'}`}</title>
                </circle>
              );
            })}
            {lpPoint ? (
              <circle cx={s.x(lpPoint[0])} cy={s.y(lpPoint[1])} r={6.5} fill={OR_COLORS.current} stroke={OR_COLORS.surface} strokeWidth={2}>
                <title>{`LP optimum of node ${current?.id}: (${lpPoint.map(f).join(', ')})`}</title>
              </circle>
            ) : null}
            {incumbent ? (
              <rect
                x={s.x(incumbent.x[0]) - 7}
                y={s.y(incumbent.x[1]) - 7}
                width={14}
                height={14}
                fill={OR_COLORS.optimal}
                stroke={OR_COLORS.surface}
                strokeWidth={2}
                transform={`rotate(45 ${s.x(incumbent.x[0])} ${s.y(incumbent.x[1])})`}
              >
                <title>{`Incumbent (${incumbent.x.map(f).join(', ')}), objective ${f(incumbent.objective)}`}</title>
              </rect>
            ) : null}
          </g>
        )}
      </Plot2D>
    ) : null;

  const treeView =
    result && model ? (
      <BnbTree nodes={result.nodes} step={pb.index} currentId={step?.nodeId ?? null} incumbentId={incumbent?.nodeId ?? null} sense={model.sense} />
    ) : null;

  const placeholder = (
    <p className="rounded-md border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-600 dark:text-slate-400">No model to draw yet.</p>
  );

  const finished = pb.index >= steps.length - 1;
  const gapText = (() => {
    if (!step || !incumbent || step.bestBound === null) return '—';
    const gap = Math.abs(step.bestBound - incumbent.objective);
    return f(gap);
  })();

  const visibleNodes = result ? result.nodes.filter((n) => nodeStateAt(n, pb.index) !== 'hidden') : [];

  const summary =
    result && model && step ? (
      <div className="flex flex-col gap-2">
        <p>{step.message}</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
          <dt>Incumbent</dt>
          <dd className={statClass}>{incumbent ? `(${incumbent.x.map(f).join(', ')}), objective ${f(incumbent.objective)}` : 'none yet'}</dd>
          <dt>{model.sense === 'max' ? 'Upper bound' : 'Lower bound'}</dt>
          <dd className={statClass}>{step.bestBound === null ? '—' : f(step.bestBound)}</dd>
          <dt>Gap</dt>
          <dd className={statClass}>{gapText}</dd>
          <dt>Open nodes</dt>
          <dd className={statClass}>{step.open.length ? step.open.map((id) => `#${id}`).join(', ') : 'none'}</dd>
          {finished ? (
            <>
              <dt>Result</dt>
              <dd>
                {result.status} after {result.steps.length - 1} node{result.steps.length === 2 ? '' : 's'}
              </dd>
            </>
          ) : null}
        </dl>
      </div>
    ) : (
      <p>Fix the model to grow the tree.</p>
    );

  const nodeTable = result ? (
    <table className={tableClass}>
      <caption>Nodes created so far (the tree as a table)</caption>
      <thead>
        <tr>
          <th scope="col">Node</th>
          <th scope="col">Bounds added</th>
          <th scope="col">Relaxation</th>
          <th scope="col">LP solution</th>
          <th scope="col">Outcome</th>
        </tr>
      </thead>
      <tbody>
        {visibleNodes.map((n) => {
          const view = nodeStateAt(n, pb.index);
          const solved = view !== 'open';
          return (
            <tr key={n.id} className={n.id === step?.nodeId ? 'font-semibold' : undefined}>
              <th scope="row">#{n.id}</th>
              <td className="!text-left">{n.path.length ? n.path.map((b) => b.label).join(', ') : 'root'}</td>
              <td>{solved && n.lpObjective !== null ? f(n.lpObjective) : '—'}</td>
              <td>{solved && n.lpX ? `(${n.lpX.map(f).join(', ')})` : '—'}</td>
              <td className="!text-left">
                {OUTCOME_LABELS[view]}
                {n.id === incumbent?.nodeId && view === 'integral' ? ' (incumbent)' : ''}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  ) : null;

  const plot = embed ? (treeView ?? placeholder) : (latticePlot ?? placeholder);
  const details = embed ? (
    <details className="text-sm">
      <summary className="cursor-pointer select-none py-1 font-medium">Show the lattice picture and node table</summary>
      <div className="flex flex-col gap-3 pt-2">
        {latticePlot}
        {nodeTable}
      </div>
    </details>
  ) : (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto">{treeView}</div>
      {nodeTable}
    </div>
  );

  const errorText = lp.state.ok ? null : model ? 'The model text has errors (see the editor); showing the last valid model.' : 'Enter a valid two-variable integer program to start.';
  const announcement = step ? `Step ${pb.index + 1} of ${steps.length}. ${step.message}` : '';

  return (
    <DemoFrame
      demoId="branch-and-bound"
      title={meta.title}
      claim="Branch and bound splits the LP relaxation on a fractional variable and prunes any subtree whose bound cannot beat the best integer solution found so far."
      mode={mode}
      controls={controls}
      plot={plot}
      summary={summary}
      details={details}
      announcement={announcement}
      onReset={reset}
      error={errorText}
      footer="Toy integer programs; numbers are illustrative. Each node solves its LP relaxation with the same tableau simplex as the simplex demo and branches on the most fractional variable. Tree tags: ✂ bound = pruned by bound, ✕ = infeasible relaxation, ★ = integral solution, dashed = still open."
    />
  );
}
