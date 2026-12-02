'use client';

import React, { useId, useMemo, useState } from 'react';
import { scaleBand, scaleLinear } from 'd3';
import type { DemoProps } from '@/src/demos/types';
import { DEMO_CATALOG } from '@/src/demos/catalog';
import {
  JOB_PRESETS,
  SCHEDULING_LIMITS,
  edd,
  johnson,
  lpt,
  mooreHodgson,
  randomJobs,
  spt,
  validateJobs,
  wspt,
} from '@/src/simulations/optimization/scheduling';
import type { Job, Schedule, ScheduleMetrics } from '@/src/simulations/optimization/scheduling';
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
  paramChoice,
  paramNumber,
  paramSeed,
  pickPreset,
  selectClass,
  seriesColor,
  tableClass,
  usePlayback,
} from '../shared';

type RuleId = 'spt' | 'wspt' | 'edd' | 'moore' | 'lpt' | 'johnson';
const RULE_IDS: readonly RuleId[] = ['spt', 'wspt', 'edd', 'moore', 'lpt', 'johnson'];

const RULES: Record<RuleId, { label: string; setting: string; optimizes: string; metric: keyof ScheduleMetrics | null }> = {
  spt: { label: 'SPT (shortest first)', setting: 'Single machine', optimizes: 'SPT minimizes total completion time ΣCⱼ.', metric: 'totalCompletion' },
  wspt: { label: 'WSPT (Smith’s rule)', setting: 'Single machine', optimizes: 'WSPT minimizes total weighted completion time ΣwⱼCⱼ.', metric: 'weightedCompletion' },
  edd: { label: 'EDD (earliest due date)', setting: 'Single machine', optimizes: 'EDD minimizes maximum lateness Lmax.', metric: 'maxLateness' },
  moore: { label: 'Moore-Hodgson', setting: 'Single machine', optimizes: 'Moore-Hodgson minimizes the number of tardy jobs.', metric: 'tardyCount' },
  lpt: { label: 'LPT (longest first)', setting: 'Identical parallel machines', optimizes: 'LPT is a heuristic for makespan: at most (4/3 − 1/(3m)) × optimal.', metric: 'makespan' },
  johnson: { label: 'Johnson’s rule', setting: 'Two-machine flow shop', optimizes: 'Johnson’s rule minimizes makespan in the two-machine flow shop.', metric: 'makespan' },
};

const SINGLE: readonly RuleId[] = ['spt', 'wspt', 'edd', 'moore'];

const METRIC_LABELS: Array<[keyof ScheduleMetrics, string]> = [
  ['makespan', 'Makespan Cmax'],
  ['totalCompletion', 'Total completion ΣC'],
  ['weightedCompletion', 'Weighted completion ΣwC'],
  ['maxLateness', 'Max lateness Lmax'],
  ['totalTardiness', 'Total tardiness ΣT'],
  ['tardyCount', 'Tardy jobs'],
];

interface DraftJob {
  name: string;
  p: string;
  p2: string;
  due: string;
  weight: string;
}

const toDraft = (jobs: readonly Job[]): DraftJob[] =>
  jobs.map((j) => ({ name: j.name, p: String(j.p), p2: String(j.p2), due: String(j.due), weight: String(j.weight) }));
const num = (s: string) => (s.trim() === '' ? NaN : Number(s));
const fromDraft = (d: readonly DraftJob[]): Job[] => d.map((j) => ({ name: j.name, p: num(j.p), p2: num(j.p2), due: num(j.due), weight: num(j.weight) }));

function runRule(rule: RuleId, jobs: Job[], machines: number): Schedule {
  switch (rule) {
    case 'spt':
      return spt(jobs);
    case 'wspt':
      return wspt(jobs);
    case 'edd':
      return edd(jobs);
    case 'moore':
      return mooreHodgson(jobs);
    case 'lpt':
      return lpt(jobs, machines);
    default:
      return johnson(jobs);
  }
}

