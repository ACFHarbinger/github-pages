import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { graphicsExperimentsEnabled } from '@/src/graphics/flags';

describe('graphics experiment flag', () => {
  it('stays off unless the build sets the flag to 1', () => {
    expect(graphicsExperimentsEnabled(undefined)).toBe(false);
    expect(graphicsExperimentsEnabled('')).toBe(false);
    expect(graphicsExperimentsEnabled('true')).toBe(false);
    expect(graphicsExperimentsEnabled('0')).toBe(false);
    expect(graphicsExperimentsEnabled('1')).toBe(true);
  });

  it('keeps the home page from importing the experiment islands', () => {
    const home = fs.readFileSync(path.join(process.cwd(), 'app', 'page.tsx'), 'utf8');
    const islands = fs.readFileSync(path.join(process.cwd(), 'app', '_home', 'HomeIslands.tsx'), 'utf8');
    for (const source of [home, islands]) {
      expect(source).not.toMatch(/WebGPU|WebXR|GaussianSplat|GraphicsExperiments/);
    }
  });
});
