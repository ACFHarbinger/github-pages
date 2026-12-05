'use client';

import React, { useEffect, useId, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { DemoProps } from '@/src/demos/types';
import { CONVEX_PRESETS, lagrangian, lagrangianState, sampleCurve, sampleDualFunction } from '@/src/simulations/optimization/duality/lagrangian';
import type { ConvexProblem1D } from '@/src/simulations/optimization/duality/lagrangian';
import { formatNumber } from '@/src/simulations/optimization/format';
import { DemoFrame, Plot2D, buttonClass, labelClass, pathFromPoints, selectClass, statClass, OR_COLORS, seriesColor } from '../shared';

const f = (v: number | null) => (v === null ? '—' : formatNumber(v, 3));

function feasibleInterval(problem: ConvexProblem1D): [number, number] | null {
  const pts = sampleCurve(problem, problem.g, 240).filter((p) => p.y <= 1e-9);
  if (!pts.length) return null;
  return [pts[0].x, pts[pts.length - 1].x];
}

/** Part (b): min f(x) s.t. g(x) <= 0 with a λ slider. */
export default function LagrangianView({
  mode,
  title,
  initialProblem,
  viewSwitch,
  onResetAll,
}: {
  mode: DemoProps['mode'];
  title: string;
  initialProblem: ConvexProblem1D;
  viewSwitch: ReactNode;
  onResetAll: () => void;
}) {
  const embed = mode === 'embed';
  const [problemId, setProblemId] = useState(initialProblem.id);
  const problem = CONVEX_PRESETS.find((p) => p.id === problemId) ?? initialProblem;
  const [lambda, setLambda] = useState(0);
  const selectId = useId();
  const sliderId = useId();
  const state = useMemo(() => lagrangianState(problem, lambda), [problem, lambda]);

  // Announce after the slider settles, not on every intermediate value.
  const [announcement, setAnnouncement] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => {
      setAnnouncement(
        `λ = ${f(lambda)}: q(λ) = ${Number.isFinite(state.q) ? f(state.q) : 'minus infinity'}, gap to p* = ${Number.isFinite(state.gap) ? f(state.gap) : 'infinite'}. KKT ${state.kktSatisfied ? 'satisfied' : 'not satisfied'}.`,
      );
    }, 450);
    return () => window.clearTimeout(t);
  }, [lambda, state]);

  const step = problem.lambdaMax / 200;
  const interval = useMemo(() => feasibleInterval(problem), [problem]);
  const fCurve = useMemo(() => sampleCurve(problem, problem.f), [problem]);
  const lCurve = useMemo(() => sampleCurve(problem, (x) => lagrangian(problem, x, lambda)), [problem, lambda]);
  const qCurve = useMemo(() => sampleDualFunction(problem, 200), [problem]);

  const fYs = fCurve.map((p) => p.y);
  const yLo = Math.min(...fYs, problem.pStar) ;
  const yHi = Math.max(...fYs);
  const pad = (yHi - yLo) * 0.15 || 1;
  const xyDomain: [number, number] = [yLo - pad * 2, yHi + pad];
  const qMin = Math.max(Math.min(...qCurve.map((p) => p.q)), problem.pStar - Math.max(6, (yHi - yLo) * 0.8));
  const qDomain: [number, number] = [qMin - 0.3, problem.pStar + Math.max(0.5, (problem.pStar - qMin) * 0.2)];

  const choose = (id: string) => {
    setProblemId(id);
    setLambda(0);
  };
  const reset = () => {
    setProblemId(initialProblem.id);
    setLambda(0);
    onResetAll();
  };

  const controls = (
    <>
      {viewSwitch}
      <div className={labelClass}>
        <label htmlFor={selectId}>Problem</label>
        <select id={selectId} className={selectClass} value={problem.id} onChange={(e) => choose(e.target.value)}>
          {CONVEX_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </div>
      <div className={`${labelClass} min-w-[180px] flex-1`}>
        <label htmlFor={sliderId}>
          Multiplier λ = <span className={statClass}>{f(lambda)}</span>
        </label>
        <input
          id={sliderId}
          type="range"
          min={0}
          max={problem.lambdaMax}
          step={step}
          value={lambda}
          onChange={(e) => setLambda(Number(e.target.value))}
          aria-valuetext={`λ = ${f(lambda)}`}
          className="min-h-[40px] w-full accent-blue-700"
        />
      </div>
      {problem.lambdaStar !== null ? (
        <button type="button" className={buttonClass} onClick={() => setLambda(problem.lambdaStar!)}>
          Set λ = λ*
        </button>
      ) : null}
    </>
  );

  const xStarPt = { x: problem.xStar, y: problem.pStar };
  const plot = (
    <div className="flex flex-col gap-2">
      <Plot2D
        title={`f(x) and the Lagrangian L(x, λ) at λ = ${f(lambda)}`}
        description={`The minimizer of L is ${state.x === null ? 'undefined (L is unbounded below)' : `x = ${f(state.x)}`}; the primal optimum is x* = ${f(problem.xStar)}.`}
        xDomain={problem.xDomain}
        yDomain={xyDomain}
        height={embed ? 200 : 240}
        xLabel="x"
        yLabel="value"
      >
        {(s) => (
          <g>
            {interval ? (
              interval[1] - interval[0] > 1e-9 ? (
                <rect x={s.x(interval[0])} y={0} width={s.x(interval[1]) - s.x(interval[0])} height={s.innerHeight} fill={OR_COLORS.feasible}>
                  <title>{`Feasible set g(x) ≤ 0: [${f(interval[0])}, ${f(interval[1])}]`}</title>
                </rect>
              ) : (
                <line x1={s.x(interval[0])} x2={s.x(interval[0])} y1={0} y2={s.innerHeight} stroke={OR_COLORS.feasibleEdge} strokeWidth={3}>
                  <title>{`Feasible set g(x) ≤ 0 is the single point x = ${f(interval[0])}`}</title>
                </line>
              )
            ) : null}
            <path d={pathFromPoints(fCurve, s)} fill="none" stroke={seriesColor(0)} strokeWidth={2}>
              <title>Objective f(x)</title>
            </path>
            <path d={pathFromPoints(lCurve, s)} fill="none" stroke={seriesColor(1)} strokeWidth={2} strokeDasharray="6 3">
              <title>{`Lagrangian L(x, ${f(lambda)})`}</title>
            </path>
            <line x1={0} x2={s.innerWidth} y1={s.y(problem.pStar)} y2={s.y(problem.pStar)} stroke={OR_COLORS.axis} strokeDasharray="2 3">
              <title>{`p* = ${f(problem.pStar)}`}</title>
            </line>
            {state.x !== null && Number.isFinite(state.q) ? (
              <circle cx={s.x(state.x)} cy={s.y(state.q)} r={6} fill={seriesColor(1)} stroke={OR_COLORS.surface} strokeWidth={2}>
                <title>{`min of L: x = ${f(state.x)}, q(λ) = ${f(state.q)}`}</title>
              </circle>
            ) : null}
            <rect x={s.x(xStarPt.x) - 6} y={s.y(xStarPt.y) - 6} width={12} height={12} fill={OR_COLORS.optimal} stroke={OR_COLORS.surface} strokeWidth={2} transform={`rotate(45 ${s.x(xStarPt.x)} ${s.y(xStarPt.y)})`}>
              <title>{`Primal optimum x* = ${f(problem.xStar)}, p* = ${f(problem.pStar)}`}</title>
            </rect>
          </g>
        )}
      </Plot2D>
      <Plot2D
        title="Dual function q(λ) with the primal optimum p*"
        description={`q(λ) never exceeds p* = ${f(problem.pStar)} (weak duality).`}
        xDomain={[0, problem.lambdaMax]}
        yDomain={qDomain}
        height={embed ? 170 : 200}
        xLabel="λ"
        yLabel="q(λ)"
      >
        {(s) => (
          <g>
            <line x1={0} x2={s.innerWidth} y1={s.y(problem.pStar)} y2={s.y(problem.pStar)} stroke={OR_COLORS.optimal} strokeWidth={1.5} strokeDasharray="5 3">
              <title>{`p* = ${f(problem.pStar)}`}</title>
            </line>
            <path d={pathFromPoints(qCurve.map((p) => ({ x: p.lambda, y: p.q })), s)} fill="none" stroke={seriesColor(1)} strokeWidth={2}>
              <title>Dual function q(λ)</title>
            </path>
            <line x1={s.x(lambda)} x2={s.x(lambda)} y1={0} y2={s.innerHeight} stroke={OR_COLORS.current} strokeWidth={1.5} />
            {Number.isFinite(state.q) ? (
              <circle cx={s.x(lambda)} cy={s.y(state.q)} r={6} fill={OR_COLORS.current} stroke={OR_COLORS.surface} strokeWidth={2}>
                <title>{`q(${f(lambda)}) = ${f(state.q)}`}</title>
              </circle>
            ) : null}
          </g>
        )}
      </Plot2D>
    </div>
  );

  const slaterText = problem.slaterPoint !== null ? `holds (x = ${f(problem.slaterPoint)} has g(x) < 0)` : 'fails (no x with g(x) < 0)';
  const strongText =
    problem.lambdaStar !== null
      ? `d* = q(λ*) = ${f(problem.pStar)} at λ* = ${f(problem.lambdaStar)}, equal to p*.`
      : `sup q(λ) = ${f(problem.pStar)} = p*, but no finite λ attains it, so no KKT multiplier exists.`;

  const summary = (
    <div className="flex flex-col gap-2">
      <p className="font-mono text-xs">{problem.formula}</p>
      {embed ? null : <p>{problem.description}</p>}
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        <dt>argmin L(·, λ)</dt>
        <dd className={statClass}>{state.x === null ? 'none (L unbounded below)' : `x = ${f(state.x)}`}</dd>
        <dt>q(λ)</dt>
        <dd className={statClass}>{Number.isFinite(state.q) ? f(state.q) : '−∞'}</dd>
        <dt>p*</dt>
        <dd className={statClass}>{f(problem.pStar)}</dd>
        <dt>Weak duality</dt>
        <dd>
          {state.weakDuality ? '✓' : '✗'} q(λ) ≤ p* (gap {Number.isFinite(state.gap) ? f(state.gap) : '∞'})
        </dd>
        <dt>Slater</dt>
        <dd>{slaterText}</dd>
        <dt>Strong duality</dt>
        <dd>{strongText}</dd>
      </dl>
      <div>
        <p className="font-semibold">KKT conditions at (x(λ), λ)</p>
        <ul className="mt-0.5 flex flex-col gap-0.5">
          {state.kkt.map((k) => (
            <li key={k.id}>
              <span aria-hidden="true">{k.holds ? '✓' : '✗'}</span> <span className="sr-only">{k.holds ? 'holds:' : 'fails:'}</span> {k.label}
              {k.value !== null ? <span className={`${statClass} text-slate-600 dark:text-slate-300`}> ({f(k.value)})</span> : null}
            </li>
          ))}
        </ul>
        <p className="mt-1">{state.kktSatisfied ? 'All four hold: this (x, λ) is a primal–dual optimal pair.' : 'Not all hold: move λ (or try Set λ = λ*).'}</p>
      </div>
    </div>
  );

  return (
    <DemoFrame
      demoId="duality-explorer"
      title={title}
      claim="For a convex problem, the dual function q(λ) is a lower bound on the optimum for every λ ≥ 0, and under Slater's condition its maximum closes the gap exactly."
      mode={mode}
      controls={controls}
      plot={plot}
      summary={summary}
      announcement={announcement}
      onReset={reset}
      footer="Toy one-dimensional problems with closed-form Lagrangian minimizers; numbers are exact for these examples. Shaded band: the feasible set g(x) ≤ 0. Solid line: f; dashed: L(·, λ); diamond: the primal optimum."
    />
  );
}
