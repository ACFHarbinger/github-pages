'use client';

import React, { useId, useMemo, useState } from 'react';
import type { DemoProps } from '@/src/demos/types';
import { computeAttention, meanRowEntropy, tokenize, valueMixing } from '@/src/simulations/ml/attention-viewer';
import DemoFrame from '../shared/DemoFrame';
import DataTable from '../shared/DataTable';
import ParamSlider from '../shared/ParamSlider';
import Readout from '../shared/Readout';
import { CheckboxField, ChoiceGroup, type Option } from '../shared/fields';
import { formatFixed, formatNumber, formatPercent } from '../shared/format';
import Heatmap, { type HeatCell } from '../shared/plot/Heatmap';
import { divergingColor, maxAbsOf, sequentialColor } from '../shared/plot/colorScales';
import { fieldHint, fieldLabel, inputControl } from '../shared/styles';
import { useAnnouncement } from '../shared/useAnnouncement';
import { useChartTheme } from '../shared/useChartTheme';

export const DEFAULT_SENTENCE = 'The cat sat on the mat because it was warm.';
const MAX_TOKENS = { embed: 8, full: 16 } as const;
const D_MODEL = 16;
const SEED = 7;

type View = 'weights' | 'scores';
const VIEW_OPTIONS: readonly Option<View>[] = [
  { value: 'weights', label: 'Weights' },
  { value: 'scores', label: 'Scores' },
];
const HEAD_COUNT_OPTIONS: readonly Option<'1' | '2' | '4'>[] = [
  { value: '1', label: '1' },
  { value: '2', label: '2' },
  { value: '4', label: '4' },
];

function shortLabel(token: string): string {
  return token.length > 8 ? `${token.slice(0, 7)}…` : token;
}

function parseHeads(raw: string | undefined, mode: DemoProps['mode']): 1 | 2 | 4 {
  if (mode === 'embed') return 1;
  return raw === '1' || raw === '4' ? (Number(raw) as 1 | 4) : 2;
}

/**
 * Attention map viewer: scaled dot-product attention over a typed sentence,
 * with seeded random (untrained) projections. Illustrative only.
 */
