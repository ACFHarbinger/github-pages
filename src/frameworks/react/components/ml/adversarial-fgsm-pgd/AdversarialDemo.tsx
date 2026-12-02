'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import type { DemoProps } from '@/src/demos/types';
import {
  attack,
  epsGrid,
  linfDistance,
  probabilities,
  runExperiment,
  type AdvDatasetKind,
  type AttackKind,
  type ExperimentInput,
  type ExperimentResult,
} from '@/src/simulations/ml/adversarial-fgsm-pgd';
import { argmax } from '@/src/simulations/ml/linalg';
import DemoFrame from '../shared/DemoFrame';
import DataTable from '../shared/DataTable';
import ParamSlider from '../shared/ParamSlider';
import PlaybackControls from '../shared/PlaybackControls';
import Readout from '../shared/Readout';
import { CheckboxField, ChoiceGroup, type Option } from '../shared/fields';
import { formatFixed, formatPercent } from '../shared/format';
import CanvasLayer from '../shared/plot/CanvasLayer';
import Heatmap from '../shared/plot/Heatmap';
import LineChart, { type LineSeries } from '../shared/plot/LineChart';
import { divergingColor, sequentialColor } from '../shared/plot/colorScales';
import { drawGrid, sampleField } from '../shared/plot/drawGrid';
import { secondaryButton, stageHeight } from '../shared/styles';
import { seriesColor } from '../shared/theme';
import { useAnnouncement } from '../shared/useAnnouncement';
import { useChartTheme } from '../shared/useChartTheme';
import { useElementSize } from '../shared/useElementSize';
import { usePlayback } from '../shared/usePlayback';
import { useWorkerTask } from '../shared/worker/useWorkerTask';

const SEED = 1;
/** Readout items kept in compact embeds (matched on the label's first word). */
const EMBED_READOUT = new Set(['True', 'Clean', 'After', 'Robust']);
const DOMAIN: [number, number] = [-1.8, 1.8];
const TRAIN_EPS: Record<AdvDatasetKind, number> = { moons: 0.2, circles: 0.2, glyphs: 0.1 };
const DEFAULT_EPS: Record<AdvDatasetKind, number> = { moons: 0.2, circles: 0.2, glyphs: 0.1 };
const DATASET_LABELS: Record<AdvDatasetKind, string> = { moons: 'Two moons', circles: 'Circles', glyphs: '8×8 glyphs' };
const ATTACK_OPTIONS: readonly Option<AttackKind>[] = [
  { value: 'fgsm', label: 'FGSM' },
  { value: 'pgd', label: 'PGD' },
];

function isDataset(v: string | undefined): v is AdvDatasetKind {
  return v === 'moons' || v === 'circles' || v === 'glyphs';
}

function runFallback(input: ExperimentInput, ctx: Parameters<typeof runExperiment>[1]) {
  return runExperiment(input, ctx);
}

/**
 * Adversarial examples against a tiny MLP trained in the browser on
 * synthetic data: FGSM and PGD inside an L-infinity ball, confidence before
 * and after, and robust accuracy versus epsilon with optional adversarial
 * training. Educational robustness evaluation only.
 */
