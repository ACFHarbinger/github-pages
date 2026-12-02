'use client';

import React, { useId, useMemo, useState } from 'react';
import type { DemoProps } from '@/src/demos/types';
import { DEMO_CATALOG } from '@/src/demos/catalog';
import { LP_PRESETS_2D } from '@/src/simulations/optimization/lp/presets';
import type { LpPreset } from '@/src/simulations/optimization/lp/presets';
import { solveSimplex } from '@/src/simulations/optimization/lp/simplex';
import type { PivotRule, SimplexResult, SimplexStep } from '@/src/simulations/optimization/lp/simplex';
import { objectiveContour } from '@/src/simulations/optimization/lp/geometry2d';
import { formatNumber } from '@/src/simulations/optimization/format';
import { DemoFrame, LpEditor, PlaybackControls, Plot2D, labelClass, paramChoice, pickPreset, selectClass, statClass, usePlayback, useLpModel, OR_COLORS } from '../shared';
import { Arrow, RegionLayers } from '../lp-common/RegionLayers';
import { formatPoint, lpPicture } from '../lp-common/picture';
import SimplexTableau from './SimplexTableau';

const RULES: readonly PivotRule[] = ['bland', 'dantzig'];
const RULE_LABELS: Record<PivotRule, string> = { bland: "Bland's rule", dantzig: "Dantzig's rule" };

const EVENT_LABELS: Record<SimplexStep['event'], string> = {
  pivot: 'Pivot',
  'drive-out': 'Drive out artificial',
  'drop-row': 'Drop redundant row',
  'phase1-complete': 'Phase 1 complete',
  optimal: 'Optimal',
  unbounded: 'Unbounded',
  infeasible: 'Infeasible',
  cycle: 'Cycle detected',
  'iteration-limit': 'Iteration limit',
};

const STATUS_TEXT: Record<SimplexResult['status'], string> = {
  optimal: 'optimal',
  infeasible: 'infeasible (phase 1 cannot remove the artificials)',
  unbounded: 'unbounded',
  cycle: 'cycling (pivot rule revisited a basis)',
  'iteration-limit': 'stopped at the iteration limit',
};

const f = (v: number) => formatNumber(v, 3);

/** Distinct consecutive points visited up to `upTo` (inclusive). */
function visitedPath(steps: readonly SimplexStep[], upTo: number): { x: number; y: number; step: number }[] {
  const out: { x: number; y: number; step: number }[] = [];
  for (let k = 0; k <= upTo && k < steps.length; k += 1) {
    const [x, y] = steps[k].point;
    const last = out[out.length - 1];
    if (!last || Math.abs(last.x - x) > 1e-9 || Math.abs(last.y - y) > 1e-9) out.push({ x, y, step: k });
  }
  return out;
}

