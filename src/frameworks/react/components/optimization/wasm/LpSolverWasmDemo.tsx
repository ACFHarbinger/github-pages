'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { DemoProps } from '@/src/demos/types';
import { DEMO_CATALOG } from '@/src/demos/catalog';
import { IP_PRESETS_2D, LP_PRESETS_2D } from '@/src/simulations/optimization/lp/presets';
import type { LpPreset } from '@/src/simulations/optimization/lp/presets';
import { toCplexLp } from '@/src/simulations/optimization/lp/cplexFormat';
import { solveLp } from '@/src/simulations/optimization/lp/simplex';
import { formatNumber } from '@/src/simulations/optimization/format';
import { summarizeHighsSolution } from '@/src/simulations/optimization/wasm/highsResult';
import type { HighsSolutionLike, HighsSummary } from '@/src/simulations/optimization/wasm/highsResult';
import { withBasePath } from '@/src/utils/basePath';
import { DemoFrame, LpEditor, Plot2D, buttonClass, labelClass, paramChoice, pickPreset, primaryButtonClass, selectClass, statClass, tableClass, useLpModel, OR_COLORS } from '../shared';
import { HIGHS_JS_URL, HIGHS_LICENSE_URL, HIGHS_PROJECT_URL, HIGHS_VERSION, loadHighs } from '../shared/loadHighs';
import type { Highs } from '../shared/loadHighs';
import { RegionLayers } from '../lp-common/RegionLayers';
import { lpPicture } from '../lp-common/picture';

type InputMode = 'simple' | 'cplex';
type SolverState = { kind: 'idle' } | { kind: 'loading' } | { kind: 'ready' } | { kind: 'error'; message: string };

const PRESETS: readonly LpPreset[] = [...LP_PRESETS_2D, ...IP_PRESETS_2D];

const CPLEX_SAMPLE = [
  '\\ A small mixed-integer program in CPLEX LP format',
  'Maximize',
  ' obj: 5 x + 4 y + 3 z',
  'Subject To',
  ' wood:  6 x + 4 y + 2 z <= 24',
  ' hours: 1 x + 2 y + 1 z <= 6',
  'Bounds',
  ' z <= 2',
  'General',
  ' x y',
  'End',
].join('\n');

const f = (v: number | null) => (v === null ? '—' : formatNumber(v, 4));