export default function AdversarialDemo({ mode, preset, params }: DemoProps) {
  const full = mode === 'full';
  const theme = useChartTheme();
  const datasetOptions: readonly Option<AdvDatasetKind>[] = (full ? (['moons', 'circles', 'glyphs'] as const) : (['moons', 'circles'] as const)).map(
    (k) => ({ value: k, label: DATASET_LABELS[k] }),
  );
  const presetKind: AdvDatasetKind = isDataset(preset) && (full || preset !== 'glyphs') ? preset : 'moons';
  const epochsParam = params?.epochs ? Math.max(1, Math.min(400, Math.floor(Number(params.epochs)) || 0)) : undefined;

  const [kind, setKind] = useState<AdvDatasetKind>(presetKind);
  const [attackKind, setAttackKind] = useState<AttackKind>(full ? 'pgd' : 'fgsm');
  const [eps, setEps] = useState(DEFAULT_EPS[presetKind]);
  const [steps, setSteps] = useState(10);
  const [advTraining, setAdvTraining] = useState(false);
  const [example, setExample] = useState(0);
  const [shown, setShown] = useState(Number.MAX_SAFE_INTEGER);
  const { announcement, announce } = useAnnouncement();

  const task = useWorkerTask<ExperimentInput, ExperimentResult | null>({
    createWorker: () => new Worker(new URL('./experiment.worker.ts', import.meta.url)),
    fallback: runFallback,
  });
  const { run } = task;

  const startTraining = useCallback(
    (k: AdvDatasetKind, adv: boolean) => {
      void run({ kind: k, seed: SEED, adversarialTraining: adv, trainEps: TRAIN_EPS[k], epochs: epochsParam }).then((res) => {
        if (!res) return;
        const model = adv && res.adversarial ? res.adversarial : res.standard;
        const at = res.standard.curve.find((c) => c.eps >= TRAIN_EPS[k]) ?? res.standard.curve[res.standard.curve.length - 1];
        const advAt = res.adversarial?.curve.find((c) => c.eps === at.eps);
        announce(
          `Training finished. Clean test accuracy ${formatPercent(model.cleanAccuracy)}. PGD robust accuracy at ε = ${at.eps}: standard model ${formatPercent(at.pgd)}${
            advAt ? `, adversarially trained model ${formatPercent(advAt.pgd)}` : ''
          }.`,
        );
      });
    },
    [run, announce, epochsParam],
  );

  useEffect(() => {
    startTraining(kind, advTraining);
  }, [kind, advTraining, startTraining]);

  const result = task.result && task.result.kind === kind ? task.result : null;
  const report = result ? (advTraining && result.adversarial ? result.adversarial : result.standard) : null;
  const testSet = result?.test ?? null;
  const nExamples = testSet?.inputs.length ?? 0;
  const idx = nExamples > 0 ? ((example % nExamples) + nExamples) % nExamples : 0;
  const effectiveAttack: AttackKind = full ? attackKind : 'fgsm';

  const attackResult = useMemo(() => {
    if (!report || !testSet || nExamples === 0) return null;
    return attack(report.mlp, testSet.inputs[idx], testSet.labels[idx], effectiveAttack, { eps, steps, seed: SEED + idx, bounds: testSet.bounds });
  }, [report, testSet, nExamples, idx, effectiveAttack, eps, steps]);

  const last = attackResult ? attackResult.path.length - 1 : 0;
  const step = Math.min(shown, last);

  // Show the finished attack whenever its inputs change; Replay walks through it.
  useEffect(() => {
    setShown(Number.MAX_SAFE_INTEGER);
  }, [attackResult]);

  const playback = usePlayback({
    advance: (n) => setShown((s) => Math.min(last, Math.min(s, last) + n)),
    done: step >= last,
    stepsPerSecond: 4,
    maxStepsPerFrame: 1,
    reducedMotionSteps: Math.max(1, last),
  });
  const replayRequested = useRef(false);
  useEffect(() => {
    if (replayRequested.current && step === 0) {
      replayRequested.current = false;
      playback.play();
    }
  }, [step, playback]);

  const clean = attackResult && report ? probabilities(report.mlp, attackResult.path[0]) : null;
  const current = attackResult && report ? probabilities(report.mlp, attackResult.path[step]) : null;
  const label = testSet ? testSet.labels[idx] : -1;
  const names = testSet?.classNames ?? [];
  const cleanPred = clean ? argmax(clean) : -1;
  const curPred = current ? argmax(current) : -1;
  const flipped = cleanPred === label && curPred !== label && step > 0;

  const describeExample = (i: number) => {
    if (!report || !testSet) return '';
    const res = attack(report.mlp, testSet.inputs[i], testSet.labels[i], effectiveAttack, { eps, steps, seed: SEED + i, bounds: testSet.bounds });
    const p0 = probabilities(report.mlp, res.path[0]);
    const p1 = probabilities(report.mlp, res.x);
    return `Example ${i + 1} of ${nExamples}, true class ${testSet.classNames[testSet.labels[i]]}. Clean prediction ${testSet.classNames[argmax(p0)]} (${formatPercent(Math.max(...p0))}); after ${effectiveAttack.toUpperCase()} at ε = ${formatFixed(eps, 3)}: ${testSet.classNames[argmax(p1)]} (${formatPercent(Math.max(...p1))}).`;
  };

  const selectExample = (i: number) => {
    playback.pause();
    const next = nExamples > 0 ? ((i % nExamples) + nExamples) % nExamples : 0;
    setExample(next);
    if (nExamples > 0) announce(describeExample(next));
  };

  const changeKind = (k: AdvDatasetKind) => {
    playback.pause();
    setKind(k);
    setEps(DEFAULT_EPS[k]);
    setExample(0);
    announce(`${DATASET_LABELS[k]}: training a new classifier.`);
  };

  const reset = () => {
    playback.pause();
    const same = kind === presetKind && !advTraining;
    setKind(presetKind);
    setAttackKind(full ? 'pgd' : 'fgsm');
    setEps(DEFAULT_EPS[presetKind]);
    setSteps(10);
    setAdvTraining(false);
    setExample(0);
    if (same && (task.status === 'error' || !result)) startTraining(presetKind, false);
    announce('Reset.');
  };

  const grid = epsGrid(kind);
  const nearest = report ? report.curve.reduce((b, c) => (Math.abs(c.eps - eps) < Math.abs(b.eps - eps) ? c : b), report.curve[0]) : null;

  // ---------------------------------------------------------------- stage
  const containerRef = useRef<HTMLDivElement>(null);
  const { width } = useElementSize(containerRef, { width: 360, height: stageHeight(mode) });
  const size = Math.max(160, Math.min(width, stageHeight(mode)));
  const toPx = (v: number) => ((v - DOMAIN[0]) / (DOMAIN[1] - DOMAIN[0])) * size;
  const toPy = (v: number) => size - toPx(v);

  const boundaryColor = useMemo(() => divergingColor(theme, 0.5, 0.5), [theme]);
  const field = useMemo(
    () => (report && testSet?.dim === 2 ? sampleField((x, y) => probabilities(report.mlp, [x, y])[1], DOMAIN, DOMAIN, 48) : null),
    [report, testSet],
  );
  const drawBoundary = useCallback(
    (ctx: CanvasRenderingContext2D, s: { width: number; height: number }) => {
      if (!field) return;
      ctx.globalAlpha = 0.4;
      drawGrid(ctx, field, boundaryColor, { x: 0, y: 0, width: s.width, height: s.height });
      ctx.globalAlpha = 1;
    },
    [field, boundaryColor],
  );

  let stage: React.ReactNode;
  if (!report || !testSet || !attackResult) {
    stage = (
      <div
        className="flex items-center justify-center rounded-lg border border-dashed border-slate-300 p-6 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400"
        style={{ minHeight: Math.min(160, stageHeight(mode)) }}
      >
        {task.status === 'error'
          ? 'Training failed. Press Reset to try again.'
          : `Training a small classifier in your browser… ${formatPercent(task.progress, 0)}`}
      </div>
    );
  } else if (testSet.dim === 2) {
    const x0 = attackResult.path[0];
    const xs = attackResult.path[step];
    const visiblePath = attackResult.path.slice(0, step + 1);
    stage = (
      <div className="relative mx-auto" style={{ width: size, height: size }}>
        <CanvasLayer
          width={size}
          height={size}
          draw={drawBoundary}
          fallback={<p className="absolute bottom-1 left-1 text-xs text-slate-500 dark:text-slate-400">Decision regions need Canvas 2D; points and the attack are still shown.</p>}
        />
        <svg width={size} height={size} className="absolute inset-0" aria-hidden="true">
          {testSet.inputs.map((p, i) => {
            const cx = toPx(p[0]);
            const cy = toPy(p[1]);
            const fill = seriesColor(theme, testSet.labels[i]);
            const common = { fill, stroke: theme.ink.surface, strokeWidth: 1.5, onClick: () => selectExample(i), style: { cursor: 'pointer' } } as const;
            return testSet.labels[i] === 0 ? (
              <circle key={i} cx={cx} cy={cy} r={4} {...common} data-point={i} />
            ) : (
              <rect key={i} x={cx - 3.5} y={cy - 3.5} width={7} height={7} {...common} data-point={i} />
            );
          })}
          <rect
            x={toPx(x0[0] - eps)}
            y={toPy(x0[1] + eps)}
            width={toPx(x0[0] + eps) - toPx(x0[0] - eps)}
            height={toPy(x0[1] - eps) - toPy(x0[1] + eps)}
            fill="none"
            stroke={theme.ink.primary}
            strokeDasharray="4 3"
            strokeWidth={1.5}
            data-eps-ball=""
          />
          <polyline points={visiblePath.map((p) => `${toPx(p[0])},${toPy(p[1])}`).join(' ')} fill="none" stroke={theme.ink.primary} strokeWidth={1.5} />
          <circle cx={toPx(x0[0])} cy={toPy(x0[1])} r={7} fill="none" stroke={theme.ink.focus} strokeWidth={2.5} />
          <g transform={`translate(${toPx(xs[0])},${toPy(xs[1])})`} stroke={theme.ink.primary} strokeWidth={2.5} strokeLinecap="round">
            <line x1={-5} y1={-5} x2={5} y2={5} />
            <line x1={-5} y1={5} x2={5} y2={-5} />
          </g>
        </svg>
      </div>
    );
  } else {
    const x0 = attackResult.path[0];
    const xs = attackResult.path[step];
    const toImg = (v: readonly number[]) => Array.from({ length: 8 }, (_, r) => v.slice(r * 8, r * 8 + 8));
    const seq = sequentialColor(theme, [0, 1]);
    const div = divergingColor(theme, Math.max(eps, 1e-6));
    const delta = xs.map((v, i) => v - x0[i]);
    stage = (
      <div className="flex flex-wrap justify-center gap-3">
        {[
          { title: `Original: ${names[cleanPred]} (${formatPercent(clean ? Math.max(...clean) : 0)})`, values: toImg(x0), color: seq },
          { title: `Perturbation (±${formatFixed(eps, 3)})`, values: toImg(delta), color: div },
          { title: `Perturbed: ${names[curPred]} (${formatPercent(current ? Math.max(...current) : 0)})`, values: toImg(xs), color: seq },
        ].map((panel) => (
          <figure key={panel.title.split(':')[0]} className="flex w-[7.5rem] flex-col gap-1">
            <Heatmap title={panel.title} values={panel.values} color={panel.color} maxCellSize={14} minCellSize={10} />
            <figcaption className="text-xs text-slate-600 dark:text-slate-300">{panel.title}</figcaption>
          </figure>
        ))}
      </div>
    );
  }

  // ---------------------------------------------------------------- chart
  const chartSeries: LineSeries[] = [];
  if (result) {
    chartSeries.push({ id: 'std-pgd', label: `Standard, PGD-${result.evalSteps}`, points: result.standard.curve.map((c) => ({ x: c.eps, y: c.pgd })), color: 0 });
    chartSeries.push({ id: 'std-fgsm', label: 'Standard, FGSM', points: result.standard.curve.map((c) => ({ x: c.eps, y: c.fgsm })), color: 0, dashed: true });
    if (result.adversarial) {
      chartSeries.push({ id: 'adv-pgd', label: `Adv. trained, PGD-${result.evalSteps}`, points: result.adversarial.curve.map((c) => ({ x: c.eps, y: c.pgd })), color: 1 });
      chartSeries.push({ id: 'adv-fgsm', label: 'Adv. trained, FGSM', points: result.adversarial.curve.map((c) => ({ x: c.eps, y: c.fgsm })), color: 1, dashed: true });
    }
  }

  const busy = task.status === 'running';

  const controls = (
    <>
      <ChoiceGroup label="Dataset" value={kind} options={datasetOptions} onChange={changeKind} disabled={busy} />
      {full ? (
        <ChoiceGroup
          label="Attack"
          value={attackKind}
          options={ATTACK_OPTIONS}
          onChange={(v) => {
            setAttackKind(v);
            announce(v === 'fgsm' ? 'FGSM: one signed-gradient step of size ε.' : `PGD: random start, then ${steps} projected steps.`);
          }}
        />
      ) : null}
      <ParamSlider
        label="Epsilon (L∞ radius)"
        value={eps}
        min={0}
        max={grid[grid.length - 1]}
        step={grid[1] / 2}
        onChange={setEps}
        format={(v) => formatFixed(v, 3)}
        description={testSet?.bounds ? 'Maximum change per pixel (pixels are in [0, 1]).' : 'Maximum change per coordinate.'}
      />
      {full && attackKind === 'pgd' ? <ParamSlider label="PGD steps" value={steps} min={1} max={20} step={1} onChange={setSteps} format={(v) => String(v)} /> : null}
      {full ? (
        <CheckboxField
          label="Adversarial training"
          checked={advTraining}
          disabled={busy}
          description={`Also train a model on PGD examples (ε = ${TRAIN_EPS[kind]}); slower.`}
          onChange={(checked) => {
            setAdvTraining(checked);
            announce(checked ? 'Training an adversarially trained model as well.' : 'Showing the standard model.');
          }}
        />
      ) : null}
      <div className={`flex flex-wrap gap-2 ${full ? '' : 'sm:col-span-2'}`}>
        <button type="button" className={secondaryButton} onClick={() => selectExample(idx - 1)} disabled={nExamples === 0}>
          <ChevronLeft aria-hidden="true" size={15} />
          Previous example
        </button>
        <button type="button" className={secondaryButton} onClick={() => selectExample(idx + 1)} disabled={nExamples === 0}>
          Next example
          <ChevronRight aria-hidden="true" size={15} />
        </button>
      </div>
      {full ? (
        <PlaybackControls playback={playback} stepLabel="Attack step" label="Attack playback" disabled={!attackResult}>
          <button
            type="button"
            className={secondaryButton}
            disabled={!attackResult}
            onClick={() => {
              replayRequested.current = true;
              setShown(0);
              announce('Replaying the attack from the clean input.');
            }}
          >
            <RotateCcw aria-hidden="true" size={15} />
            Replay
          </button>
        </PlaybackControls>
      ) : null}
    </>
  );

  const summary =
    report && attackResult && clean && current ? (
      <Readout
        items={[
          { label: 'True class', value: names[label] },
          { label: 'Clean prediction', value: `${names[cleanPred]} ${formatPercent(Math.max(...clean))}` },
          {
            label: step === last ? `After ${effectiveAttack.toUpperCase()}` : `Step ${step} of ${last}`,
            value: `${names[curPred]} ${formatPercent(Math.max(...current))}`,
          },
          { label: 'Loss (true class)', value: `${formatFixed(attackResult.losses[0], 3)} → ${formatFixed(attackResult.losses[step], 3)}` },
          { label: 'Clean test accuracy', value: formatPercent(report.cleanAccuracy) },
          {
            label: `Robust acc. at ε ≈ ${nearest ? formatFixed(nearest.eps, 3) : '–'}`,
            value: nearest ? formatPercent(effectiveAttack === 'pgd' ? nearest.pgd : nearest.fgsm) : '–',
          },
          { label: '‖δ‖∞', value: formatFixed(linfDistance(attackResult.path[step], attackResult.path[0]), 3) },
          { label: 'Model', value: advTraining && result?.adversarial ? 'adversarially trained' : 'standard' },
        ].filter((item) => full || EMBED_READOUT.has(item.label.split(' ')[0]))}
        note={
          flipped
            ? 'The perturbation flipped the prediction while staying inside the ε-ball.'
            : cleanPred !== label
              ? 'This example is already misclassified without any attack.'
              : 'The prediction survived this attack; try a larger ε or PGD.'
        }
      />
    ) : (
      <Readout items={[{ label: 'Status', value: task.status === 'error' ? 'error' : 'training…' }]} />
    );

  return (
    <DemoFrame
      mode={mode}
      title="Adversarial perturbations: FGSM and PGD"
      claim="A tiny classifier trained here in your browser can be fooled by changes no larger than ε per input, and measuring accuracy under such attacks is how robustness is evaluated."
      controls={controls}
      onReset={reset}
      announcement={announcement}
      error={task.status === 'error' ? `Training failed: ${task.error ?? 'unknown error'}` : null}
      summary={summary}
      details={
        result ? (
          <DataTable
            caption="Robust test accuracy by ε (computed live on the held-out split)"
            columns={[
              { key: 'eps', header: 'ε', numeric: true, render: (r) => formatFixed(r.eps, 3) },
              { key: 'sf', header: 'Standard, FGSM', numeric: true, render: (r) => formatPercent(r.sf) },
              { key: 'sp', header: `Standard, PGD-${result.evalSteps}`, numeric: true, render: (r) => formatPercent(r.sp) },
              ...(result.adversarial
                ? [
                    { key: 'af', header: 'Adv. trained, FGSM', numeric: true, render: (r: { af: number }) => formatPercent(r.af) },
                    { key: 'ap', header: `Adv. trained, PGD-${result.evalSteps}`, numeric: true, render: (r: { ap: number }) => formatPercent(r.ap) },
                  ]
                : []),
            ]}
            rows={result.standard.curve.map((c, i) => ({
              eps: c.eps,
              sf: c.fgsm,
              sp: c.pgd,
              af: result.adversarial?.curve[i].fgsm ?? NaN,
              ap: result.adversarial?.curve[i].pgd ?? NaN,
            }))}
            rowKey={(r) => String(r.eps)}
          />
        ) : null
      }
    >
      <div className="flex flex-col gap-3">
        <div ref={containerRef} className="w-full">
          {stage}
        </div>
        {report && testSet?.dim === 2 ? (
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Test points: circles = {names[0]}, squares = {names[1]}; shading = model probability. Ringed point: the selected example; dashed square: its ε-ball; × and line: the attack.
          </p>
        ) : null}
        {full ? (
          <LineChart
            title="Robust test accuracy versus epsilon"
            series={chartSeries}
            height={190}
            xLabel="ε (L∞)"
            yLabel="Accuracy"
            yDomain={[0, 1]}
            formatX={(v) => formatFixed(v, 2)}
            formatY={(v) => formatPercent(v, 0)}
            emptyMessage={busy ? 'Measuring robustness…' : 'No results yet.'}
            overlay={({ x, height }) => <line x1={x(eps)} x2={x(eps)} y1={0} y2={height} stroke={theme.ink.secondary} strokeDasharray="3 3" />}
          />
        ) : null}
      </div>
    </DemoFrame>
  );
}