const RANDOM_ID = 'random';

/**
 * Scheduling rules on a Gantt chart: single-machine dispatch rules, LPT on
 * parallel machines and Johnson's rule for a two-machine flow shop, with the
 * objective each rule is known to optimize.
 */
export default function SchedulingGanttDemo({ mode, preset, params }: DemoProps) {
  const embed = mode === 'embed';
  const uid = useId();
  const seed0 = paramSeed(params, 3);
  const start = useMemo(() => {
    const rule = paramChoice(params, 'rule', RULE_IDS, preset === 'johnson-5' ? 'johnson' : 'spt');
    const machines = paramNumber(params, 'machines', 2, { min: 2, max: SCHEDULING_LIMITS.maxMachines, integer: true });
    if (preset === RANDOM_ID) return { id: RANDOM_ID, jobs: toDraft(randomJobs(createRng(seed0), 6)), rule, machines };
    const p = pickPreset(JOB_PRESETS, preset);
    return { id: p.id, jobs: toDraft(p.jobs), rule, machines };
  }, [preset, params, seed0]);

  const [presetId, setPresetId] = useState(start.id);
  const [draft, setDraft] = useState<DraftJob[]>(start.jobs);
  const [rule, setRule] = useState<RuleId>(start.rule);
  const [machines, setMachines] = useState(start.machines);
  const [seed, setSeed] = useState(typeof seed0 === 'number' ? seed0 : 3);

  const jobs = useMemo(() => fromDraft(draft), [draft]);
  const twoMachine = rule === 'johnson';
  const errors = useMemo(() => validateJobs(jobs, twoMachine), [jobs, twoMachine]);
  const valid = errors.length === 0;
  const schedule = useMemo(() => (valid ? runRule(rule, jobs, machines) : null), [valid, rule, jobs, machines]);
  const comparison = useMemo(() => {
    if (!valid) return [];
    const ids: RuleId[] = rule === 'johnson' ? ['johnson'] : rule === 'lpt' ? ['lpt'] : [...SINGLE];
    return ids.map((id) => ({ id, schedule: runRule(id, jobs, machines) }));
  }, [valid, rule, jobs, machines]);

  // Playback reveals the sequence one job at a time.
  const n = schedule ? schedule.sequence.length : 0;
  const pb = usePlayback({ length: Math.max(1, n), intervalMs: 800, initialIndex: Math.max(0, n - 1), resetKey: schedule });
  // The playback cursor is clamped in an effect; clamp here too so a shrinking job list never reads past the end.
  const cursor = Math.min(pb.index, Math.max(0, n - 1));
  const shown = schedule ? new Set(schedule.sequence.slice(0, cursor + 1)) : new Set<number>();

  const setPreset = (id: string) => {
    setPresetId(id);
    if (id === RANDOM_ID) setDraft(toDraft(randomJobs(createRng(seed), 6)));
    else {
      setDraft(toDraft(pickPreset(JOB_PRESETS, id).jobs));
      if (id === 'johnson-5') setRule('johnson');
    }
  };
  const reroll = () => {
    const next = seed + 1;
    setSeed(next);
    setPresetId(RANDOM_ID);
    setDraft(toDraft(randomJobs(createRng(next), 6)));
  };
  const reset = () => {
    setPresetId(start.id);
    setDraft(start.jobs);
    setRule(start.rule);
    setMachines(start.machines);
  };
  const edit = (k: number, field: keyof DraftJob, value: string) => setDraft((d) => d.map((j, i) => (i === k ? { ...j, [field]: value } : j)));
  const addJob = () =>
    setDraft((d) => (d.length >= SCHEDULING_LIMITS.maxJobs ? d : [...d, { name: `J${d.length + 1}`, p: '3', p2: '3', due: '10', weight: '1' }]));
  const removeJob = (k: number) => setDraft((d) => d.filter((_, i) => i !== k));

  // ------------------------------------------------------------ text
  let announcement = '';
  let stepText = '';
  if (schedule && n > 0) {
    const k = schedule.sequence[cursor];
    const ops = schedule.ops.filter((o) => o.job === k);
    stepText = `${jobs[k].name}: ${ops.map((o) => `machine ${o.machine + 1} ${formatNumber(o.start)}→${formatNumber(o.end)}`).join(', ')}`;
    announcement = `Job ${cursor + 1} of ${n}. ${stepText}.`;
  }

  const summary = schedule ? (
    <div className="flex flex-col gap-2">
      <p>
        <span className="font-semibold">{RULES[rule].setting}.</span> {RULES[rule].optimizes}
      </p>
      <p className="tabular-nums">
        Sequence: {schedule.sequence.map((k) => jobs[k].name).join(' → ')}
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 tabular-nums">
        {METRIC_LABELS.map(([key, label]) => (
          <React.Fragment key={key}>
            <dt className={RULES[rule].metric === key ? 'font-semibold' : ''}>{label}</dt>
            <dd className={RULES[rule].metric === key ? 'font-semibold' : ''}>
              {formatNumber(schedule.metrics[key], 2)}
              {RULES[rule].metric === key ? ' ← target' : ''}
            </dd>
          </React.Fragment>
        ))}
      </dl>
      {stepText ? <p className="text-xs text-slate-600 dark:text-slate-300">Current: {stepText}</p> : null}
    </div>
  ) : (
    <p>Fix the job table to build a schedule.</p>
  );

  const plot = schedule ? <Gantt jobs={jobs} schedule={schedule} shown={shown} /> : null;

  // ------------------------------------------------------------ details
  const comparisonTable =
    comparison.length > 1 ? (
      <table className={tableClass}>
        <caption>Same jobs under each single-machine rule (bold = the objective that rule is optimal for).</caption>
        <thead>
          <tr>
            <th scope="col">Rule</th>
            {METRIC_LABELS.filter(([k]) => k !== 'makespan').map(([k, label]) => (
              <th key={k} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {comparison.map(({ id, schedule: s }) => (
            <tr key={id} aria-current={id === rule ? 'true' : undefined}>
              <th scope="row" className="text-left">
                {RULES[id].label}
              </th>
              {METRIC_LABELS.filter(([k]) => k !== 'makespan').map(([k]) => (
                <td key={k} className={RULES[id].metric === k ? 'font-bold' : ''}>
                  {formatNumber(s.metrics[k], 2)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    ) : null;

  const scheduleTable = schedule ? (
    <table className={tableClass}>
      <caption>Schedule (table view of the Gantt chart)</caption>
      <thead>
        <tr>
          <th scope="col">Job</th>
          <th scope="col">Machine</th>
          <th scope="col">Start</th>
          <th scope="col">End</th>
          <th scope="col">Due</th>
          <th scope="col">Lateness</th>
        </tr>
      </thead>
      <tbody>
        {schedule.ops.map((op) => {
          const o = schedule.outcomes[op.job];
          const lastOp = !twoMachine || op.machine === 1;
          return (
            <tr key={`${op.job}-${op.machine}`}>
              <th scope="row" className="text-left">
                {jobs[op.job].name}
              </th>
              <td>{op.machine + 1}</td>
              <td>{formatNumber(op.start, 2)}</td>
              <td>{formatNumber(op.end, 2)}</td>
              <td>{lastOp ? formatNumber(jobs[op.job].due, 2) : ''}</td>
              <td>{lastOp ? `${formatNumber(o.lateness, 2)}${o.tardy ? ' (late)' : ''}` : ''}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  ) : null;

  const editor = (
    <div className="flex flex-col gap-2">
      <table className={tableClass}>
        <caption>Jobs (toy data). Times are in arbitrary units.</caption>
        <thead>
          <tr>
            <th scope="col">Job</th>
            <th scope="col">{twoMachine ? 'Time on M1' : 'Time p'}</th>
            {twoMachine ? <th scope="col">Time on M2</th> : null}
            <th scope="col">Due d</th>
            <th scope="col">Weight w</th>
            <th scope="col">
              <span className="sr-only">Remove</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {draft.map((j, k) => {
            const field = (key: keyof DraftJob, label: string) => (
              <td>
                <input
                  aria-label={`${label} of ${j.name}`}
                  className={`${inputClass} w-16`}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={SCHEDULING_LIMITS.maxTime}
                  value={j[key]}
                  onChange={(e) => edit(k, key, e.target.value)}
                />
              </td>
            );
            return (
              <tr key={k}>
                <th scope="row">
                  <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm align-middle" style={{ background: seriesColor(k) }} aria-hidden="true" />
                  {j.name}
                </th>
                {field('p', twoMachine ? 'Time on machine 1' : 'Processing time')}
                {twoMachine ? field('p2', 'Time on machine 2') : null}
                {field('due', 'Due date')}
                {field('weight', 'Weight')}
                <td>
                  <button type="button" className={buttonClass} onClick={() => removeJob(k)} aria-label={`Remove ${j.name}`}>
                    ✕
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div>
        <button type="button" className={buttonClass} onClick={addJob} disabled={draft.length >= SCHEDULING_LIMITS.maxJobs}>
          Add job
        </button>
      </div>
    </div>
  );

  const controls = (
    <>
      <label className={labelClass} htmlFor={`${uid}-rule`}>
        Rule
        <select id={`${uid}-rule`} className={selectClass} value={rule} onChange={(e) => setRule(e.target.value as RuleId)}>
          {RULE_IDS.map((id) => (
            <option key={id} value={id}>
              {RULES[id].label} · {RULES[id].setting.toLowerCase()}
            </option>
          ))}
        </select>
      </label>
      {rule === 'lpt' ? (
        <label className={labelClass} htmlFor={`${uid}-m`}>
          Machines
          <select id={`${uid}-m`} className={selectClass} value={machines} onChange={(e) => setMachines(Number(e.target.value))}>
            {[2, 3, 4].map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label className={labelClass} htmlFor={`${uid}-preset`}>
        Jobs
        <select id={`${uid}-preset`} className={selectClass} value={presetId} onChange={(e) => setPreset(e.target.value)}>
          {JOB_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
          <option value={RANDOM_ID}>Random (seeded)</option>
        </select>
      </label>
      <button type="button" className={buttonClass} onClick={reroll}>
        New random jobs
      </button>
      {n > 1 ? (
        <div className="w-full">
          <PlaybackControls playback={pb} stepNoun="Job" compact={embed} label="Dispatch jobs one at a time" />
        </div>
      ) : null}
    </>
  );

  return (
    <DemoFrame
      demoId="scheduling-gantt"
      title={DEMO_CATALOG['scheduling-gantt'].title}
      claim="A simple sorting rule is provably optimal for some scheduling objectives, and only a heuristic for others."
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
              <summary className="cursor-pointer text-sm font-medium">Edit jobs and see tables</summary>
              {editor}
              {scheduleTable}
            </details>
          ) : (
            <>
              {comparisonTable}
              {scheduleTable}
              {editor}
            </>
          )}
        </div>
      }
      footer="Toy, illustrative job data. Ties are broken by job order, so equal-key jobs keep their listed order."
    />
  );
}

interface GanttProps {
  jobs: readonly Job[];
  schedule: Schedule;
  shown: ReadonlySet<number>;
}

/** Gantt chart: one band per machine, one bar per operation, coloured by job (never by position). */
function Gantt({ jobs, schedule, shown }: GanttProps) {
  const width = 480;
  const rowH = schedule.machines === 1 ? 54 : 40;
  const top = 8;
  const left = 34;
  const right = 12;
  const bottom = 34;
  const height = top + schedule.machines * rowH + bottom;
  const horizon = Math.max(1, schedule.metrics.makespan, ...jobs.map((j) => (schedule.machines === 1 ? j.due : 0)));
  const x = scaleLinear().domain([0, horizon]).range([left, width - right]).nice();
  const machineIds = Array.from({ length: schedule.machines }, (_, m) => String(m));
  const y = scaleBand<string>().domain(machineIds).range([top, top + schedule.machines * rowH - (schedule.machines === 1 ? 14 : 0)]).paddingInner(0.2);
  const ticks = x.ticks(8);
  const twoMachine = schedule.rule === 'johnson';
  const description = `${schedule.machines} machine${schedule.machines > 1 ? 's' : ''}; makespan ${formatNumber(schedule.metrics.makespan, 2)}; ${schedule.metrics.tardyCount} tardy job(s). See the schedule table for every bar.`;

  return (
    <PlotSvg width={width} height={height} title="Gantt chart" description={description}>
      <g fontSize={11}>
        <g aria-hidden="true">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={top} y2={height - bottom} stroke={OR_COLORS.grid} />
              <text x={x(t)} y={height - bottom + 14} textAnchor="middle" style={{ fill: OR_COLORS.ink2 }}>
                {t}
              </text>
            </g>
          ))}
          <text x={(left + width - right) / 2} y={height - 4} textAnchor="middle" style={{ fill: OR_COLORS.ink }}>
            time
          </text>
          {machineIds.map((m) => (
            <text key={m} x={left - 6} y={(y(m) ?? 0) + y.bandwidth() / 2} dy="0.32em" textAnchor="end" style={{ fill: OR_COLORS.ink }}>
              M{Number(m) + 1}
            </text>
          ))}
        </g>
        {schedule.ops
          .filter((op) => shown.has(op.job))
          .map((op) => {
            const job = jobs[op.job];
            const o = schedule.outcomes[op.job];
            const lastOp = !twoMachine || op.machine === 1;
            const late = lastOp && o.tardy;
            const bx = x(op.start) + 1;
            const bw = Math.max(1, x(op.end) - x(op.start) - 2);
            const by = y(String(op.machine)) ?? 0;
            const bh = y.bandwidth();
            return (
              <g key={`${op.job}-${op.machine}`}>
                <rect x={bx} y={by} width={bw} height={bh} rx={3} fill={seriesColor(op.job)} stroke={late ? OR_COLORS.infeasible : 'none'} strokeWidth={late ? 2 : 0} strokeDasharray={late ? '4 2' : undefined}>
                  <title>
                    {`${job.name} on machine ${op.machine + 1}: ${formatNumber(op.start, 2)} → ${formatNumber(op.end, 2)}${lastOp ? `, due ${formatNumber(job.due, 2)}${o.tardy ? `, late by ${formatNumber(o.tardiness, 2)}` : ', on time'}` : ''}`}
                  </title>
                </rect>
                {bw > 18 ? (
                  <text
                    x={bx + bw / 2}
                    y={by + bh / 2}
                    dy="0.32em"
                    textAnchor="middle"
                    pointerEvents="none"
                    style={{ fill: OR_COLORS.ink, paintOrder: 'stroke', stroke: OR_COLORS.surface, strokeWidth: 3 }}
                  >
                    {job.name}
                    {late ? '!' : ''}
                  </text>
                ) : null}
              </g>
            );
          })}
        {schedule.machines === 1
          ? jobs.map((job, k) =>
              shown.has(k) ? (
                <path
                  key={`due-${k}`}
                  d={`M${x(job.due)},${top + rowH - 12} l-4,8 h8 z`}
                  fill={seriesColor(k)}
                  stroke={OR_COLORS.surface}
                  strokeWidth={1}
                >
                  <title>{`${job.name} due at ${formatNumber(job.due, 2)}`}</title>
                </path>
              ) : null,
            )
          : null}
      </g>
    </PlotSvg>
  );
}
