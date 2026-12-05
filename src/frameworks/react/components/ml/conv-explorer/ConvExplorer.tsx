'use client';

import React, { useMemo, useState, type MouseEvent } from 'react';
import type { DemoProps } from '@/src/demos/types';
import {
  DEFAULT_CONV_OPTIONS,
  KERNELS,
  PATTERNS,
  convOutputSize,
  convolve2d,
  gridExtent,
  isKernelId,
  isPatternId,
  kernelById,
  makePattern,
  paintPixel,
  receptiveField,
  type ConvOptions,
  type Grid,
  type KernelId,
  type PatternId,
  type ReceptiveTap,
} from '@/src/simulations/ml/conv-explorer';
import DemoFrame from '../shared/DemoFrame';
import DataTable from '../shared/DataTable';
import Heatmap, { type HeatCell } from '../shared/plot/Heatmap';
import ParamSlider from '../shared/ParamSlider';
import Readout from '../shared/Readout';
import { SelectField } from '../shared/fields';
import { divergingColor, maxAbsOf, sequentialColor } from '../shared/plot/colorScales';
import { useAnnouncement } from '../shared/useAnnouncement';
import { useChartTheme } from '../shared/useChartTheme';
import { formatNumber } from '../shared/format';
import { fieldHint, fieldLabel } from '../shared/styles';

const SIZE = 28;

function intParam(raw: string | undefined, min: number, max: number, fallback: number): number {
  const v = Number(raw);
  return Number.isInteger(v) && v >= min && v <= max ? v : fallback;
}

export interface ConvSettings {
  pattern: PatternId;
  kernel: KernelId;
  opts: ConvOptions;
}

/** Settings from `preset` (a kernel id such as `sobel-x`) and params (kernel, pattern, padding, stride, dilation). */
export function initialConvSettings(preset?: string, params?: Readonly<Record<string, string>>): ConvSettings {
  const k = params?.kernel ?? preset;
  const pat = params?.pattern;
  return {
    pattern: isPatternId(pat) ? pat : 'shapes',
    kernel: isKernelId(k) && k !== 'custom' ? k : 'sobel-x',
    opts: {
      padding: intParam(params?.padding, 0, 3, DEFAULT_CONV_OPTIONS.padding),
      stride: intParam(params?.stride, 1, 4, DEFAULT_CONV_OPTIONS.stride),
      dilation: intParam(params?.dilation, 1, 4, DEFAULT_CONV_OPTIONS.dilation),
    },
  };
}

const toText = (w: Grid) => w.map((row) => row.map((v) => String(Number(v.toFixed(3)))));

/** Parse the editable kernel; returns the weights or a message naming the first bad entry. */
export function parseKernel(text: readonly (readonly string[])[]): { weights: Grid } | { error: string } {
  const weights: Grid = [];
  for (let r = 0; r < text.length; r += 1) {
    const row: number[] = [];
    for (let c = 0; c < text[r].length; c += 1) {
      const raw = text[r][c].trim();
      const v = Number(raw);
      if (raw === '' || !Number.isFinite(v)) return { error: `Kernel weight in row ${r + 1}, column ${c + 1} is not a number.` };
      row.push(v);
    }
    weights.push(row);
  }
  return { weights };
}

