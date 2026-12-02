// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { evaluate, median, thresholdsFor } from '../../../scripts/quality/lighthouse.mjs';

const budgets = {
  defaults: { performance: 85, accessibility: 90, 'best-practices': 90, seo: 90 },
  routes: [{ path: '/' , thresholds: { performance: 60 } }, { path: '/lab/x', thresholds: { seo: null } }, { path: '/lab' }],
};

describe('lighthouse thresholdsFor', () => {
  it('merges route overrides over defaults', () => {
    expect(thresholdsFor(budgets, '/')).toEqual({ performance: 60, accessibility: 90, 'best-practices': 90, seo: 90 });
  });

  it('uses defaults for routes without overrides or outside the list', () => {
    expect(thresholdsFor(budgets, '/lab')).toEqual(budgets.defaults);
    expect(thresholdsFor(budgets, '/not-listed')).toEqual(budgets.defaults);
  });
});

describe('lighthouse evaluate', () => {
  it('passes at the threshold and fails below it', () => {
    const results = evaluate({ performance: 60, accessibility: 89, 'best-practices': 100, seo: 90 }, thresholdsFor(budgets, '/'));
    expect(results.map((entry) => entry.status)).toEqual(['PASS', 'FAIL', 'PASS', 'PASS']);
  });

  it('reports a null threshold as INFO and a missing score as FAIL', () => {
    const results = evaluate({ performance: null, accessibility: 95, 'best-practices': 95, seo: 10 }, thresholdsFor(budgets, '/lab/x'));
    expect(results.find((entry) => entry.category === 'seo')).toMatchObject({ status: 'INFO', min: null });
    expect(results.find((entry) => entry.category === 'performance')?.status).toBe('FAIL');
  });
});

describe('median', () => {
  it('handles odd and even sample counts', () => {
    expect(median([70, 60, 90])).toBe(70);
    expect(median([60, 70])).toBe(65);
  });
});
