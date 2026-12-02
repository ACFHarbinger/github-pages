/**
 * Classic machine-scheduling rules and their objectives:
 * - single machine: SPT, WSPT (Smith's rule), EDD, Moore-Hodgson
 * - identical parallel machines: LPT list scheduling
 * - two-machine flow shop: Johnson's rule
 *
 * Pure and deterministic: no React, no DOM, no Math.random. Times are
 * non-negative numbers (toy units); ties are broken by job index so every
 * schedule is reproducible.
 */
import type { Rng } from '../rng';

export interface Job {
  /** Short label ("J1"). */
  name: string;
  /** Processing time on the single machine / parallel machines, and on machine 1 of the flow shop. */
  p: number;
  /** Processing time on machine 2 of the flow shop (two-machine problems only). */
  p2: number;
  /** Due date. */
  due: number;
  /** Weight (importance) for weighted completion time. */
  weight: number;
}

export type ScheduleRule = 'spt' | 'wspt' | 'edd' | 'moore' | 'lpt' | 'johnson' | 'input';

/** One processed operation on a machine. */
export interface ScheduledOp {
  job: number;
  machine: number;
  start: number;
  end: number;
}

export interface JobOutcome {
  job: number;
  /** Completion time (on the last machine in the flow shop). */
  completion: number;
  /** C_j - d_j (may be negative). */
  lateness: number;
  /** max(0, lateness). */
  tardiness: number;
  tardy: boolean;
}

export interface ScheduleMetrics {
  makespan: number;
  totalCompletion: number;
  weightedCompletion: number;
  maxLateness: number;
  totalTardiness: number;
  tardyCount: number;
}

export interface Schedule {
  rule: ScheduleRule;
  machines: number;
  /** Job order (single machine / flow shop) or dispatch order (parallel machines). */
  sequence: number[];
  ops: ScheduledOp[];
  outcomes: JobOutcome[];
  metrics: ScheduleMetrics;
  /** Short human-readable explanation of each decision, in order. */
  log: string[];
}

export const SCHEDULING_LIMITS = { maxJobs: 10, maxTime: 99, maxMachines: 4 } as const;

export function validateJobs(jobs: readonly Job[], twoMachine = false, limits = SCHEDULING_LIMITS): string[] {
  const errors: string[] = [];
  if (jobs.length === 0) errors.push('Add at least one job.');
  if (jobs.length > limits.maxJobs) errors.push(`Use at most ${limits.maxJobs} jobs.`);
  jobs.forEach((job, k) => {
    const label = job.name || `#${k + 1}`;
    const check = (value: number, field: string, min: number) => {
      if (!Number.isFinite(value) || value < min || value > limits.maxTime) errors.push(`${label}: ${field} must be between ${min} and ${limits.maxTime}.`);
    };
    check(job.p, twoMachine ? 'time on machine 1' : 'processing time', twoMachine ? 0 : 0.0001);
    if (twoMachine) check(job.p2, 'time on machine 2', 0);
    check(job.due, 'due date', 0);
    check(job.weight, 'weight', 0.0001);
  });
  return errors;
}

const byIndex = (a: number, b: number) => a - b;

function outcomesFrom(jobs: readonly Job[], completion: number[]): JobOutcome[] {
  return jobs.map((job, k) => {
    const lateness = completion[k] - job.due;
    return { job: k, completion: completion[k], lateness, tardiness: Math.max(0, lateness), tardy: lateness > 1e-9 };
  });
}

export function computeMetrics(jobs: readonly Job[], outcomes: readonly JobOutcome[], ops: readonly ScheduledOp[]): ScheduleMetrics {
  return {
    makespan: ops.reduce((m, op) => Math.max(m, op.end), 0),
    totalCompletion: outcomes.reduce((s, o) => s + o.completion, 0),
    weightedCompletion: outcomes.reduce((s, o) => s + jobs[o.job].weight * o.completion, 0),
    maxLateness: outcomes.length ? Math.max(...outcomes.map((o) => o.lateness)) : 0,
    totalTardiness: outcomes.reduce((s, o) => s + o.tardiness, 0),
    tardyCount: outcomes.filter((o) => o.tardy).length,
  };
}