export default function Simplex2DDemo({ mode, preset, params }: DemoProps) {
  const meta = DEMO_CATALOG['simplex-2d'];
  const embed = mode === 'embed';
  const initialPreset = pickPreset(LP_PRESETS_2D, preset);
  const initialRule = paramChoice(params, 'rule', RULES, 'bland');
  const [presetId, setPresetId] = useState(initialPreset.id);
  const [rule, setRule] = useState<PivotRule>(initialRule);
  const lp = useLpModel(initialPreset.text, { exactVariables: 2 });
  const model = lp.model;
  const ruleId = useId();

  const result = useMemo(() => (model ? solveSimplex(model, { rule, maxIterations: 60 }) : null), [model, rule]);
  const picture = useMemo(() => (model && result ? lpPicture(model, result.steps.map((s) => ({ x: s.point[0], y: s.point[1] }))) : null), [model, result]);
  const steps = useMemo(() => result?.steps ?? [], [result]);
  const pb = usePlayback({ length: Math.max(1, steps.length), resetKey: `${lp.modelVersion}|${rule}` });
  const step: SimplexStep | undefined = steps[Math.min(pb.index, steps.length - 1)];
  const path = useMemo(() => visitedPath(steps, pb.index), [steps, pb.index]);

  const onPresetChange = (p: LpPreset) => {
    setPresetId(p.id);
    lp.setText(p.text);
  };
  const onTextChange = (text: string) => {
    lp.setText(text);
    const match = LP_PRESETS_2D.find((p) => p.text === text);
    setPresetId(match ? match.id : '');
  };
  const reset = () => {
    setPresetId(initialPreset.id);
    lp.setText(initialPreset.text);
    setRule(initialRule);
    pb.reset();
  };

  const presetInfo = LP_PRESETS_2D.find((p) => p.id === presetId);
  const editor = (
    <LpEditor value={lp.text} onChange={onTextChange} state={lp.state} presets={LP_PRESETS_2D} presetId={presetId} onPresetChange={onPresetChange} rows={embed ? 4 : 6} />
  );

  const controls = (
    <>
      <div className={labelClass}>
        <label htmlFor={ruleId}>Pivot rule</label>
        <select id={ruleId} className={selectClass} value={rule} onChange={(e) => setRule(e.target.value as PivotRule)}>
          {RULES.map((r) => (
            <option key={r} value={r}>
              {RULE_LABELS[r]}
            </option>
          ))}
        </select>
      </div>
      <PlaybackControls playback={pb} stepNoun="Step" compact={embed} label="Step through the simplex pivots" />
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

  const errorText = lp.state.ok ? null : model ? 'The model text has errors (see the editor); the picture shows the last valid model.' : 'Enter a valid two-variable model to start.';

  const isMax = model?.sense === 'max';
  const improving = model ? model.objective.map((c) => (isMax ? c : -c)) : [0, 0];
  const plot =
    model && picture && step ? (
      <Plot2D
        title={`Feasible region of the model with the simplex path, ${step ? `step ${pb.index + 1}` : ''}`}
        description={`Current basic solution ${formatPoint(step.point, f)}, objective ${f(step.objective)}.`}
        xDomain={[picture.bounds.xMin, picture.bounds.xMax]}
        yDomain={[picture.bounds.yMin, picture.bounds.yMax]}
        equalAspect
        height={embed ? 300 : 360}
        xLabel={model.variables[0]}
        yLabel={model.variables[1]}
      >
        {(s) => {
          const contourValue = model.objective[0] * step.point[0] + model.objective[1] * step.point[1];
          const contour = objectiveContour(model.objective, contourValue, picture.bounds);
          const current = { x: step.point[0], y: step.point[1] };
          const [cx, cy] = s.toPx(current);
          const terminal = step.event === 'optimal';
          return (
            <g>
              <RegionLayers scales={s} bounds={picture.bounds} region={picture.region} lines={picture.lines} labels={!embed} />
              {/* Basic solutions: filled = feasible vertex, hollow = infeasible intersection. */}
              {picture.basics.map((b, k) => {
                const [px, py] = s.toPx(b.point);
                return (
                  <circle key={`b${k}`} cx={px} cy={py} r={3.5} fill={b.feasible ? OR_COLORS.feasibleEdge : 'none'} stroke={b.feasible ? 'none' : OR_COLORS.axis} strokeWidth={1.25}>
                    <title>{`Basic solution (${f(b.point.x)}, ${f(b.point.y)}), ${b.feasible ? 'feasible vertex' : 'infeasible'}`}</title>
                  </circle>
                );
              })}
              {contour ? (
                <line
                  x1={s.x(contour[0].x)}
                  y1={s.y(contour[0].y)}
                  x2={s.x(contour[1].x)}
                  y2={s.y(contour[1].y)}
                  stroke={OR_COLORS.current}
                  strokeWidth={1.5}
                  strokeDasharray="2 3"
                >
                  <title>{`Objective contour ${model.objective[0]}·${model.variables[0]} + ${model.objective[1]}·${model.variables[1]} = ${f(contourValue)}`}</title>
                </line>
              ) : null}
              {path.length > 1 ? (
                <polyline
                  points={path.map((p) => s.toPx(p).join(',')).join(' ')}
                  fill="none"
                  stroke={OR_COLORS.current}
                  strokeWidth={2.5}
                  strokeLinejoin="round"
                />
              ) : null}
              {path.map((p, k) => {
                const [px, py] = s.toPx(p);
                return (
                  <circle key={`p${k}`} cx={px} cy={py} r={4} fill={OR_COLORS.surface} stroke={OR_COLORS.current} strokeWidth={2}>
                    <title>{`Visited at step ${p.step + 1}: (${f(p.x)}, ${f(p.y)})`}</title>
                  </circle>
                );
              })}
              <Arrow scales={s} from={current} direction={improving} length={42} color={OR_COLORS.ink} label="Improving direction of the objective (gradient)" />
              {step.ray ? <Arrow scales={s} from={current} direction={step.ray} length={90} color={OR_COLORS.infeasible} dashed label="Unbounded ray" /> : null}
              {terminal ? (
                <rect x={cx - 7} y={cy - 7} width={14} height={14} fill={OR_COLORS.optimal} stroke={OR_COLORS.surface} strokeWidth={2} transform={`rotate(45 ${cx} ${cy})`}>
                  <title>{`Optimal vertex (${f(current.x)}, ${f(current.y)})`}</title>
                </rect>
              ) : (
                <circle cx={cx} cy={cy} r={7} fill={step.feasible ? OR_COLORS.current : OR_COLORS.surface} stroke={step.feasible ? OR_COLORS.surface : OR_COLORS.infeasible} strokeWidth={2.5}>
                  <title>{`Current basic solution (${f(current.x)}, ${f(current.y)})${step.feasible ? '' : ', not yet feasible'}`}</title>
                </circle>
              )}
            </g>
          );
        }}
      </Plot2D>
    ) : (
      <p className="rounded-md border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-600 dark:text-slate-400">No model to draw yet.</p>
    );

  const enteringName = step && step.entering !== undefined ? step.columns[step.entering]?.name : undefined;
  const leavingName = step && step.leavingRow !== undefined ? step.columns[step.basis[step.leavingRow]]?.name : undefined;

  const summary =
    model && result && step ? (
      <div className="flex flex-col gap-2">
        <p>
          <span className="font-semibold">
            {EVENT_LABELS[step.event]} · phase {step.phase}
          </span>
          {presetInfo && !embed ? <span className="text-slate-600 dark:text-slate-300"> · {presetInfo.description}</span> : null}
        </p>
        <p>{step.message}</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
          <dt>Basic solution</dt>
          <dd className={statClass}>
            {model.variables[0]} = {f(step.point[0])}, {model.variables[1]} = {f(step.point[1])}
            {step.feasible ? '' : ' (infeasible: artificials > 0)'}
          </dd>
          <dt>Objective</dt>
          <dd className={statClass}>{f(step.objective)}</dd>
          {step.infeasibility !== undefined ? (
            <>
              <dt>Artificial sum</dt>
              <dd className={statClass}>{f(step.infeasibility)}</dd>
            </>
          ) : null}
          {enteringName ? (
            <>
              <dt>Entering</dt>
              <dd>{enteringName}</dd>
            </>
          ) : null}
          {leavingName ? (
            <>
              <dt>Leaving</dt>
              <dd>{leavingName}</dd>
            </>
          ) : null}
          <dt>Outcome</dt>
          <dd>
            {STATUS_TEXT[result.status]} after {result.iterations} pivot{result.iterations === 1 ? '' : 's'}
            {result.degeneratePivots ? `, ${result.degeneratePivots} degenerate` : ''}
          </dd>
        </dl>
        {!embed ? (
          <table className="w-full border-collapse text-xs tabular-nums">
            <caption className="text-left text-xs text-slate-600 dark:text-slate-300">Points visited so far</caption>
            <thead>
              <tr>
                <th scope="col" className="px-1 text-left">
                  Step
                </th>
                <th scope="col" className="px-1 text-left">
                  ({model.variables.join(', ')})
                </th>
                <th scope="col" className="px-1 text-right">
                  Objective
                </th>
              </tr>
            </thead>
            <tbody>
              {path.map((p) => (
                <tr key={p.step}>
                  <td className="px-1">{p.step + 1}</td>
                  <td className="px-1">({f(p.x)}, {f(p.y)})</td>
                  <td className="px-1 text-right">{f(steps[p.step].objective)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </div>
    ) : (
      <p>Fix the model to see the simplex steps.</p>
    );

  const tableau = step ? <SimplexTableau step={step} /> : null;
  const details = tableau ? (
    embed ? (
      <details className="text-sm">
        <summary className="cursor-pointer select-none py-1 font-medium">Show the tableau</summary>
        {tableau}
      </details>
    ) : (
      tableau
    )
  ) : null;

  const announcement = step ? `Step ${pb.index + 1} of ${steps.length}. ${EVENT_LABELS[step.event]}. ${step.message}` : '';

  return (
    <DemoFrame
      demoId="simplex-2d"
      title={meta.title}
      claim="The simplex method walks from vertex to adjacent vertex of the feasible polygon, and each pivot never makes the objective worse."
      mode={mode}
      controls={controls}
      plot={plot}
      summary={summary}
      details={details}
      announcement={announcement}
      onReset={reset}
      error={errorText}
      footer="Toy textbook-style models; numbers are illustrative. Filled dots are feasible vertices, hollow dots are infeasible intersections, the arrow points in the improving direction and the dotted line is the objective contour through the current point."
    />
  );
}
