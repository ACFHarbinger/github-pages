// @vitest-environment node
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import highsLoader from 'highs';
import { parseLp } from '@/src/simulations/optimization/lp/parse';
import type { LpModel } from '@/src/simulations/optimization/lp/model';
import { toCplexLp } from '@/src/simulations/optimization/lp/cplexFormat';
import { solveLp } from '@/src/simulations/optimization/lp/simplex';
import { LP_PRESETS_2D } from '@/src/simulations/optimization/lp/presets';

function lp(text: string): LpModel {
  const result = parseLp(text);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.model;
}

const root = path.resolve(__dirname, '../../../..');
const sha = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');

describe('toCplexLp', () => {
  it('writes safe names, bounds and integrality', () => {
    const out = toCplexLp(lp('min -x + 2.5y\ns.t. cap: x + y <= 4\n x - y >= -2\nfree y\nint x'));
    expect(out.columns).toEqual(['v1', 'v2']);
    expect(out.rows).toEqual(['r1', 'r2']);
    expect(out.text).toBe(
      ['Minimize', ' obj: - 1 v1 + 2.5 v2', 'Subject To', ' r1: 1 v1 + 1 v2 <= 4', ' r2: 1 v1 - 1 v2 >= -2', 'Bounds', ' v2 free', 'General', ' v1', 'End', ''].join('\n'),
    );
  });
});

describe('HiGHS agrees with the tableau simplex', () => {
  it('on every 2D preset (status and objective)', async () => {
    const highs = await highsLoader();
    for (const preset of LP_PRESETS_2D) {
      const model = lp(preset.text);
      const ours = solveLp(model);
      const theirs = highs.solve(toCplexLp(model).text);
      const status = theirs.Status === 'Optimal' ? 'optimal' : theirs.Status === 'Infeasible' ? 'infeasible' : 'unbounded';
      expect(status, preset.id).toBe(ours.status);
      if (ours.status === 'optimal') expect(theirs.ObjectiveValue + model.objectiveConstant).toBeCloseTo(ours.objective!, 6);
    }
  });

  it('solves an integer program', async () => {
    const highs = await highsLoader();
    const result = highs.solve(toCplexLp(lp('max 5x + 4y\ns.t. 6x + 4y <= 24\nx + 2y <= 6\nint x, y')).text);
    expect(result.Status).toBe('Optimal');
    expect(result.ObjectiveValue).toBeCloseTo(20, 6);
  });
});

describe('vendored HiGHS assets', () => {
  it('match node_modules/highs byte-for-byte (re-copy after upgrading the package)', () => {
    const pkg = JSON.parse(readFileSync(path.join(root, 'node_modules/highs/package.json'), 'utf8')) as { version: string };
    const loaderSource = readFileSync(path.join(root, 'src/frameworks/react/components/optimization/shared/loadHighs.ts'), 'utf8');
    expect(loaderSource).toContain(`HIGHS_VERSION = '${pkg.version}'`);
    expect(sha(path.join(root, 'public/wasm/highs/highs.js'))).toBe(sha(path.join(root, 'node_modules/highs/build/highs.js')));
    expect(sha(path.join(root, 'public/wasm/highs/highs.wasm'))).toBe(sha(path.join(root, 'node_modules/highs/build/highs.wasm')));
    expect(readFileSync(path.join(root, 'public/wasm/highs/LICENSE'), 'utf8')).toMatch(/MIT License/);
  });
});