/** Process `sequence` back to back on one machine from time 0. */
export function singleMachineSchedule(jobs: readonly Job[], sequence: readonly number[], rule: ScheduleRule = 'input', log: string[] = []): Schedule {
  const completion = new Array<number>(jobs.length).fill(0);
  const ops: ScheduledOp[] = [];
  let t = 0;
  for (const k of sequence) {
    ops.push({ job: k, machine: 0, start: t, end: t + jobs[k].p });
    t += jobs[k].p;
    completion[k] = t;
  }
  const outcomes = outcomesFrom(jobs, completion);
  return { rule, machines: 1, sequence: [...sequence], ops, outcomes, metrics: computeMetrics(jobs, outcomes, ops), log };
}

const indices = (n: number) => Array.from({ length: n }, (_, k) => k);

/** Shortest processing time first: minimizes total (and mean) completion time on one machine. */
export function spt(jobs: readonly Job[]): Schedule {
  const seq = indices(jobs.length).sort((a, b) => jobs[a].p - jobs[b].p || byIndex(a, b));
  return singleMachineSchedule(jobs, seq, 'spt', ['Sort jobs by processing time, shortest first.']);
}

/** Weighted SPT (Smith's rule): sort by p_j / w_j ascending; minimizes total weighted completion time. */
export function wspt(jobs: readonly Job[]): Schedule {
  const seq = indices(jobs.length).sort((a, b) => jobs[a].p / jobs[a].weight - jobs[b].p / jobs[b].weight || byIndex(a, b));
  return singleMachineSchedule(jobs, seq, 'wspt', ['Sort jobs by processing time / weight, smallest first.']);
}

/** Earliest due date first: minimizes maximum lateness on one machine. */
export function edd(jobs: readonly Job[]): Schedule {
  const seq = indices(jobs.length).sort((a, b) => jobs[a].due - jobs[b].due || byIndex(a, b));
  return singleMachineSchedule(jobs, seq, 'edd', ['Sort jobs by due date, earliest first.']);
}

/**
 * Moore-Hodgson: minimizes the number of tardy jobs on one machine.
 * Walk the EDD order; whenever the current job finishes late, drop the longest
 * job scheduled so far. Dropped jobs go at the end (they are late anyway).
 */
export function mooreHodgson(jobs: readonly Job[]): Schedule {
  const order = indices(jobs.length).sort((a, b) => jobs[a].due - jobs[b].due || byIndex(a, b));
  const kept: number[] = [];
  const dropped: number[] = [];
  const log: string[] = ['Start from the EDD order.'];
  let t = 0;
  for (const k of order) {
    kept.push(k);
    t += jobs[k].p;
    if (t > jobs[k].due + 1e-9) {
      let longest = kept[0];
      for (const q of kept) if (jobs[q].p > jobs[longest].p || (jobs[q].p === jobs[longest].p && q > longest)) longest = q;
      kept.splice(kept.indexOf(longest), 1);
      dropped.push(longest);
      t -= jobs[longest].p;
      log.push(`${jobs[k].name} would finish late; move the longest scheduled job, ${jobs[longest].name}, to the end.`);
    }
  }
  return singleMachineSchedule(jobs, [...kept, ...dropped], 'moore', log);
}

/**
 * Longest processing time first on `m` identical machines: list scheduling,
 * each job (longest first) goes to the machine that frees up earliest.
 * Makespan is at most (4/3 - 1/(3m)) times the optimum (Graham 1969).
 */
export function lpt(jobs: readonly Job[], machines: number): Schedule {
  const m = Math.max(1, Math.floor(machines));
  const seq = indices(jobs.length).sort((a, b) => jobs[b].p - jobs[a].p || byIndex(a, b));
  const load = new Array<number>(m).fill(0);
  const ops: ScheduledOp[] = [];
  const completion = new Array<number>(jobs.length).fill(0);
  const log: string[] = ['Sort jobs by processing time, longest first; give each to the least-loaded machine.'];
  for (const k of seq) {
    let best = 0;
    for (let i = 1; i < m; i += 1) if (load[i] < load[best] - 1e-12) best = i;
    ops.push({ job: k, machine: best, start: load[best], end: load[best] + jobs[k].p });
    load[best] += jobs[k].p;
    completion[k] = load[best];
    log.push(`${jobs[k].name} → machine ${best + 1}`);
  }
  const outcomes = outcomesFrom(jobs, completion);
  return { rule: 'lpt', machines: m, sequence: seq, ops, outcomes, metrics: computeMetrics(jobs, outcomes, ops), log };
}

