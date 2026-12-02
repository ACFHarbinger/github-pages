'use client';

import React, { useId, useMemo, useState } from 'react';
import type { MouseEvent } from 'react';
import type { DemoProps } from '@/src/demos/types';
import { DEMO_CATALOG } from '@/src/demos/catalog';
import {
  ROUTING_LIMITS,
  distanceMatrix,
  nodesOf,
  randomRoutingInstance,
  routeLength,
  routeLoad,
  solveCvrp,
  solveTsp,
} from '@/src/simulations/optimization/routing';
import type { InstanceKind, RoutingInstance, RoutingStep, TspConstruction, TspImprovement, VrpConstruction } from '@/src/simulations/optimization/routing';
import { createRng } from '@/src/simulations/optimization/rng';
import { formatNumber } from '@/src/simulations/optimization/format';
import {
  DemoFrame,
  OR_COLORS,
  PlaybackControls,
  Plot2D,
  buttonClass,
  createPlotScales,
  inputClass,
  labelClass,
  paramChoice,
  paramNumber,
  paramSeed,
  pathFromPoints,
  primaryButtonClass,
  selectClass,
  seriesColor,
  svgPointFromClient,
  tableClass,
  usePlayback,
} from '../shared';

type Problem = 'tsp' | 'cvrp';

const TSP_CONSTRUCTIONS: Record<TspConstruction, string> = { nearest: 'Nearest neighbour', insertion: 'Cheapest insertion' };
const TSP_IMPROVEMENTS: Record<TspImprovement, string> = {
  none: 'None',
  '2opt': '2-opt',
  oropt: 'Or-opt',
  '2opt+oropt': '2-opt then Or-opt',
  anneal: 'Simulated annealing',
};
const VRP_CONSTRUCTIONS: Record<VrpConstruction, string> = { savings: 'Clarke-Wright savings', sweep: 'Sweep' };

const MAP_W = 420;
const MAP_H = 380;
const MAP_MARGIN = { top: 10, right: 10, bottom: 30, left: 36 };

const pointsOf = (inst: RoutingInstance, route: readonly number[], open: boolean) => {
  const nodes = nodesOf(inst);
  return [nodes[0], ...route.map((k) => nodes[k]), ...(open || route.length === 0 ? [] : [nodes[0]])];
};

/**
 * TSP and capacitated VRP heuristics on a seeded map: construct a tour or set
 * of routes, then improve it with local search, step by step.
 */
