import { describe, expect, it } from 'vitest';
import {
  JOB_PRESETS,
  edd,
  flowShopSchedule,
  johnson,
  lpt,
  mooreHodgson,
  permutations,
  randomJobs,
  singleMachineSchedule,
  spt,
  validateJobs,
  wspt,
} from '@/src/simulations/optimization/scheduling';
import type { Job } from '@/src/simulations/optimization/scheduling';
import { createRng } from '@/src/simulations/optimization/rng';

function bruteMin(jobs: Job[], value: (seq: number[]) => number): number {
  return Math.min(...permutations(jobs.length).map(value));
}

const instances = (): Job[][] => {
  const out: Job[][] = JOB_PRESETS.map((p) => p.jobs);
  for (let seed = 1; seed <= 25; seed += 1) {
    const rng = createRng(seed);
    out.push(randomJobs(rng, rng.int(1, 6)));
  }
  return out;
};

describe('single-machine rules against brute force (n <= 6)', () => {
  it('SPT minimizes total completion time', () => {
    for (const jobs of instances()) {
      const best = bruteMin(jobs, (s) => singleMachineSchedule(jobs, s).metrics.totalCompletion);
      expect(spt(jobs).metrics.totalCompletion).toBeCloseTo(best, 9);
    }
  });

  it('WSPT minimizes total weighted completion time', () => {
    for (const jobs of instances()) {
      const best = bruteMin(jobs, (s) => singleMachineSchedule(jobs, s).metrics.weightedCompletion);
      expect(wspt(jobs).metrics.weightedCompletion).toBeCloseTo(best, 9);
    }
  });

  it('EDD minimizes maximum lateness', () => {
    for (const jobs of instances()) {
      const best = bruteMin(jobs, (s) => singleMachineSchedule(jobs, s).metrics.maxLateness);
      expect(edd(jobs).metrics.maxLateness).toBeCloseTo(best, 9);
    }
  });

  it('Moore-Hodgson minimizes the number of tardy jobs', () => {
    for (const jobs of instances()) {
      const best = bruteMin(jobs, (s) => singleMachineSchedule(jobs, s).metrics.tardyCount);
      expect(mooreHodgson(jobs).metrics.tardyCount).toBe(best);
    }
  });

  it('computes the six-job SPT schedule by hand', () => {
    const jobs = JOB_PRESETS[0].jobs;
    const s = spt(jobs);
    // p = J1 4, J2 2, J3 6, J4 3, J5 5, J6 1 -> order J6 J2 J4 J1 J5 J3, completions 1 3 6 10 15 21.
    expect(s.sequence.map((k) => jobs[k].name)).toEqual(['J6', 'J2', 'J4', 'J1', 'J5', 'J3']);
    expect(s.metrics.totalCompletion).toBe(1 + 3 + 6 + 10 + 15 + 21);
    expect(s.metrics.makespan).toBe(21);
  });
});

describe('Johnson rule (two-machine flow shop)', () => {
  it('reproduces the hand-computed schedule of the five-job instance', () => {
    const jobs = JOB_PRESETS[2].jobs;
    const s = johnson(jobs);
    // Set 1 (p1 < p2): J3 (1), J1 (3). Set 2 by decreasing p2: J4 (6), J5 (5), J2 (2).
    expect(s.sequence.map((k) => jobs[k].name)).toEqual(['J3', 'J1', 'J4', 'J5', 'J2']);
    // M2 timeline: J3 1-3, J1 4-10, J4 10-16, J5 17-22, J2 22-24.
    expect(s.metrics.makespan).toBe(24);
    expect(s.ops).toHaveLength(10);
  });

  it('is optimal for makespan against brute force', () => {
    for (const jobs of instances()) {
      const best = bruteMin(jobs, (seq) => flowShopSchedule(jobs, seq).metrics.makespan);
      expect(johnson(jobs).metrics.makespan).toBeCloseTo(best, 9);
    }
  });

  it('never starts an operation on machine 2 before machine 1 finishes it', () => {
    const s = johnson(JOB_PRESETS[0].jobs);
    for (const op of s.ops.filter((o) => o.machine === 1)) {
      const m1 = s.ops.find((o) => o.machine === 0 && o.job === op.job)!;
      expect(op.start).toBeGreaterThanOrEqual(m1.end);
    }
  });
});

describe('LPT on identical machines', () => {
  it('assigns every job once and respects the Graham bound against brute force', () => {
    for (const jobs of instances()) {
      for (const m of [2, 3]) {
        const s = lpt(jobs, m);
        expect(s.ops.map((o) => o.job).sort((a, b) => a - b)).toEqual(jobs.map((_, k) => k));
        // Optimal makespan by brute force over machine assignments (m^n <= 729).
        let opt = Infinity;
        const n = jobs.length;
        for (let code = 0; code < m ** n; code += 1) {
          const load = new Array<number>(m).fill(0);
          let c = code;
          for (let k = 0; k < n; k += 1) {
            load[c % m] += jobs[k].p;
            c = Math.floor(c / m);
          }
          opt = Math.min(opt, Math.max(...load));
        }
        expect(s.metrics.makespan).toBeLessThanOrEqual((4 / 3 - 1 / (3 * m)) * opt + 1e-9);
      }
    }
  });
});

describe('validation', () => {
  it('flags empty and out-of-range job tables', () => {
    expect(validateJobs([])).toContain('Add at least one job.');
    const bad: Job[] = [{ name: 'X', p: 0, p2: -1, due: 5, weight: 0 }];
    expect(validateJobs(bad, true).length).toBe(2);
    expect(validateJobs(JOB_PRESETS[0].jobs, true)).toEqual([]);
  });
});
