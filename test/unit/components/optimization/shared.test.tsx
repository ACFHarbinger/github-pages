import React from 'react';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DemoFrame from '@/src/frameworks/react/components/optimization/shared/DemoFrame';
import PlaybackControls from '@/src/frameworks/react/components/optimization/shared/PlaybackControls';
import LpEditor from '@/src/frameworks/react/components/optimization/shared/LpEditor';
import { usePlayback } from '@/src/frameworks/react/components/optimization/shared/usePlayback';
import { parseLpForDemo, useLpModel } from '@/src/frameworks/react/components/optimization/shared/useLpModel';
import { Plot2D, createPlotScales, pathFromPoints } from '@/src/frameworks/react/components/optimization/shared/plot';
import { paramChoice, paramNumber, paramSeed, pickPreset } from '@/src/frameworks/react/components/optimization/shared/demoParams';
import { loadHighs, resetHighsLoaderForTests } from '@/src/frameworks/react/components/optimization/shared/loadHighs';
import { seriesColor } from '@/src/frameworks/react/components/optimization/shared/ui';
import { LP_PRESETS_2D } from '@/src/simulations/optimization/lp/presets';

function mockReducedMotion(reduce: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: reduce && query.includes('reduce'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  window.matchMedia = globalThis.matchMedia;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('DemoFrame', () => {
  it('renders heading, claim, summary, live region and reset', async () => {
    const onReset = vi.fn();
    render(
      <DemoFrame
        title="Simplex"
        claim="Each pivot moves to a better vertex."
        mode="full"
        controls={<button type="button">Next</button>}
        plot={<svg role="img" aria-label="plot" />}
        summary={<p>Objective 12</p>}
        announcement="Pivot 1: x enters"
        onReset={onReset}
        footer="Toy data."
      />,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Simplex' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Simplex' })).toHaveAccessibleDescription('Each pivot moves to a better vertex.');
    expect(screen.getByRole('group', { name: 'Simplex controls' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Simplex summary' })).toHaveTextContent('Objective 12');
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toHaveTextContent('Pivot 1: x enters');
    await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('uses h3 in embeds, shows errors as alerts and hides reset when not wired', () => {
    render(<DemoFrame title="T" claim="C" mode="embed" plot={null} summary="S" error="Needs two variables" />);
    expect(screen.getByRole('heading', { level: 3, name: 'T' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Needs two variables');
    expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull();
  });
});

describe('usePlayback + PlaybackControls', () => {
  function Harness({ length = 4, resetKey }: { length?: number; resetKey?: unknown }) {
    const playback = usePlayback({ length, intervalMs: 100, resetKey });
    return (
      <>
        <PlaybackControls playback={playback} stepNoun="Pivot" />
        <output data-testid="index">{playback.index}</output>
      </>
    );
  }

  beforeEach(() => mockReducedMotion(false));

  it('steps with buttons and arrow keys without losing focus at the ends', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(screen.getByText('Pivot 1 of 4')).toBeInTheDocument();
    const back = screen.getByRole('button', { name: 'Back' });
    expect(back).toHaveAttribute('aria-disabled', 'true');
    const next = screen.getByRole('button', { name: 'Next' });
    await user.click(next);
    expect(screen.getByTestId('index')).toHaveTextContent('1');
    fireEvent.keyDown(next, { key: 'End' });
    expect(screen.getByTestId('index')).toHaveTextContent('3');
    expect(next).toHaveAttribute('aria-disabled', 'true');
    await user.click(next); // no-op at the end
    expect(screen.getByTestId('index')).toHaveTextContent('3');
    expect(next).toHaveFocus();
    fireEvent.keyDown(next, { key: 'ArrowLeft' });
    expect(screen.getByTestId('index')).toHaveTextContent('2');
    fireEvent.keyDown(next, { key: 'Home' });
    expect(screen.getByTestId('index')).toHaveTextContent('0');
  });

  it('plays on a timer, stops at the end, and clears the timer on unmount', () => {
    vi.useFakeTimers();
    const clear = vi.spyOn(window, 'clearInterval');
    const { unmount } = render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(screen.getByRole('button', { name: 'Pause' })).toHaveAttribute('aria-pressed', 'true');
    act(() => vi.advanceTimersByTime(100));
    expect(screen.getByTestId('index')).toHaveTextContent('1');
    act(() => vi.advanceTimersByTime(500));
    expect(screen.getByTestId('index')).toHaveTextContent('3');
    expect(screen.getByRole('button', { name: 'Play' })).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(screen.getByTestId('index')).toHaveTextContent('0'); // replays from the start
    unmount();
    expect(clear).toHaveBeenCalled();
  });

  it('rewinds when resetKey changes', () => {
    const { rerender } = render(<Harness resetKey="a" />);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByTestId('index')).toHaveTextContent('1');
    rerender(<Harness resetKey="b" />);
    expect(screen.getByTestId('index')).toHaveTextContent('0');
  });

  it('disables autoplay under reduced motion but keeps stepping', () => {
    mockReducedMotion(true);
    render(<Harness />);
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
    expect(screen.getByText(/Reduced motion is on/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByTestId('index')).toHaveTextContent('1');
  });

  it('handles an empty trace', () => {
    const { result } = renderHook(() => usePlayback({ length: 0 }));
    expect(result.current.index).toBe(0);
    expect(result.current.canPlay).toBe(false);
    expect(result.current.atEnd).toBe(true);
  });
});

describe('LpEditor + useLpModel', () => {
  function EditorHarness() {
    const lp = useLpModel(LP_PRESETS_2D[0].text, { exactVariables: 2 });
    const [presetId, setPresetId] = React.useState(LP_PRESETS_2D[0].id);
    return (
      <>
        <LpEditor
          value={lp.text}
          onChange={(t) => {
            setPresetId('');
            lp.setText(t);
          }}
          state={lp.state}
          presets={LP_PRESETS_2D}
          presetId={presetId}
          onPresetChange={(p) => {
            setPresetId(p.id);
            lp.setText(p.text);
          }}
        />
        <output data-testid="vars">{lp.model?.variables.join(',')}</output>
        <output data-testid="version">{lp.modelVersion}</output>
      </>
    );
  }

  it('shows line/column errors, keeps the last good model, and loads presets', async () => {
    const user = userEvent.setup();
    render(<EditorHarness />);
    const box = screen.getByRole('textbox', { name: 'Model' });
    expect(box).toHaveAttribute('aria-invalid', 'false');
    expect(screen.getByTestId('vars')).toHaveTextContent('x,y');
    fireEvent.change(box, { target: { value: 'max 3x + 2y\ns.t. x + y < 4' } });
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(/line 2, column/)).toHaveTextContent('Strict');
    expect(screen.getByTestId('vars')).toHaveTextContent('x,y'); // last good model kept
    await user.selectOptions(screen.getByRole('combobox', { name: 'Example' }), 'wyndor');
    expect(screen.getByTestId('vars')).toHaveTextContent('x1,x2');
    expect(box).toHaveAttribute('aria-invalid', 'false');
  });

  it('applies demo requirements', () => {
    expect(parseLpForDemo('max x + y + z\ns.t. x <= 1', { exactVariables: 2 }).errors[0].message).toMatch(/exactly 2 variables/);
    expect(parseLpForDemo('max x + y\ns.t. x <= 1', { requireInteger: true }).ok).toBe(false);
    expect(parseLpForDemo('max x + y\ns.t. x <= 1\nint x', { requireInteger: true }).ok).toBe(true);
    expect(parseLpForDemo('').ok).toBe(false);
  });
});

describe('plot helpers', () => {
  it('creates scales with y increasing upward and equal aspect', () => {
    const s = createPlotScales({ width: 400, height: 300, margin: { top: 0, right: 0, bottom: 0, left: 0 }, xDomain: [0, 4], yDomain: [0, 1], equalAspect: true });
    const unitX = s.x(1) - s.x(0);
    const unitY = s.y(0) - s.y(1);
    expect(unitX).toBeCloseTo(unitY, 9);
    expect(s.y(1)).toBeLessThan(s.y(0));
    const [lo, hi] = s.x.domain();
    expect(lo).toBeCloseTo(0, 9);
    expect(hi).toBeCloseTo(4, 9);
    const back = s.toData(...s.toPx({ x: 1.5, y: 0.5 }));
    expect(back.x).toBeCloseTo(1.5, 9);
    expect(back.y).toBeCloseTo(0.5, 9);
    expect(pathFromPoints([{ x: 0, y: 0 }, { x: 4, y: 0 }], s, true)).toMatch(/^M0\.00,\d+\.\d+L400\.00,\d+\.\d+Z$/);
    expect(pathFromPoints([], s)).toBe('');
  });

  it('survives a zero-width domain', () => {
    const s = createPlotScales({ width: 100, height: 100, xDomain: [2, 2], yDomain: [0, 1] });
    expect(Number.isFinite(s.x(2))).toBe(true);
  });

  it('renders an accessible SVG with axes and children', () => {
    render(
      <Plot2D title="Feasible region" description="A quadrilateral" xDomain={[0, 4]} yDomain={[0, 3]} xLabel="x" yLabel="y">
        {(s) => <circle data-testid="pt" cx={s.x(1)} cy={s.y(1)} r={4} />}
      </Plot2D>,
    );
    const svg = screen.getByRole('img', { name: /Feasible region/ });
    expect(svg).toHaveAttribute('viewBox', '0 0 480 360');
    expect(screen.getByTestId('pt')).toBeInTheDocument();
    expect(svg.querySelector('clipPath')).not.toBeNull();
  });
});

describe('demo params and colours', () => {
  it('parses params defensively', () => {
    expect(pickPreset(LP_PRESETS_2D, 'diet').id).toBe('diet');
    expect(pickPreset(LP_PRESETS_2D, 'missing').id).toBe(LP_PRESETS_2D[0].id);
    expect(paramNumber({ n: '12' }, 'n', 5, { max: 10 })).toBe(10);
    expect(paramNumber({ n: 'abc' }, 'n', 5)).toBe(5);
    expect(paramNumber(undefined, 'n', 5)).toBe(5);
    expect(paramNumber({ n: '2.6' }, 'n', 5, { integer: true })).toBe(3);
    expect(paramSeed({ seed: '42' })).toBe(42);
    expect(paramSeed({ seed: 'lisbon' })).toBe('lisbon');
    expect(paramSeed(undefined, 7)).toBe(7);
    expect(paramChoice({ rule: 'dantzig' }, 'rule', ['bland', 'dantzig'] as const, 'bland')).toBe('dantzig');
    expect(paramChoice({ rule: 'x' }, 'rule', ['bland', 'dantzig'] as const, 'bland')).toBe('bland');
  });

  it('assigns series colours by entity and never cycles', () => {
    expect(seriesColor(0)).toBe('var(--or-series-1)');
    expect(seriesColor(7)).toBe('var(--or-series-8)');
    expect(seriesColor(8)).toBe('var(--or-axis)');
  });
});

describe('loadHighs', () => {
  afterEach(() => {
    resetHighsLoaderForTests();
    document.head.querySelectorAll('script[data-highs-loader]').forEach((s) => s.remove());
    delete (window as unknown as { Module?: unknown }).Module;
  });

  it('injects one same-origin script lazily and resolves the factory', async () => {
    const fake = { solve: vi.fn() };
    const factory = vi.fn().mockResolvedValue(fake);
    const promise = loadHighs();
    expect(loadHighs()).toBe(promise); // cached
    const script = document.head.querySelector<HTMLScriptElement>('script[data-highs-loader]');
    expect(script).not.toBeNull();
    expect(script!.getAttribute('src')).toMatch(/\/wasm\/highs\/highs\.js$/);
    (window as unknown as { Module: unknown }).Module = factory;
    script!.dispatchEvent(new Event('load'));
    await expect(promise).resolves.toBe(fake);
    const locateFile = factory.mock.calls[0][0].locateFile as (f: string) => string;
    expect(locateFile('highs.wasm')).toMatch(/\/wasm\/highs\/highs\.wasm$/);
  });

  it('rejects readably on download failure and retries on the next call', async () => {
    const promise = loadHighs();
    document.head.querySelector('script[data-highs-loader]')!.dispatchEvent(new Event('error'));
    await expect(promise).rejects.toThrow(/Could not download/);
    expect(document.head.querySelector('script[data-highs-loader]')).toBeNull();
    const retry = loadHighs();
    expect(retry).not.toBe(promise);
    retry.catch(() => undefined);
  });
});