export default function AttentionViewer({ mode, params }: DemoProps) {
  const full = mode === 'full';
  const theme = useChartTheme();
  const inputId = useId();
  const initialText = params?.text ?? DEFAULT_SENTENCE;
  const initialCausal = params?.causal === 'true' || params?.causal === '1';
  const [text, setText] = useState(initialText);
  const [headCount, setHeadCount] = useState<1 | 2 | 4>(() => parseHeads(params?.heads, mode));
  const [head, setHead] = useState(0);
  const [causal, setCausal] = useState(initialCausal);
  const [temperature, setTemperature] = useState(1);
  const [view, setView] = useState<View>('weights');
  const [query, setQuery] = useState(0);
  const [active, setActive] = useState<HeatCell | null>(null);
  const { announcement, announce } = useAnnouncement();

  const { tokens, truncated } = useMemo(() => tokenize(text, MAX_TOKENS[mode]), [text, mode]);
  const result = useMemo(
    () => computeAttention(tokens, { dModel: D_MODEL, heads: headCount, seed: SEED, temperature, causal }),
    [tokens, headCount, temperature, causal],
  );
  const n = tokens.length;
  const h = Math.min(head, headCount - 1);
  const q = Math.min(query, Math.max(0, n - 1));
  const current = result.heads[h];
  const labels = tokens.map(shortLabel);

  const weightColor = useMemo(() => sequentialColor(theme, [0, 1]), [theme]);
  const scoreColor = useMemo(() => divergingColor(theme, maxAbsOf(current.scores)), [theme, current.scores]);
  const mixing = useMemo(() => (n > 0 ? valueMixing(current, q) : null), [current, q, n]);
  const mixColor = useMemo(
    () => divergingColor(theme, mixing ? maxAbsOf([...mixing.contributions, mixing.output]) : 1),
    [theme, mixing],
  );

  const topKey = n > 0 ? current.weights[q].reduce((best, w, j, row) => (w > row[best] ? j : best), 0) : -1;
  const entropy = meanRowEntropy(current.weights);

  const describeQuery = (row: number) => {
    const weights = current.weights[row];
    const best = weights.reduce((b, w, j) => (w > weights[b] ? j : b), 0);
    return `Query "${tokens[row]}" (position ${row + 1}) attends most to "${tokens[best]}" (position ${best + 1}) with weight ${formatPercent(weights[best])}.`;
  };

  const selectQuery = (row: number) => {
    setQuery(row);
    if (n > 0) announce(describeQuery(row));
  };

  const onActiveCellChange = (cell: HeatCell | null) => {
    setActive(cell);
    if (cell && cell.row !== q) selectQuery(cell.row);
  };

  const reset = () => {
    setText(initialText);
    setHeadCount(parseHeads(params?.heads, mode));
    setHead(0);
    setCausal(initialCausal);
    setTemperature(1);
    setView('weights');
    setQuery(0);
    setActive(null);
    announce('Reset to the default sentence and settings.');
  };

  const headOptions: Option<string>[] = Array.from({ length: headCount }, (_, i) => ({ value: String(i), label: `Head ${i + 1}` }));

  const controls = (
    <>
      <div className="flex flex-col gap-1 sm:col-span-2">
        <label htmlFor={inputId} className={fieldLabel}>
          Sentence
        </label>
        <input
          id={inputId}
          type="text"
          className={inputControl}
          value={text}
          maxLength={200}
          aria-describedby={`${inputId}-hint`}
          onChange={(e) => {
            setText(e.currentTarget.value);
            setQuery(0);
            setActive(null);
          }}
        />
        <p id={`${inputId}-hint`} className={fieldHint}>
          Up to {MAX_TOKENS[mode]} tokens (words and punctuation).
          {truncated ? ' Extra tokens were dropped.' : ''}
        </p>
      </div>
      {full ? (
        <ChoiceGroup
          label="Heads"
          value={String(headCount) as '1' | '2' | '4'}
          options={HEAD_COUNT_OPTIONS}
          onChange={(v) => {
            setHeadCount(Number(v) as 1 | 2 | 4);
            setHead(0);
            announce(`${v} head${v === '1' ? '' : 's'}, d_k = ${D_MODEL / Number(v)}.`);
          }}
        />
      ) : null}
      {headCount > 1 ? (
        <ChoiceGroup
          label="Show head"
          value={String(h)}
          options={headOptions}
          onChange={(v) => {
            setHead(Number(v));
            announce(`Showing head ${Number(v) + 1}.`);
          }}
        />
      ) : null}
      <CheckboxField
        label="Causal mask"
        checked={causal}
        description="Each token may only attend to itself and earlier tokens."
        onChange={(checked) => {
          setCausal(checked);
          announce(checked ? 'Causal mask on: future positions get weight 0.' : 'Causal mask off.');
        }}
      />
      <ParamSlider
        label="Temperature"
        value={temperature}
        min={0.1}
        max={10}
        scale="log"
        onChange={setTemperature}
        description="Divides the scores before the softmax; lower is sharper."
      />
      {full ? <ChoiceGroup label="Heatmap shows" value={view} options={VIEW_OPTIONS} onChange={setView} /> : null}
    </>
  );

  const stage =
    n === 0 ? (
      <p className="flex items-center justify-center rounded-lg border border-dashed border-slate-300 p-6 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
        Type a sentence to see its attention map.
      </p>
    ) : (
      <div className="flex flex-col gap-4">
        <Heatmap
          title={
            view === 'weights'
              ? `Attention weights, head ${h + 1}: rows are queries, columns are keys`
              : `Scaled scores QKᵀ/√d_k, head ${h + 1}: rows are queries, columns are keys`
          }
          values={view === 'weights' ? current.weights : current.scores}
          color={view === 'weights' ? weightColor : scoreColor}
          rowLabels={labels}
          colLabels={labels}
          rowTitle="query"
          colTitle="key"
          maxCellSize={full ? 36 : 26}
          showValues={full && view === 'weights'}
          formatValue={(v) => (view === 'weights' ? formatFixed(v, 2) : formatNumber(v))}
          activeCell={active}
          onActiveCellChange={onActiveCellChange}
          describeCell={(cell) => {
            const masked = !Number.isFinite(current.scores[cell.row][cell.col]);
            const base = `Query "${tokens[cell.row]}" (${cell.row + 1}) to key "${tokens[cell.col]}" (${cell.col + 1})`;
            if (masked) return `${base}: masked (future position), weight 0.`;
            return `${base}: weight ${formatPercent(current.weights[cell.row][cell.col])}, score ${formatNumber(current.scores[cell.row][cell.col])}.`;
          }}
          hint="Focus the map and use the arrow keys: the row you are on is the query token."
        />
        {full && mixing ? (
          <div className="flex flex-col gap-1">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Value mixing for query &ldquo;{tokens[q]}&rdquo;: each row is weight × value vector; the last row is their sum.
            </p>
            <Heatmap
              title={`Weighted value vectors for query ${tokens[q]} and their sum`}
              values={[...mixing.contributions, mixing.output]}
              color={mixColor}
              rowLabels={[...tokens.map((t, j) => `${formatFixed(current.weights[q][j], 2)}·${shortLabel(t)}`), 'output']}
              maxCellSize={22}
              hint=""
            />
          </div>
        ) : null}
      </div>
    );

  const tableRows = n > 0 ? tokens.map((token, j) => ({ token, j, weight: current.weights[q][j], score: current.scores[q][j] })) : [];

  return (
    <DemoFrame
      mode={mode}
      title="Attention map viewer"
      claim="Each token's output is a softmax-weighted mix of every token's value vector; the weights below come from random, untrained projections, so they are illustrative only."
      controls={controls}
      onReset={reset}
      announcement={announcement}
      summary={
        n > 0 ? (
          <Readout
            items={[
              { label: 'Tokens', value: `${n}${truncated ? ' (capped)' : ''}` },
              { label: 'Query', value: `"${tokens[q]}" (${q + 1})` },
              { label: 'Top key', value: topKey >= 0 ? `"${tokens[topKey]}" ${formatPercent(current.weights[q][topKey])}` : 'n/a' },
              { label: 'Mean row entropy', value: `${formatNumber(entropy)} nats` },
            ]}
            note={`Toy model: d_model = ${D_MODEL}, ${headCount} head${headCount > 1 ? 's' : ''}, d_k = ${result.dK}; hashed token embeddings plus sinusoidal positions; random W_q, W_k, W_v (seed ${SEED}). Not a trained model.`}
          />
        ) : (
          <Readout items={[{ label: 'Tokens', value: '0' }]} note="No tokens yet." />
        )
      }
      details={
        <DataTable
          caption={n > 0 ? `Attention from query "${tokens[q]}" in head ${h + 1}` : 'Attention row'}
          columns={[
            { key: 'token', header: 'Key token', render: (r) => `${r.j + 1}. ${r.token}` },
            { key: 'score', header: 'Score', numeric: true, render: (r) => (Number.isFinite(r.score) ? formatNumber(r.score) : 'masked') },
            { key: 'weight', header: 'Weight', numeric: true, render: (r) => formatPercent(r.weight) },
          ]}
          rows={tableRows}
          rowKey={(r) => String(r.j)}
          emptyMessage="No tokens yet."
        />
      }
    >
      {stage}
    </DemoFrame>
  );
}
