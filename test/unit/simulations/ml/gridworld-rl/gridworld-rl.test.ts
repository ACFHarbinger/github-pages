import { describe, expect, it } from 'vitest';
import {
  ACTIONS,
  backupNext,
  decisionStates,
  findStart,
  greedyPolicy,
  initQLearning,
  initValueIteration,
  makePreset,
  qGreedyPolicy,
  qLearningSteps,
  runValueIteration,
  setCell,
  stateCount,
  sweepOnce,
  transitions,
  type CellKind,
  type GridWorld,
} from '@/src/simulations/ml/gridworld-rl';

function line(cells: CellKind[], slip = 0): GridWorld {
  return { rows: 1, cols: cells.length, cells: [cells], slip, stepReward: 0, goalReward: 1, pitReward: -1 };
}

describe('gridworld transitions', () => {
  it('sums to one for every decision state and action on every preset', () => {
    for (const id of ['classic', 'cliff', 'open'] as const) {
      const grid = makePreset(id);
      for (const s of decisionStates(grid)) {
        for (const a of ACTIONS) {
          const total = transitions(grid, s, a).reduce((acc, t) => acc + t.prob, 0);
          expect(total).toBeCloseTo(1, 12);
        }
      }
    }
  });

  it('blocks moves into walls and off the grid', () => {
    const grid = line(['start', 'wall', 'goal']);
    expect(transitions(grid, 0, 1)).toEqual([{ next: 0, prob: 1, reward: 0 }]);
    expect(transitions(grid, 0, 0)).toEqual([{ next: 0, prob: 1, reward: 0 }]);
  });

  it('has no transitions out of terminals or walls', () => {
    const grid = line(['start', 'wall', 'goal']);
    expect(transitions(grid, 1, 0)).toEqual([]);
    expect(transitions(grid, 2, 0)).toEqual([]);
  });
});

describe('value iteration', () => {
  it('converges to the known values on a 1x3 corridor without slip', () => {
    const grid = line(['start', 'empty', 'goal']);
    const result = runValueIteration(grid, 0.9, 1e-12);
    expect(result.converged).toBe(true);
    expect(result.values[0]).toBeCloseTo(0.9, 10);
    expect(result.values[1]).toBeCloseTo(1, 10);
    expect(result.values[2]).toBe(0);
    expect(greedyPolicy(grid, result.values, 0.9)).toEqual([1, 1, null]);
  });

  it('matches the closed form (1 - p) / (1 - p gamma) with slip p on a 1x2 grid', () => {
    const p = 0.3;
    const gamma = 0.9;
    const grid = line(['start', 'goal'], p);
    const result = runValueIteration(grid, gamma, 1e-13, 5000);
    expect(result.values[0]).toBeCloseTo((1 - p) / (1 - p * gamma), 9);
  });

  it('backs up one state per call and records sweep deltas', () => {
    const grid = line(['start', 'empty', 'goal']);
    let st = initValueIteration(grid);
    st = backupNext(grid, st, 0.9, 1e-9);
    expect(st.last?.state).toBe(0);
    expect(st.sweep).toBe(0);
    expect(st.cursor).toBe(1);
    st = backupNext(grid, st, 0.9, 1e-9);
    expect(st.last?.state).toBe(1);
    expect(st.last?.after).toBeCloseTo(1, 12);
    expect(st.sweep).toBe(1);
    expect(st.deltas).toEqual([1]);
    const next = sweepOnce(grid, st, 0.9, 1e-9);
    expect(next.sweep).toBe(2);
  });

  it('finds a policy that avoids the pit on the classic grid', () => {
    const grid = makePreset('classic');
    const { values } = runValueIteration(grid, 0.99, 1e-9);
    const policy = greedyPolicy(grid, values, 0.99);
    // Cell left of the goal (row 0, col 2) goes right into it.
    expect(policy[2]).toBe(1);
    const start = findStart(grid);
    expect(start).not.toBeNull();
    expect(values[start as number]).toBeGreaterThan(0);
  });

  it('is immediately converged on a grid with no decision states', () => {
    const grid = line(['wall', 'goal']);
    expect(initValueIteration(grid).converged).toBe(true);
  });
});

describe('Q-learning', () => {
  it('is deterministic for a seed', () => {
    const grid = makePreset('classic');
    const params = { alpha: 0.5, gamma: 0.95, epsilon: 0.2, maxEpisodeSteps: 100 };
    const a = qLearningSteps(grid, initQLearning(grid, 7), params, 500);
    const b = qLearningSteps(grid, initQLearning(grid, 7), params, 500);
    const c = qLearningSteps(grid, initQLearning(grid, 8), params, 500);
    expect(a).toEqual(b);
    expect(a.q).not.toEqual(c.q);
  });

  it('learns to walk right along a corridor', () => {
    const grid = line(['start', 'empty', 'empty', 'goal']);
    const params = { alpha: 0.5, gamma: 0.9, epsilon: 0.2, maxEpisodeSteps: 50 };
    const st = qLearningSteps(grid, initQLearning(grid, 3), params, 2000);
    expect(st.episode).toBeGreaterThan(10);
    expect(qGreedyPolicy(grid, st.q).slice(0, 3)).toEqual([1, 1, 1]);
    expect(st.q[2][1]).toBeCloseTo(1, 2);
    expect(st.q[1][1]).toBeCloseTo(0.9, 1);
  });

  it('truncates episodes that never reach a terminal', () => {
    const grid = line(['start', 'empty']);
    const params = { alpha: 0.5, gamma: 0.9, epsilon: 0.5, maxEpisodeSteps: 5 };
    const st = qLearningSteps(grid, initQLearning(grid, 1), params, 12);
    expect(st.lengths).toEqual([5, 5]);
    expect(st.truncated).toEqual([true, true]);
  });

  it('does nothing without a start cell', () => {
    const grid = line(['empty', 'goal']);
    const st0 = initQLearning(grid, 1);
    expect(st0.position).toBeNull();
    expect(qLearningSteps(grid, st0, { alpha: 0.5, gamma: 0.9, epsilon: 0.1, maxEpisodeSteps: 10 }, 5)).toBe(st0);
  });
});

describe('editing', () => {
  it('moves the single start cell', () => {
    const grid = makePreset('classic');
    const edited = setCell(grid, 0, 0, 'start');
    expect(findStart(edited)).toBe(0);
    expect(edited.cells.flat().filter((k) => k === 'start')).toHaveLength(1);
    expect(stateCount(edited)).toBe(12);
    expect(grid.cells[0][0]).toBe('empty');
  });
});
