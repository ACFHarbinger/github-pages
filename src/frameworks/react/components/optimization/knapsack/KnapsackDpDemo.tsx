'use client';

import React, { useId, useMemo, useState } from 'react';
import { scaleBand, scaleLinear } from 'd3';
import type { DemoProps } from '@/src/demos/types';
import { DEMO_CATALOG } from '@/src/demos/catalog';
import {
  KNAPSACK_LIMITS,
  KNAPSACK_PRESETS,
  fractionalBound,
  greedyByRatio,
  randomKnapsack,
  solveKnapsackDp,
  validateKnapsack,
} from '@/src/simulations/optimization/knapsack';
import type { KnapsackInstance } from '@/src/simulations/optimization/knapsack';
import { createRng } from '@/src/simulations/optimization/rng';
import { formatNumber } from '@/src/simulations/optimization/format';
import {
  DemoFrame,
  OR_COLORS,
  PlaybackControls,
  PlotSvg,
  buttonClass,
  inputClass,
  labelClass,
  paramSeed,
  pickPreset,
  selectClass,
  seriesColor,
  tableClass,
  usePlayback,
} from '../shared';

interface DraftItem {
  name: string;
  weight: string;
  value: string;
}

interface Draft {
  capacity: string;
  items: DraftItem[];
}

const toDraft = (inst: KnapsackInstance): Draft => ({
  capacity: String(inst.capacity),
  items: inst.items.map((it) => ({ name: it.name, weight: String(it.weight), value: String(it.value) })),
});

const fromDraft = (d: Draft): KnapsackInstance => ({
  capacity: d.capacity.trim() === '' ? NaN : Number(d.capacity),
  items: d.items.map((it) => ({
    name: it.name,
    weight: it.weight.trim() === '' ? NaN : Number(it.weight),
    value: it.value.trim() === '' ? NaN : Number(it.value),
  })),
});

const RANDOM_ID = 'random';

function initialDraft(preset: string | undefined, seed: number | string): { id: string; draft: Draft } {
  if (preset === RANDOM_ID) return { id: RANDOM_ID, draft: toDraft(randomKnapsack(createRng(seed), 6, 15)) };
  const p = pickPreset(KNAPSACK_PRESETS, preset);
  return { id: p.id, draft: toDraft(p.instance) };
}

const names = (inst: KnapsackInstance, idx: readonly number[]) => (idx.length ? idx.map((k) => inst.items[k].name).join(', ') : 'none');

/**
 * 0/1 knapsack by dynamic programming: the table V[i][w] fills one cell per
 * step, then backtracking recovers the chosen items; greedy-by-ratio and the
 * fractional (LP) bound are shown for comparison.
 */