export default function TspVrpDemo({ mode, preset, params }: DemoProps) {
  const embed = mode === 'embed';
  const uid = useId();
  const defaults = useMemo(() => {
    const problem = paramChoice(params, 'problem', ['tsp', 'cvrp'] as const, preset === 'cvrp' ? 'cvrp' : 'tsp');
    const kind = paramChoice(params, 'kind', ['uniform', 'clustered'] as const, preset === 'clustered' ? 'clustered' : 'uniform');
    const n = paramNumber(params, 'n', embed ? 10 : 14, { min: ROUTING_LIMITS.minCustomers, max: ROUTING_LIMITS.maxCustomers, integer: true });
    const capacity = paramNumber(params, 'capacity', 25, { min: 1, max: 200, integer: true });
    const seed = paramSeed(params, 11);
    return { problem, kind, n, capacity, seed: typeof seed === 'number' ? seed : createRng(seed).seed };
  }, [params, preset, embed]);

  const [problem, setProblem] = useState<Problem>(defaults.problem);
  const [kind, setKind] = useState<InstanceKind>(defaults.kind);
  const [count, setCount] = useState(defaults.n);
  const [seed, setSeed] = useState(defaults.seed);
  const [instance, setInstance] = useState<RoutingInstance>(() => randomRoutingInstance(createRng(defaults.seed), defaults.n, defaults.kind, defaults.capacity));
  const [tspC, setTspC] = useState<TspConstruction>('nearest');
  const [tspI, setTspI] = useState<TspImprovement>('2opt');
  const [vrpC, setVrpC] = useState<VrpConstruction>('savings');
  const [vrpImprove, setVrpImprove] = useState(true);
  const [newX, setNewX] = useState('25');
  const [newY, setNewY] = useState('75');
  const [newDemand, setNewDemand] = useState('5');
  const [capacityText, setCapacityText] = useState(String(defaults.capacity));

  const regenerate = (nextSeed: number, nextKind = kind, nextCount = count) => {
    setSeed(nextSeed);
    setInstance(randomRoutingInstance(createRng(nextSeed), nextCount, nextKind, instance.capacity));
  };
  const reset = () => {
    setProblem(defaults.problem);
    setKind(defaults.kind);
    setCount(defaults.n);
    setSeed(defaults.seed);
    setCapacityText(String(defaults.capacity));
    setInstance(randomRoutingInstance(createRng(defaults.seed), defaults.n, defaults.kind, defaults.capacity));
    setTspC('nearest');
    setTspI('2opt');
    setVrpC('savings');
    setVrpImprove(true);
  };

  const capacityValue = Number(capacityText);
  const capacityError = !(Number.isFinite(capacityValue) && capacityValue > 0) ? 'Vehicle capacity must be a positive number.' : null;
  const effective = useMemo(() => ({ ...instance, capacity: capacityError ? instance.capacity : capacityValue }), [instance, capacityValue, capacityError]);

  const trace = useMemo(() => {
    if (problem === 'tsp') return solveTsp(effective, tspC, tspI, createRng(seed).fork('anneal'));
    return solveCvrp(effective, vrpC, vrpImprove);
  }, [problem, effective, tspC, tspI, vrpC, vrpImprove, seed]);

  const steps = trace.steps;
  const pb = usePlayback({ length: Math.max(1, steps.length), intervalMs: problem === 'tsp' && tspI === 'anneal' ? 120 : 500, resetKey: trace });
  const step: RoutingStep | null = steps.length ? steps[Math.min(pb.index, steps.length - 1)] : null;
  const error = capacityError ?? trace.error;

  // ------------------------------------------------------------ customers
  const addCustomer = (x: number, y: number) => {
    const demand = Math.max(0, Math.round(Number(newDemand) || 0));
    setInstance((inst) => {
      if (inst.customers.length >= ROUTING_LIMITS.maxCustomers) return inst;
      const clamp = (v: number) => Math.round(Math.max(0, Math.min(100, v)) * 10) / 10;
      return { ...inst, customers: [...inst.customers, { x: clamp(x), y: clamp(y), demand }] };
    });
  };
  const removeLast = () => setInstance((inst) => ({ ...inst, customers: inst.customers.slice(0, -1) }));
  const full = instance.customers.length >= ROUTING_LIMITS.maxCustomers;

  const onMapClick = (event: MouseEvent<SVGSVGElement>) => {
    const svg = event.currentTarget;
    const scales = createPlotScales({ width: MAP_W, height: MAP_H, margin: MAP_MARGIN, xDomain: [0, 100], yDomain: [0, 100], equalAspect: true });
    const p = svgPointFromClient(svg, event.clientX, event.clientY);
    const d = scales.toData(p.x - scales.margin.left, p.y - scales.margin.top);
    if (d.x < 0 || d.x > 100 || d.y < 0 || d.y > 100) return;
    addCustomer(d.x, d.y);
  };

  // ------------------------------------------------------------ derived text
  const dist = useMemo(() => distanceMatrix(nodesOf(effective)), [effective]);
  const highlight = new Set(step?.highlight ?? []);
  const nodes = nodesOf(instance);
  const showLabels = instance.customers.length <= 20;
  const announcement = step ? `${step.algorithm}: ${step.message} Length ${formatNumber(step.length, 1)}.` : '';
  const history = steps.map((s, k) => ({ k, length: s.length, closed: !s.open && (problem === 'tsp' ? s.routes[0]?.length === instance.customers.length : s.routes.flat().length === instance.customers.length) }));

  const routeRows = step
    ? step.routes
        .map((r, k) => ({ k, r, load: routeLoad(effective, r), len: routeLength(dist, r, step.open) }))
        .filter((row) => row.r.length > 0)
    : [];

  const summary = step ? (
    <div className="flex flex-col gap-2">
      <p>
        <span className="font-semibold">{step.algorithm}</span> ({step.phase === 'construct' ? 'construction' : step.phase === 'improve' ? 'improvement' : 'finished'}): {step.message}
      </p>
      <p className="tabular-nums">
        {problem === 'tsp' ? 'Tour length' : 'Total distance'}: <span className="font-semibold">{formatNumber(step.length, 1)}</span>
        {step.open ? ' (path so far, return leg not yet added)' : ''}
        {problem === 'cvrp' ? ` · ${routeRows.length} vehicle${routeRows.length === 1 ? '' : 's'}` : ''}
      </p>
      {problem === 'cvrp' && routeRows.length ? (
        <table className={tableClass}>
          <caption>Routes in this step</caption>
          <thead>
            <tr>
              <th scope="col">Vehicle</th>
              <th scope="col">Stops</th>
              <th scope="col">Load</th>
              <th scope="col">Length</th>
            </tr>
          </thead>
          <tbody>
            {routeRows.map(({ k, r, load, len }) => (
              <tr key={k}>
                <th scope="row" className="whitespace-nowrap text-left">
                  <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm align-middle" style={{ background: seriesColor(k) }} aria-hidden="true" />
                  {k + 1}
                </th>
                <td className="text-left">{r.join('-')}</td>
                <td>
                  {load}/{effective.capacity}
                </td>
                <td>{formatNumber(len, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  ) : (
    <p>No routes to show.</p>
  );

  // ------------------------------------------------------------ map
  const map = (
    <Plot2D
      title={problem === 'tsp' ? 'Tour map' : 'Route map'}
      description={`Depot at (50, 50) and ${instance.customers.length} customers on a 100 by 100 square. Click to add a customer. The customer table lists every point.`}
      width={MAP_W}
      height={MAP_H}
      margin={MAP_MARGIN}
      xDomain={[0, 100]}
      yDomain={[0, 100]}
      equalAspect
      ticks={5}
      svgProps={{ onClick: onMapClick, style: { cursor: full ? 'not-allowed' : 'crosshair' } }}
    >
      {(s) => (
        <g>
          {step?.routes.map((r, k) => {
            if (r.length === 0) return null;
            const color = problem === 'tsp' ? seriesColor(0) : seriesColor(k);
            return (
              <path
                key={k}
                d={pathFromPoints(pointsOf(instance, r, step.open), s)}
                fill="none"
                stroke={color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeDasharray={problem === 'cvrp' && k >= 8 ? '4 3' : undefined}
              >
                <title>{problem === 'tsp' ? `Tour: ${r.join('-')}` : `Vehicle ${k + 1}: ${r.join('-')}`}</title>
              </path>
            );
          })}
          {instance.customers.map((c, i) => {
            const node = i + 1;
            const [px, py] = s.toPx(c);
            const hot = highlight.has(node);
            return (
              <g key={node}>
                <circle cx={px} cy={py} r={hot ? 6 : 4.5} fill={hot ? OR_COLORS.current : OR_COLORS.surface} stroke={hot ? OR_COLORS.surface : OR_COLORS.ink} strokeWidth={hot ? 2 : 1.5}>
                  <title>{`Customer ${node} at (${formatNumber(c.x, 1)}, ${formatNumber(c.y, 1)})${problem === 'cvrp' ? `, demand ${c.demand}` : ''}`}</title>
                </circle>
                {showLabels ? (
                  <text
                    x={px + 6}
                    y={py - 6}
                    fontSize={10}
                    pointerEvents="none"
                    style={{ fill: OR_COLORS.ink2, paintOrder: 'stroke', stroke: OR_COLORS.surface, strokeWidth: 3 }}
                  >
                    {node}
                  </text>
                ) : null}
              </g>
            );
          })}
          {(() => {
            const [dx, dy] = s.toPx(nodes[0]);
            return (
              <rect x={dx - 6} y={dy - 6} width={12} height={12} fill={OR_COLORS.ink} stroke={OR_COLORS.surface} strokeWidth={2}>
                <title>Depot at (50, 50)</title>
              </rect>
            );
          })()}
        </g>
      )}
    </Plot2D>
  );

  const closedHistory = history.filter((h) => h.closed);
  const historyChart =
    !embed && closedHistory.length > 1 ? (
      <Plot2D
        title="Length per step"
        description={`Length of each complete ${problem === 'tsp' ? 'tour' : 'solution'} in the trace, from ${formatNumber(closedHistory[0].length, 1)} to ${formatNumber(closedHistory[closedHistory.length - 1].length, 1)}.`}
        width={MAP_W}
        height={150}
        margin={{ top: 10, right: 12, bottom: 30, left: 44 }}
        xDomain={[closedHistory[0].k, Math.max(closedHistory[0].k + 1, closedHistory[closedHistory.length - 1].k)]}
        yDomain={[Math.min(...closedHistory.map((h) => h.length)) * 0.97, Math.max(...closedHistory.map((h) => h.length)) * 1.01]}
        ticks={5}
        xLabel="step"
        yLabel="length"
        format={(v) => formatNumber(v, 0)}
      >
        {(s) => {
          const cur = closedHistory.find((h) => h.k === pb.index);
          return (
            <g>
              <path d={pathFromPoints(closedHistory.map((h) => ({ x: h.k, y: h.length })), s)} fill="none" stroke={seriesColor(0)} strokeWidth={2} />
              {cur ? (
                <circle cx={s.x(cur.k)} cy={s.y(cur.length)} r={5} fill={OR_COLORS.current} stroke={OR_COLORS.surface} strokeWidth={2}>
                  <title>{`Step ${cur.k + 1}: length ${formatNumber(cur.length, 1)}`}</title>
                </circle>
              ) : null}
            </g>
          );
        }}
      </Plot2D>
    ) : null;

  // Embeds pass the map SVG directly so DemoFrame's 300px cap on a direct <svg> child applies.
  const plot = historyChart ? (
    <div className="flex flex-col gap-2">
      {map}
      {historyChart}
    </div>
  ) : (
    map
  );

  // ------------------------------------------------------------ controls
  const algorithmControls =
    problem === 'tsp' ? (
      <>
        <label className={labelClass} htmlFor={`${uid}-tc`}>
          Construction
          <select id={`${uid}-tc`} className={selectClass} value={tspC} onChange={(e) => setTspC(e.target.value as TspConstruction)}>
            {Object.entries(TSP_CONSTRUCTIONS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass} htmlFor={`${uid}-ti`}>
          Improvement
          <select id={`${uid}-ti`} className={selectClass} value={tspI} onChange={(e) => setTspI(e.target.value as TspImprovement)}>
            {Object.entries(TSP_IMPROVEMENTS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </>
    ) : (
      <>
        <label className={labelClass} htmlFor={`${uid}-vc`}>
          Construction
          <select id={`${uid}-vc`} className={selectClass} value={vrpC} onChange={(e) => setVrpC(e.target.value as VrpConstruction)}>
            {Object.entries(VRP_CONSTRUCTIONS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass} htmlFor={`${uid}-cap`}>
          Capacity
          <input
            id={`${uid}-cap`}
            className={`${inputClass} w-20`}
            type="number"
            inputMode="numeric"
            min={1}
            value={capacityText}
            onChange={(e) => setCapacityText(e.target.value)}
          />
        </label>
        <label className="flex min-h-[40px] items-center gap-2 text-sm">
          <input type="checkbox" checked={vrpImprove} onChange={(e) => setVrpImprove(e.target.checked)} />
          2-opt each route
        </label>
      </>
    );

  const controls = (
    <>
      <label className={labelClass} htmlFor={`${uid}-problem`}>
        Problem
        <select id={`${uid}-problem`} className={selectClass} value={problem} onChange={(e) => setProblem(e.target.value as Problem)}>
          <option value="tsp">TSP (one tour)</option>
          <option value="cvrp">CVRP (capacitated vehicles)</option>
        </select>
      </label>
      {algorithmControls}
      <label className={labelClass} htmlFor={`${uid}-kind`}>
        Customers
        <select
          id={`${uid}-kind`}
          className={selectClass}
          value={kind}
          onChange={(e) => {
            const k = e.target.value as InstanceKind;
            setKind(k);
            regenerate(seed, k);
          }}
        >
          <option value="uniform">Uniform</option>
          <option value="clustered">Clustered</option>
        </select>
      </label>
      <label className={labelClass} htmlFor={`${uid}-n`}>
        How many
        <select
          id={`${uid}-n`}
          className={selectClass}
          value={count}
          onChange={(e) => {
            const c = Number(e.target.value);
            setCount(c);
            regenerate(seed, kind, c);
          }}
        >
          {[6, 10, 14, 20, 30, 40].map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      <button type="button" className={buttonClass} onClick={() => regenerate(seed + 1)}>
        New instance
      </button>
      <span className="self-center text-xs text-slate-600 dark:text-slate-300">seed {seed}</span>
      <div className="w-full">
        <PlaybackControls playback={pb} stepNoun="Step" compact={embed} label="Step through the heuristic" />
      </div>
    </>
  );

  const addForm = (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const x = Number(newX);
        const y = Number(newY);
        if (Number.isFinite(x) && Number.isFinite(y)) addCustomer(x, y);
      }}
    >
      <label className={labelClass} htmlFor={`${uid}-x`}>
        x (0-100)
        <input id={`${uid}-x`} className={`${inputClass} w-20`} type="number" min={0} max={100} value={newX} onChange={(e) => setNewX(e.target.value)} />
      </label>
      <label className={labelClass} htmlFor={`${uid}-y`}>
        y (0-100)
        <input id={`${uid}-y`} className={`${inputClass} w-20`} type="number" min={0} max={100} value={newY} onChange={(e) => setNewY(e.target.value)} />
      </label>
      <label className={labelClass} htmlFor={`${uid}-d`}>
        Demand
        <input id={`${uid}-d`} className={`${inputClass} w-20`} type="number" min={0} value={newDemand} onChange={(e) => setNewDemand(e.target.value)} />
      </label>
      <button type="submit" className={primaryButtonClass} disabled={full}>
        Add customer
      </button>
      <button type="button" className={buttonClass} onClick={removeLast} disabled={instance.customers.length === 0}>
        Remove last
      </button>
      <p className="w-full text-xs text-slate-600 dark:text-slate-300">You can also click the map to add a customer with this demand (up to {ROUTING_LIMITS.maxCustomers}).</p>
    </form>
  );

  const customerTable = (
    <table className={tableClass}>
      <caption>Customers (toy coordinates on a 100 × 100 square; depot at 50, 50)</caption>
      <thead>
        <tr>
          <th scope="col">Customer</th>
          <th scope="col">x</th>
          <th scope="col">y</th>
          <th scope="col">Demand</th>
        </tr>
      </thead>
      <tbody>
        {instance.customers.map((c, i) => (
          <tr key={i}>
            <th scope="row">{i + 1}</th>
            <td>{formatNumber(c.x, 1)}</td>
            <td>{formatNumber(c.y, 1)}</td>
            <td>{c.demand}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <DemoFrame
      demoId="tsp-vrp"
      title={DEMO_CATALOG['tsp-vrp'].title}
      claim="Fast construction heuristics give a reasonable first route, and local search moves such as 2-opt shorten it without ever making it longer."
      mode={mode}
      controls={controls}
      plot={plot}
      summary={summary}
      announcement={announcement}
      onReset={reset}
      error={error}
      details={
        embed ? (
          <details>
            <summary className="cursor-pointer text-sm font-medium">Add customers and see the data</summary>
            {addForm}
            {customerTable}
          </details>
        ) : (
          <div className="flex flex-col gap-3">
            {addForm}
            {customerTable}
          </div>
        )
      }
      footer="Toy, seeded random instances; Euclidean distances. These heuristics give good routes quickly but carry no optimality guarantee."
    />
  );
}