export default function LpSolverWasmDemo({ mode, preset, params }: DemoProps) {
  const meta = DEMO_CATALOG['lp-solver-wasm'];
  const embed = mode === 'embed';
  const initialPreset = pickPreset(PRESETS, preset, 1);
  const initialMode = paramChoice<InputMode>(params, 'format', ['simple', 'cplex'], 'simple');
  const [inputMode, setInputMode] = useState<InputMode>(initialMode);
  const [presetId, setPresetId] = useState(initialPreset.id);
  const lp = useLpModel(initialPreset.text, { maxVariables: 30, maxConstraints: 60 });
  const [cplexText, setCplexText] = useState(CPLEX_SAMPLE);
  const [solver, setSolver] = useState<SolverState>({ kind: 'idle' });
  const [summary, setSummary] = useState<HighsSummary | null>(null);
  const [solveError, setSolveError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const highsRef = useRef<Highs | null>(null);
  const mounted = useRef(true);
  const modeId = useId();
  const cplexId = useId();

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const model = inputMode === 'simple' && lp.state.ok ? lp.state.model : null;
  const cplex = useMemo(() => (model ? toCplexLp(model) : null), [model]);
  const [solvedFor, setSolvedFor] = useState<string | null>(null);
  const currentInput = inputMode === 'simple' ? (cplex?.text ?? null) : cplexText;
  const stale = summary !== null && solvedFor !== currentInput;

  const runSolve = (highs: Highs) => {
    setSolveError(null);
    if (!currentInput || !currentInput.trim()) {
      setSolveError('There is no valid model to solve yet.');
      return;
    }
    try {
      const raw = highs.solve(currentInput) as unknown as HighsSolutionLike;
      const result =
        inputMode === 'simple' && model && cplex
          ? summarizeHighsSolution(raw, { columns: cplex.columns, variableNames: model.variables, rowNames: model.constraints.map((c) => c.name), objectiveConstant: model.objectiveConstant })
          : summarizeHighsSolution(raw);
      setSolvedFor(currentInput);
      setSummary(result);
      setAnnouncement(`${result.status}.${result.objective !== null ? ` Objective ${f(result.objective)}.` : ''}`);
    } catch (error) {
      const message = error instanceof Error ? error.message.split('(see')[0].trim() : String(error);
      setSummary(null);
      setSolveError(`HiGHS could not read or solve the model: ${message}`);
      setAnnouncement('The solver reported an error.');
    }
  };

  const solve = async () => {
    if (highsRef.current) {
      runSolve(highsRef.current);
      return;
    }
    setSolver({ kind: 'loading' });
    setAnnouncement('Loading the solver…');
    try {
      const highs = await loadHighs();
      if (!mounted.current) return;
      highsRef.current = highs;
      setSolver({ kind: 'ready' });
      runSolve(highs);
    } catch (error) {
      if (!mounted.current) return;
      const message = error instanceof Error ? error.message : String(error);
      setSolver({ kind: 'error', message });
      setAnnouncement(`Could not load the solver: ${message}`);
    }
  };

  const reset = () => {
    setInputMode(initialMode);
    setPresetId(initialPreset.id);
    lp.setText(initialPreset.text);
    setCplexText(CPLEX_SAMPLE);
    setSummary(null);
    setSolveError(null);
    setSolvedFor(null);
  };

  const loading = solver.kind === 'loading';
  const solveLabel = loading ? 'Loading solver…' : solver.kind === 'error' ? 'Retry loading the solver' : highsRef.current ? 'Solve' : 'Load solver and solve';

  const editor =
    inputMode === 'simple' ? (
      <LpEditor
        value={lp.text}
        onChange={(t) => {
          lp.setText(t);
          setPresetId(PRESETS.find((p) => p.text === t)?.id ?? '');
        }}
        state={lp.state}
        presets={PRESETS}
        presetId={presetId}
        onPresetChange={(p) => {
          setPresetId(p.id);
          lp.setText(p.text);
        }}
        rows={embed ? 4 : 7}
        help='Up to 30 variables. One line each: objective ("max 3x + 2y"), constraints, then "x, y >= 0". Optional: "int x", "free y".'
      />
    ) : (
      <div className={labelClass}>
        <label htmlFor={cplexId}>Model (CPLEX LP format)</label>
        <textarea
          id={cplexId}
          value={cplexText}
          onChange={(e) => setCplexText(e.target.value)}
          rows={embed ? 6 : 11}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          className="w-full resize-y rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono text-sm leading-relaxed text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:focus-visible:outline-blue-400"
        />
      </div>
    );

  const controls = (
    <>
      <div className={labelClass}>
        <label htmlFor={modeId}>Input format</label>
        <select
          id={modeId}
          className={selectClass}
          value={inputMode}
          onChange={(e) => {
            setInputMode(e.target.value as InputMode);
            setSolveError(null);
          }}
        >
          <option value="simple">Simple (this site)</option>
          <option value="cplex">CPLEX LP</option>
        </select>
      </div>
      <button type="button" className={solver.kind === 'error' ? buttonClass : primaryButtonClass} onClick={solve} disabled={loading} aria-busy={loading}>
        {solveLabel}
      </button>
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

  // Picture: only for two-variable models in the simple format.
  const picture = useMemo(() => (model && model.variables.length === 2 ? lpPicture(model) : null), [model]);
  const solutionPoint = summary?.optimal && model && model.variables.length === 2 && !stale ? summary.columns.map((c) => c.value) : null;
  const plot =
    model && picture ? (
      <Plot2D
        title="Feasible region of the model"
        description={solutionPoint ? `HiGHS solution (${solutionPoint.map(f).join(', ')}).` : 'Not solved yet.'}
        xDomain={[picture.bounds.xMin, picture.bounds.xMax]}
        yDomain={[picture.bounds.yMin, picture.bounds.yMax]}
        equalAspect
        height={embed ? 240 : 320}
        xLabel={model.variables[0]}
        yLabel={model.variables[1]}
      >
        {(s) => (
          <g>
            <RegionLayers scales={s} bounds={picture.bounds} region={picture.region} lines={picture.lines} labels={!embed} />
            {solutionPoint && solutionPoint[0] !== null && solutionPoint[1] !== null ? (
              <rect
                x={s.x(solutionPoint[0]) - 7}
                y={s.y(solutionPoint[1]) - 7}
                width={14}
                height={14}
                fill={OR_COLORS.optimal}
                stroke={OR_COLORS.surface}
                strokeWidth={2}
                transform={`rotate(45 ${s.x(solutionPoint[0])} ${s.y(solutionPoint[1])})`}
              >
                <title>{`HiGHS solution (${solutionPoint.map(f).join(', ')})`}</title>
              </rect>
            ) : null}
          </g>
        )}
      </Plot2D>
    ) : (
      <p className="rounded-md border border-dashed border-slate-300 p-4 text-sm text-slate-600 dark:border-slate-600 dark:text-slate-300">
        The picture is drawn for two-variable models in the simple format. Larger or CPLEX-format models are listed in the solution tables only.
      </p>
    );

  // Cross-check continuous models in the simple format against the tableau simplex.
  const crossCheck = useMemo(() => {
    if (!summary?.optimal || stale || !model || model.integer.some(Boolean)) return null;
    const ours = solveLp(model);
    return ours.status === 'optimal' && ours.objective !== null ? ours.objective : null;
  }, [summary, stale, model]);

  const summaryView = summary ? (
    <div className="flex flex-col gap-2">
      {stale ? <p className="text-amber-800 dark:text-amber-300">The model changed since this solve; press Solve again.</p> : null}
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        <dt>Status</dt>
        <dd>{summary.status}</dd>
        <dt>Objective</dt>
        <dd className={statClass}>{f(summary.objective)}</dd>
        {crossCheck !== null ? (
          <>
            <dt>Tableau simplex</dt>
            <dd className={statClass}>
              {f(crossCheck)} {Math.abs(crossCheck - (summary.objective ?? NaN)) <= 1e-6 * Math.max(1, Math.abs(crossCheck)) ? '(agrees)' : '(differs)'}
            </dd>
          </>
        ) : null}
      </dl>
      <p>{summary.message}</p>
    </div>
  ) : (
    <p>
      {solver.kind === 'idle'
        ? `Nothing is downloaded until you press “Load solver and solve” (HiGHS ${HIGHS_VERSION}, about 1.4 MB compressed, cached by the browser).`
        : solver.kind === 'loading'
          ? 'Downloading and starting the solver…'
          : solver.kind === 'error'
            ? 'The solver is not available. Check your connection and retry.'
            : 'Solver ready. Press Solve.'}
    </p>
  );

  const details =
    summary && summary.optimal ? (
      <div className="grid gap-3 md:grid-cols-2">
        <table className={tableClass}>
          <caption>Variables</caption>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Type</th>
              <th scope="col">Value</th>
              <th scope="col">Reduced cost</th>
            </tr>
          </thead>
          <tbody>
            {summary.columns.map((c) => (
              <tr key={c.key}>
                <th scope="row" className="!text-left">
                  {c.name}
                </th>
                <td className="!text-left">{c.type === 'Integer' ? 'integer' : 'continuous'}</td>
                <td>{f(c.value)}</td>
                <td>{f(c.reducedCost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {summary.rows.length ? (
          <table className={tableClass}>
            <caption>Constraints</caption>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Activity</th>
                <th scope="col">Dual (shadow price)</th>
              </tr>
            </thead>
            <tbody>
              {summary.rows.map((r) => (
                <tr key={r.name}>
                  <th scope="row" className="!text-left">
                    {r.name}
                  </th>
                  <td>{f(r.activity)}</td>
                  <td>{f(r.dual)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-sm">The model has no constraints.</p>
        )}
      </div>
    ) : null;

  const generated =
    inputMode === 'simple' && cplex && !embed ? (
      <details className="text-sm">
        <summary className="cursor-pointer select-none py-1 font-medium">CPLEX LP text sent to the solver</summary>
        <pre className="mt-1 overflow-x-auto rounded-md bg-slate-50 p-2 font-mono text-xs dark:bg-slate-800">{cplex.text}</pre>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Variables and rows are renamed v1…, r1… so names never clash with LP-format keywords; the tables map them back.</p>
      </details>
    ) : null;

  const errorText =
    solver.kind === 'error'
      ? `Could not load the solver: ${solver.message}`
      : solveError ?? (inputMode === 'simple' && !lp.state.ok ? 'The model text has errors (see the editor).' : null);

  return (
    <DemoFrame
      demoId="lp-solver-wasm"
      title={meta.title}
      claim="A production-grade LP/MIP solver, compiled to WebAssembly, runs entirely in your browser: no server sees your model."
      mode={mode}
      controls={controls}
      plot={plot}
      summary={summaryView}
      details={
        details || generated ? (
          <div className="flex flex-col gap-3">
            {details}
            {generated}
          </div>
        ) : null
      }
      announcement={announcement}
      onReset={reset}
      error={errorText}
      footer={
        <>
          Solver: <a className="underline" href={HIGHS_PROJECT_URL}>HiGHS</a> {HIGHS_VERSION} via the{' '}
          <a className="underline" href={HIGHS_JS_URL}>highs-js</a> WebAssembly build, MIT licence (<a className="underline" href={withBasePath(HIGHS_LICENSE_URL)}>licence text</a>). Loaded from this site only when you ask for it. Example models are toy data.
        </>
      }
    />
  );
}