export default function ConvExplorer({ mode, preset, params }: DemoProps) {
  const full = mode === 'full';
  const theme = useChartTheme();
  const init = useMemo(() => initialConvSettings(preset, params), [preset, params]);
  const [pattern, setPattern] = useState<PatternId>(init.pattern);
  const [image, setImage] = useState<Grid>(() => makePattern(init.pattern, SIZE));
  const [kernelId, setKernelId] = useState<KernelId>(init.kernel);
  const [kernelText, setKernelText] = useState<string[][]>(() => toText(kernelById(init.kernel)!.weights));
  const [opts, setOpts] = useState<ConvOptions>(init.opts);
  const [activeOut, setActiveOut] = useState<HeatCell | null>(null);
  const [hoverOut, setHoverOut] = useState<HeatCell | null>(null);
  const { announcement, announce } = useAnnouncement();

  const parsed = parseKernel(kernelText);
  const kernel = 'weights' in parsed ? parsed.weights : null;
  const result = kernel ? convolve2d(image, kernel, opts) : null;
  const output = result && result.ok ? result.output : null;
  const error = 'error' in parsed ? parsed.error : result && !result.ok ? result.error : null;
  const k = kernel ? kernel.length : 3;
  const outH = convOutputSize(SIZE, k, opts);
  const inOutput = (c: HeatCell | null): HeatCell | null =>
    c && output && c.row >= 0 && c.col >= 0 && c.row < output.length && c.col < output[0].length ? c : null;
  const active = inOutput(activeOut);
  // Pointer hover previews a receptive field without touching the Heatmap's live hint (no per-move announcements).
  const shown = inOutput(hoverOut) ?? active;
  const taps: ReceptiveTap[] = active && kernel ? receptiveField(active.row, active.col, [k, k], [SIZE, SIZE], opts) : [];
  const shownTaps: ReceptiveTap[] = shown && kernel ? receptiveField(shown.row, shown.col, [k, k], [SIZE, SIZE], opts) : [];
  const tapSet = new Set(shownTaps.filter((t) => t.inBounds).map((t) => `${t.row},${t.col}`));

  const onOutputPointerMove = (event: MouseEvent<HTMLDivElement>) => {
    const svg = (event.target as Element).closest('svg');
    if (!svg || !output) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const col = Math.floor(((event.clientX - rect.left) / rect.width) * output[0].length);
    const row = Math.floor(((event.clientY - rect.top) / rect.height) * output.length);
    setHoverOut((prev) => (prev && prev.row === row && prev.col === col ? prev : { row, col }));
  };

  const [lo, hi] = output ? gridExtent(output) : [0, 0];
  const signed = lo < 0;
  const outColor = signed ? divergingColor(theme, maxAbsOf(output ?? [])) : sequentialColor(theme, [0, Math.max(hi, 1e-9)]);
  const inColor = sequentialColor(theme, [0, 1]);
  const cellMax = full ? 12 : 6;

  const describeOpts = (o: ConvOptions, kk = k) => {
    const n = convOutputSize(SIZE, kk, o);
    return n > 0 ? `Output is ${n} by ${n}.` : 'Output would be empty.';
  };

  const chooseKernel = (id: KernelId) => {
    setKernelId(id);
    if (id !== 'custom') setKernelText(toText(kernelById(id)!.weights));
    announce(`${id === 'custom' ? 'Custom kernel' : kernelById(id)!.label} selected. ${describeOpts(opts)}`);
  };

  const editWeight = (r: number, c: number, value: string) => {
    setKernelId('custom');
    setKernelText((t) => t.map((row, i) => (i === r ? row.map((v, j) => (j === c ? value : v)) : row)));
  };

  const choosePattern = (id: PatternId) => {
    setPattern(id);
    setImage(makePattern(id, SIZE));
    announce(`${PATTERNS.find((p) => p.id === id)!.label} image loaded.`);
  };

  const setOpt = (key: keyof ConvOptions, value: number) => {
    const next = { ...opts, [key]: value };
    setOpts(next);
    announce(`${key[0].toUpperCase()}${key.slice(1)} ${value}. ${describeOpts(next)}`);
  };

  const paint = (cell: HeatCell) => {
    const on = image[cell.row][cell.col] < 0.5;
    setImage((img) => paintPixel(img, cell.row, cell.col, on ? 1 : 0));
    announce(`Pixel row ${cell.row + 1}, column ${cell.col + 1} set to ${on ? 'white' : 'black'}.`);
  };

  const reset = () => {
    setPattern(init.pattern);
    setImage(makePattern(init.pattern, SIZE));
    setKernelId(init.kernel);
    setKernelText(toText(kernelById(init.kernel)!.weights));
    setOpts(init.opts);
    setActiveOut(null);
    announce('Reset to the starting image, kernel and settings.');
  };

  const { padding: p, stride: s, dilation: d } = opts;
  const formula = (
    <p className="text-xs text-slate-600 dark:text-slate-300" data-testid="size-formula">
      <span className="font-medium">Output size</span> o = ⌊(n + 2p − d(k − 1) − 1) / s⌋ + 1 = ⌊({SIZE} + 2·{p} − {d}·({k} − 1) − 1) / {s}⌋ + 1 ={' '}
      <span className="font-semibold tabular-nums">{outH}</span>
    </p>
  );

  const controls = (
    <>
      <SelectField
        label="Kernel"
        value={kernelId}
        options={[...KERNELS.map((kk) => ({ value: kk.id, label: kk.label })), { value: 'custom' as KernelId, label: 'Custom (edit below)' }]}
        onChange={chooseKernel}
        description={full ? (kernelId === 'custom' ? 'Your own 3×3 weights.' : kernelById(kernelId)!.description) : undefined}
      />
      <SelectField label="Image" value={pattern} options={PATTERNS.map((pp) => ({ value: pp.id, label: pp.label }))} onChange={choosePattern} />
      {full ? (
        <>
          <fieldset className="flex flex-col gap-1">
            <legend className={`${fieldLabel} mb-1`}>Kernel weights (3×3)</legend>
            <div className="grid w-max grid-cols-3 gap-1">
              {kernelText.map((row, r) =>
                row.map((v, c) => (
                  <input
                    key={`${r}-${c}`}
                    type="text"
                    inputMode="decimal"
                    aria-label={`Kernel weight row ${r + 1}, column ${c + 1}`}
                    aria-invalid={!Number.isFinite(Number(v)) || v.trim() === '' ? true : undefined}
                    value={v}
                    onChange={(e) => editWeight(r, c, e.currentTarget.value)}
                    className="w-16 rounded-md border border-slate-300 bg-white px-1.5 py-1 text-right text-sm tabular-nums text-slate-900 aria-[invalid=true]:border-red-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                )),
              )}
            </div>
            <p className={fieldHint}>Editing a weight switches to the custom kernel. Cross-correlation: the kernel is not flipped.</p>
          </fieldset>
          <ParamSlider label="Padding p" value={p} min={0} max={3} step={1} onChange={(v) => setOpt('padding', v)} format={(v) => `${v} px`} />
          <ParamSlider label="Stride s" value={s} min={1} max={4} step={1} onChange={(v) => setOpt('stride', v)} format={(v) => String(v)} />
          <ParamSlider label="Dilation d" value={d} min={1} max={4} step={1} onChange={(v) => setOpt('dilation', v)} format={(v) => String(v)} />
        </>
      ) : (
        <ParamSlider label="Stride s" value={s} min={1} max={4} step={1} onChange={(v) => setOpt('stride', v)} format={(v) => String(v)} />
      )}
    </>
  );

  const activeValue = active && output ? output[active.row][active.col] : null;
  const padTaps = taps.filter((t) => !t.inBounds).length;

  return (
    <DemoFrame
      mode={mode}
      title="Convolution explorer"
      claim="Each output pixel is a weighted sum of a small input window; padding, stride and dilation decide which window."
      onReset={reset}
      announcement={announcement}
      controls={controls}
      error={error}
      summary={
        <Readout
          items={[
            ...(full
              ? [
                  { label: 'Input', value: `${SIZE}×${SIZE}` },
                  { label: 'Kernel', value: kernelId === 'custom' ? 'Custom 3×3' : kernelById(kernelId)!.label },
                ]
              : []),
            { label: 'Output', value: outH > 0 ? `${outH}×${outH}` : 'empty' },
            { label: 'Output range', value: output ? `${formatNumber(lo)} to ${formatNumber(hi)}` : '–' },
          ]}
          note={
            active && activeValue !== null
              ? `Output (${active.row + 1}, ${active.col + 1}) = ${formatNumber(activeValue)}; its receptive field is highlighted on the input${padTaps ? `, ${padTaps} of ${taps.length} taps read zero padding` : ''}.`
              : full
                ? 'Hover, focus or click an output cell to highlight the input pixels it reads.'
                : undefined
          }
        />
      }
      details={
        <DataTable
          caption={active ? `Weighted sum for output cell (${active.row + 1}, ${active.col + 1})` : 'Weighted sum for the selected output cell'}
          columns={[
            { key: 'in', header: 'Input pixel', render: (t: ReceptiveTap) => (t.inBounds ? `(${t.row + 1}, ${t.col + 1})` : `padding (${t.row + 1}, ${t.col + 1})`) },
            { key: 'x', header: 'Value', numeric: true, render: (t: ReceptiveTap) => formatNumber(t.inBounds ? image[t.row][t.col] : 0) },
            { key: 'w', header: 'Weight', numeric: true, render: (t: ReceptiveTap) => formatNumber(kernel ? kernel[t.kRow][t.kCol] : Number.NaN) },
            {
              key: 'xw',
              header: 'Product',
              numeric: true,
              render: (t: ReceptiveTap) => formatNumber((t.inBounds ? image[t.row][t.col] : 0) * (kernel ? kernel[t.kRow][t.kCol] : Number.NaN)),
            },
          ]}
          rows={taps}
          rowKey={(t) => `${t.kRow}-${t.kCol}`}
          emptyMessage="Select an output cell to see its weighted sum."
        />
      }
      detailsLabel="Show the weighted sum as a table"
    >
      <div className="flex flex-col gap-2">
        <div className={`grid gap-3 ${full ? 'sm:grid-cols-2' : 'grid-cols-2'}`}>
          <div className="min-w-0">
            <p className={fieldLabel}>Input (Enter or click paints)</p>
            <Heatmap
              title="Input image"
              values={image}
              color={inColor}
              maxCellSize={cellMax}
              minCellSize={3}
              rowTitle="Row"
              colTitle="column"
              onCellActivate={paint}
              hint="Arrow keys move; Enter toggles a pixel."
              renderCellOverlay={(c) =>
                tapSet.has(`${c.row},${c.col}`) ? (
                  <rect x={c.x + 0.5} y={c.y + 0.5} width={c.size - 1} height={c.size - 1} fill="none" stroke={theme.ink.focus} strokeWidth={1.5} data-receptive="" />
                ) : null
              }
              theme={theme}
            />
          </div>
          <div className="min-w-0" onMouseMove={onOutputPointerMove} onMouseLeave={() => setHoverOut(null)} data-testid="output-wrap">
            <p className={fieldLabel}>Output feature map</p>
            {output ? (
              <Heatmap
                title="Output feature map"
                values={output}
                color={outColor}
                maxCellSize={cellMax}
                minCellSize={3}
                rowTitle="Row"
                colTitle="column"
                activeCell={active}
                onActiveCellChange={setActiveOut}
                hint="Focus and use arrow keys to see a cell's receptive field."
                theme={theme}
              />
            ) : (
              <p role="img" aria-label="No output" className="mt-1 rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No output to show. {error ?? ''}
              </p>
            )}
          </div>
        </div>
        {formula}
      </div>
    </DemoFrame>
  );
}