export default function KnapsackDpDemo({ mode, preset, params }: DemoProps) {
  const embed = mode === 'embed';
  const seed0 = paramSeed(params, 7);
  const start = useMemo(() => initialDraft(preset, seed0), [preset, seed0]);
  const [presetId, setPresetId] = useState(start.id);
  const [draft, setDraft] = useState<Draft>(start.draft);
  const [seed, setSeed] = useState<number>(typeof seed0 === 'number' ? seed0 : 7);
  const uid = useId();

  const instance = useMemo(() => fromDraft(draft), [draft]);
  const errors = useMemo(() => validateKnapsack(instance), [instance]);
  const valid = errors.length === 0;
  const solved = useMemo(() => {
    if (!valid) return null;
    return { dp: solveKnapsackDp(instance), greedy: greedyByRatio(instance), frac: fractionalBound(instance) };
  }, [instance, valid]);

  // Index k < steps.length: cell k is being evaluated; k === steps.length: backtracking view.
  const length = solved ? solved.dp.steps.length + 1 : 1;
  const pb = usePlayback({ length, intervalMs: 350, resetKey: solved });
  const stepIndex = Math.min(pb.index, length - 1);
  const finished = !solved || stepIndex >= solved.dp.steps.length;
  const cell = solved && !finished ? solved.dp.steps[stepIndex] : null;

  const setPreset = (id: string) => {
    setPresetId(id);
    if (id === RANDOM_ID) setDraft(toDraft(randomKnapsack(createRng(seed), 6, 15)));
    else setDraft(toDraft(pickPreset(KNAPSACK_PRESETS, id).instance));
  };
  const reroll = () => {
    const next = seed + 1;
    setSeed(next);
    setPresetId(RANDOM_ID);
    setDraft(toDraft(randomKnapsack(createRng(next), 6, 15)));
  };
  const reset = () => {
    setPresetId(start.id);
    setDraft(start.draft);
  };
  const editItem = (k: number, field: keyof DraftItem, value: string) =>
    setDraft((d) => ({ ...d, items: d.items.map((it, j) => (j === k ? { ...it, [field]: value } : it)) }));
  const addItem = () =>
    setDraft((d) =>
      d.items.length >= KNAPSACK_LIMITS.maxItems ? d : { ...d, items: [...d.items, { name: String.fromCharCode(65 + d.items.length), weight: '2', value: '3' }] },
    );
  const removeItem = (k: number) => setDraft((d) => ({ ...d, items: d.items.filter((_, j) => j !== k) }));

  // ------------------------------------------------------------ text
  let announcement = '';
  let current: React.ReactNode = null;
  if (solved && cell) {
    const item = instance.items[cell.i - 1];
    const takeText = cell.take === null ? `item ${item.name} (weight ${item.weight}) does not fit` : `V[${cell.i - 1}][${cell.w - item.weight}] + ${item.value} = ${cell.take}`;
    current = (
      <p>
        <span className="font-semibold">
          V[{cell.i}][{cell.w}]
        </span>{' '}
        = max(skip V[{cell.i - 1}][{cell.w}] = {cell.skip}, take: {takeText}) = <span className="font-semibold">{cell.value}</span> ({cell.choice === 'take' ? `take ${item.name}` : `skip ${item.name}`})
      </p>
    );
    announcement = `Cell V[${cell.i}][${cell.w}] = ${cell.value}, ${cell.choice === 'take' ? 'take' : 'skip'} item ${item.name}.`;
  } else if (solved) {
    current = (
      <p>
        Table complete. Backtracking from V[{instance.items.length}][{instance.capacity}]: a row whose value differs from the row above means its item was taken.
      </p>
    );
    announcement = `Table complete. Optimum ${solved.dp.optimum} with items ${names(instance, solved.dp.chosen)}.`;
  }

  const summary = solved ? (
    <div className="flex flex-col gap-2">
      {current}
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 tabular-nums">
        <dt>DP optimum</dt>
        <dd>
          {finished ? `${solved.dp.optimum} (items ${names(instance, solved.dp.chosen)}, weight ${solved.dp.totalWeight}/${instance.capacity})` : 'table not finished yet'}
        </dd>
        <dt>Greedy by ratio</dt>
        <dd>
          {solved.greedy.value} (items {names(instance, solved.greedy.chosen)}, weight {solved.greedy.weight})
        </dd>
        <dt>Fractional bound</dt>
        <dd>
          {formatNumber(solved.frac.bound, 2)}
          {solved.frac.splitItem !== null ? ` (${formatNumber(solved.frac.fractions[solved.frac.splitItem], 2)} of ${instance.items[solved.frac.splitItem].name})` : ''}
        </dd>
      </dl>
      <p className="text-xs text-slate-600 dark:text-slate-300">Greedy ≤ DP optimum ≤ fractional bound always holds; the bound is what branch and bound prunes with.</p>
    </div>
  ) : (
    <p>Fix the item table to solve.</p>
  );

  // ------------------------------------------------------------ comparison chart
  const plot = solved ? <ComparisonChart instance={instance} dp={solved.dp} greedy={solved.greedy} frac={solved.frac} showDp={finished} /> : null;

  // ------------------------------------------------------------ DP table
  const n = instance.items.length;
  const W = valid ? instance.capacity : 0;
  const backtrackCells = new Set(finished && solved ? solved.dp.backtrack.map((b) => `${b.i}:${b.w}`) : []);
  const takenRows = new Set(finished && solved ? solved.dp.backtrack.filter((b) => b.took).map((b) => b.i) : []);
  const isFilled = (i: number, w: number) => i === 0 || finished || (i - 1) * (W + 1) + w <= stepIndex;
  const sources = new Set<string>();
  if (cell) {
    sources.add(`${cell.i - 1}:${cell.w}`);
    if (cell.take !== null) sources.add(`${cell.i - 1}:${cell.w - instance.items[cell.i - 1].weight}`);
  }

  const dpTable = solved ? (
    <table className={tableClass}>
      <caption>
        DP table V[i][w]: best value using items 1..i with capacity w. Current cell is boxed (▣), its source cells are marked (◦), backtracked cells are bold.
      </caption>
      <thead>
        <tr>
          <th scope="col">i \ w</th>
          {Array.from({ length: W + 1 }, (_, w) => (
            <th key={w} scope="col">
              {w}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: n + 1 }, (_, i) => (
          <tr key={i}>
            <th scope="row" className="whitespace-nowrap text-left">
              {i === 0 ? '0 (none)' : `${i} ${instance.items[i - 1].name}${takenRows.has(i) ? ' ✓' : ''}`}
            </th>
            {Array.from({ length: W + 1 }, (_, w) => {
              const key = `${i}:${w}`;
              const isCurrent = cell?.i === i && cell?.w === w;
              const isSource = sources.has(key);
              const onPath = backtrackCells.has(key);
              const filled = isFilled(i, w);
              return (
                <td
                  key={w}
                  aria-current={isCurrent ? 'true' : undefined}
                  className={[
                    isCurrent ? 'outline outline-2 -outline-offset-2 outline-orange-500' : '',
                    isSource ? 'bg-sky-100 dark:bg-sky-900/60' : '',
                    onPath ? 'bg-emerald-100 font-bold dark:bg-emerald-900/60' : '',
                    filled ? '' : 'text-slate-400 dark:text-slate-500',
                  ].join(' ')}
                >
                  {isCurrent ? '▣ ' : isSource ? '◦ ' : ''}
                  {filled ? solved.dp.table[i][w] : '·'}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  ) : null;

  // ------------------------------------------------------------ editor
  const editor = (
    <div className="flex flex-col gap-2">
      <table className={tableClass}>
        <caption>Items (toy data). Weights are whole numbers 1-{KNAPSACK_LIMITS.maxWeight}.</caption>
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col">Weight</th>
            <th scope="col">Value</th>
            <th scope="col">Value / weight</th>
            <th scope="col">
              <span className="sr-only">Remove</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {draft.items.map((it, k) => {
            const w = Number(it.weight);
            const v = Number(it.value);
            return (
              <tr key={k}>
                <th scope="row">
                  <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm align-middle" style={{ background: seriesColor(k) }} aria-hidden="true" />
                  {it.name}
                </th>
                <td>
                  <input
                    aria-label={`Weight of item ${it.name}`}
                    className={`${inputClass} w-16`}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={KNAPSACK_LIMITS.maxWeight}
                    value={it.weight}
                    onChange={(e) => editItem(k, 'weight', e.target.value)}
                  />
                </td>
                <td>
                  <input
                    aria-label={`Value of item ${it.name}`}
                    className={`${inputClass} w-16`}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={KNAPSACK_LIMITS.maxValue}
                    value={it.value}
                    onChange={(e) => editItem(k, 'value', e.target.value)}
                  />
                </td>
                <td>{w > 0 && Number.isFinite(v) ? formatNumber(v / w, 2) : '—'}</td>
                <td>
                  <button type="button" className={buttonClass} onClick={() => removeItem(k)} aria-label={`Remove item ${it.name}`}>
                    ✕
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="flex flex-wrap items-end gap-2">
        <button type="button" className={buttonClass} onClick={addItem} disabled={draft.items.length >= KNAPSACK_LIMITS.maxItems}>
          Add item
        </button>
      </div>
    </div>
  );

  const controls = (
    <>
      <label className={labelClass} htmlFor={`${uid}-preset`}>
        Instance
        <select id={`${uid}-preset`} className={selectClass} value={presetId} onChange={(e) => setPreset(e.target.value)}>
          {KNAPSACK_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
          <option value={RANDOM_ID}>Random (seeded)</option>
        </select>
      </label>
      <label className={labelClass} htmlFor={`${uid}-cap`}>
        Capacity W
        <input
          id={`${uid}-cap`}
          className={`${inputClass} w-20`}
          type="number"
          inputMode="numeric"
          min={0}
          max={KNAPSACK_LIMITS.maxCapacity}
          value={draft.capacity}
          onChange={(e) => setDraft((d) => ({ ...d, capacity: e.target.value }))}
        />
      </label>
      <button type="button" className={buttonClass} onClick={reroll}>
        New random instance
      </button>
      <div className="w-full">
        <PlaybackControls playback={pb} stepNoun="Cell" compact={embed} label="Fill the DP table" />
      </div>
    </>
  );

  return (
    <DemoFrame
      demoId="knapsack-dp"
      title={DEMO_CATALOG['knapsack-dp'].title}
      claim="Dynamic programming fills a table of best values for every item prefix and capacity, and always beats or ties the greedy ratio rule."
      mode={mode}
      controls={controls}
      plot={plot}
      summary={summary}
      announcement={announcement}
      onReset={reset}
      error={valid ? null : errors.join(' ')}
      details={
        <div className="flex flex-col gap-3">
          {embed ? (
            <details>
              <summary className="cursor-pointer text-sm font-medium">Edit items</summary>
              {editor}
            </details>
          ) : (
            editor
          )}
          {embed ? (
            <details>
              <summary className="cursor-pointer text-sm font-medium">DP table</summary>
              {dpTable}
            </details>
          ) : (
            dpTable
          )}
        </div>
      }
      footer="Toy, illustrative instances. The DP runs in O(nW) time, pseudo-polynomial in the capacity."
    />
  );
}

interface ChartProps {
  instance: KnapsackInstance;
  dp: ReturnType<typeof solveKnapsackDp>;
  greedy: ReturnType<typeof greedyByRatio>;
  frac: ReturnType<typeof fractionalBound>;
  showDp: boolean;
}

/** Two small panels: value by method (bars), and which items fill the capacity (stacked by weight). */
function ComparisonChart({ instance, dp, greedy, frac, showDp }: ChartProps) {
  const width = 480;
  const height = 250;
  const left = 112;
  const right = 40;
  const rows = [
    { label: 'Greedy', value: greedy.value, chosen: greedy.chosen, fractions: null as number[] | null },
    { label: 'DP optimum', value: showDp ? dp.optimum : null, chosen: showDp ? dp.chosen : [], fractions: null },
    { label: 'Fractional bound', value: frac.bound, chosen: [] as number[], fractions: frac.fractions },
  ];
  const maxValue = Math.max(1, frac.bound, dp.optimum);
  const x = scaleLinear().domain([0, maxValue]).range([0, width - left - right]);
  const band = scaleBand<string>().domain(rows.map((r) => r.label)).range([22, 110]).padding(0.3);
  const wx = scaleLinear().domain([0, Math.max(1, instance.capacity)]).range([0, width - left - right]);
  const band2 = scaleBand<string>().domain(rows.map((r) => r.label)).range([146, 236]).padding(0.3);
  const description = rows
    .map((r) => `${r.label}: ${r.value === null ? 'pending' : formatNumber(r.value, 2)}`)
    .join('; ');

  return (
    <PlotSvg width={width} height={height} title="Value by method and capacity used" description={description}>
      <g fontSize={11}>
        <text x={0} y={12} style={{ fill: OR_COLORS.ink }} fontWeight={600}>
          Total value
        </text>
        {rows.map((r) => {
          const y = band(r.label) ?? 0;
          const h = band.bandwidth();
          return (
            <g key={r.label}>
              <text x={left - 6} y={y + h / 2} dy="0.32em" textAnchor="end" style={{ fill: OR_COLORS.ink }}>
                {r.label}
              </text>
              {r.value === null ? (
                <text x={left} y={y + h / 2} dy="0.32em" style={{ fill: OR_COLORS.ink2 }}>
                  finish the table…
                </text>
              ) : (
                <>
                  <rect x={left} y={y} width={Math.max(1, x(r.value))} height={h} rx={3} fill={OR_COLORS.feasibleEdge}>
                    <title>{`${r.label}: ${formatNumber(r.value, 2)}`}</title>
                  </rect>
                  <text x={left + x(r.value) + 4} y={y + h / 2} dy="0.32em" style={{ fill: OR_COLORS.ink }} className="tabular-nums">
                    {formatNumber(r.value, 2)}
                  </text>
                </>
              )}
            </g>
          );
        })}
        <text x={0} y={136} style={{ fill: OR_COLORS.ink }} fontWeight={600}>
          Capacity used (W = {instance.capacity})
        </text>
        {rows.map((r) => {
          const y = band2(r.label) ?? 0;
          const h = band2.bandwidth();
          let acc = 0;
          const parts = r.fractions
            ? r.fractions.map((f, k) => ({ k, f })).filter((p) => p.f > 0)
            : r.chosen.map((k) => ({ k, f: 1 }));
          return (
            <g key={r.label}>
              <text x={left - 6} y={y + h / 2} dy="0.32em" textAnchor="end" style={{ fill: OR_COLORS.ink }}>
                {r.label}
              </text>
              <rect x={left} y={y} width={wx(instance.capacity)} height={h} fill="none" stroke={OR_COLORS.axis} strokeDasharray="3 3" />
              {parts.map(({ k, f }) => {
                const item = instance.items[k];
                const w = item.weight * f;
                const x0 = wx(acc);
                acc += w;
                const pw = Math.max(0, wx(w) - 2);
                return (
                  <g key={k}>
                    <rect x={left + x0} y={y} width={pw} height={h} rx={2} fill={seriesColor(k)} stroke={OR_COLORS.surface} strokeWidth={1}>
                      <title>{`${item.name}: weight ${formatNumber(w, 2)}${f < 1 ? ` (${formatNumber(f, 2)} of the item)` : ''}, value ${formatNumber(item.value * f, 2)}`}</title>
                    </rect>
                    {pw > 16 ? (
                      <text
                        x={left + x0 + pw / 2}
                        y={y + h / 2}
                        dy="0.32em"
                        textAnchor="middle"
                        style={{ fill: OR_COLORS.ink, paintOrder: 'stroke', stroke: OR_COLORS.surface, strokeWidth: 3 }}
                      >
                        {item.name}
                      </text>
                    ) : null}
                  </g>
                );
              })}
            </g>
          );
        })}
      </g>
    </PlotSvg>
  );
}