/** Two-machine permutation flow shop: every job runs on machine 1 (p) then machine 2 (p2). */
export function flowShopSchedule(jobs: readonly Job[], sequence: readonly number[], rule: ScheduleRule = 'input', log: string[] = []): Schedule {
  const ops: ScheduledOp[] = [];
  const completion = new Array<number>(jobs.length).fill(0);
  let t1 = 0;
  let t2 = 0;
  for (const k of sequence) {
    ops.push({ job: k, machine: 0, start: t1, end: t1 + jobs[k].p });
    t1 += jobs[k].p;
    const s2 = Math.max(t1, t2);
    ops.push({ job: k, machine: 1, start: s2, end: s2 + jobs[k].p2 });
    t2 = s2 + jobs[k].p2;
    completion[k] = t2;
  }
  const outcomes = outcomesFrom(jobs, completion);
  return { rule, machines: 2, sequence: [...sequence], ops, outcomes, metrics: computeMetrics(jobs, outcomes, ops), log };
}

/**
 * Johnson's rule (1954): jobs with p1 < p2 go first in increasing p1; the
 * others go last in decreasing p2. Minimizes makespan in the two-machine flow shop.
 */
export function johnson(jobs: readonly Job[]): Schedule {
  const first = indices(jobs.length)
    .filter((k) => jobs[k].p < jobs[k].p2)
    .sort((a, b) => jobs[a].p - jobs[b].p || byIndex(a, b));
  const last = indices(jobs.length)
    .filter((k) => jobs[k].p >= jobs[k].p2)
    .sort((a, b) => jobs[b].p2 - jobs[a].p2 || byIndex(a, b));
  const log = [
    `Set 1 (shorter on machine 1), increasing machine-1 time: ${first.map((k) => jobs[k].name).join(', ') || 'none'}.`,
    `Set 2 (the rest), decreasing machine-2 time: ${last.map((k) => jobs[k].name).join(', ') || 'none'}.`,
  ];
  return flowShopSchedule(jobs, [...first, ...last], 'johnson', log);
}

/** All permutations of 0..n-1 (n! of them; for tests and n <= 7 only). */
export function permutations(n: number): number[][] {
  const out: number[][] = [];
  const perm = indices(n);
  const used = new Array<boolean>(n).fill(false);
  const cur: number[] = [];
  const rec = () => {
    if (cur.length === n) {
      out.push(cur.slice());
      return;
    }
    for (const k of perm) {
      if (used[k]) continue;
      used[k] = true;
      cur.push(k);
      rec();
      cur.pop();
      used[k] = false;
    }
  };
  rec();
  return out;
}

export interface JobPreset {
  id: string;
  label: string;
  description: string;
  jobs: Job[];
}

const job = (name: string, p: number, p2: number, due: number, weight = 1): Job => ({ name, p, p2, due, weight });

/** Toy job sets (illustrative numbers). */
export const JOB_PRESETS: readonly JobPreset[] = [
  {
    id: 'six-jobs',
    label: 'Six jobs',
    description: 'Mixed lengths, due dates and weights.',
    jobs: [job('J1', 4, 3, 9, 1), job('J2', 2, 5, 6, 3), job('J3', 6, 2, 22, 2), job('J4', 3, 4, 8, 1), job('J5', 5, 1, 12, 2), job('J6', 1, 6, 4, 1)],
  },
  {
    id: 'tight-due',
    label: 'Tight due dates',
    description: 'Most jobs cannot all be on time; Moore-Hodgson decides which to give up.',
    jobs: [job('J1', 4, 2, 5, 1), job('J2', 3, 3, 6, 1), job('J3', 2, 4, 7, 2), job('J4', 5, 1, 9, 1), job('J5', 1, 2, 10, 1)],
  },
  {
    id: 'johnson-5',
    label: 'Flow shop (5 jobs)',
    description: 'Two-machine flow shop instance for Johnson’s rule.',
    jobs: [job('J1', 3, 6, 20, 1), job('J2', 5, 2, 20, 1), job('J3', 1, 2, 20, 1), job('J4', 6, 6, 20, 1), job('J5', 7, 5, 20, 1)],
  },
];

/** Seeded random job set. */
export function randomJobs(rng: Rng, n = 6): Job[] {
  const jobs = Array.from({ length: n }, (_, k) => job(`J${k + 1}`, rng.int(1, 8), rng.int(1, 8), 0, rng.int(1, 4)));
  const total = jobs.reduce((s, j) => s + j.p, 0);
  for (const j of jobs) j.due = rng.int(j.p, Math.max(j.p + 1, Math.round(total * 0.8)));
  return jobs;
}
