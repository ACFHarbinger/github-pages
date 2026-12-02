'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { DemoProps } from '@/src/demos/types';
import {
  MAX_MERGES,
  MAX_TEXT_CHARS,
  SAMPLE_TEXTS,
  bpeTrainJob,
  countTokens,
  displaySymbol,
  encode,
  type BpeModel,
  type Token,
} from '@/src/simulations/ml/tokenizer-playground';
import DemoFrame from '../shared/DemoFrame';
import DataTable from '../shared/DataTable';
import ParamSlider from '../shared/ParamSlider';
import PlaybackControls from '../shared/PlaybackControls';
import Readout from '../shared/Readout';
import { SelectField } from '../shared/fields';
import { usePlayback } from '../shared/usePlayback';
import { useAnnouncement } from '../shared/useAnnouncement';
import { useChunkedTask } from '../shared/tasks/useChunkedTask';
import { formatInt, formatPercent } from '../shared/format';
import { fieldHint, fieldLabel, inputControl, stageHeight } from '../shared/styles';

type SourceId = (typeof SAMPLE_TEXTS)[number]['id'] | 'custom';

const MAX_TOKENS_SHOWN = 400;

export interface TokenizerSettings {
  source: SourceId;
  text: string;
  merges: number;
}

/** Settings from `preset` (`alice` or `toy`) and params (`text`, `merges`). */
export function initialTokenizerSettings(preset?: string, params?: Readonly<Record<string, string>>): TokenizerSettings {
  const merges = Number(params?.merges);
  const sample = SAMPLE_TEXTS.find((s) => s.id === preset) ?? SAMPLE_TEXTS[0];
  const custom = params?.text?.trim();
  const source: SourceId = custom ? 'custom' : sample.id;
  return {
    source,
    text: custom ? custom : sample.text,
    merges: Number.isInteger(merges) && merges >= 1 && merges <= MAX_MERGES ? merges : sample.id === 'toy' ? 10 : 60,
  };
}

/** Message for merge number `k` (1-based). */
function mergeMessage(model: BpeModel, k: number, tokens: number): string {
  if (k === 0) return `No merges applied: ${formatInt(tokens)} tokens.`;
  const m = model.merges[k - 1];
  return `Merge ${k}: ${displaySymbol(m.a)} + ${displaySymbol(m.b)} → ${displaySymbol(m.merged)} (seen ${m.count} times). ${formatInt(tokens)} tokens.`;
}

function TokenChips({ tokens, maxHeight }: { tokens: readonly Token[]; maxHeight: number }) {
  const shown = tokens.slice(0, MAX_TOKENS_SHOWN);
  return (
    <div className="overflow-auto rounded-lg border border-slate-200 p-2 dark:border-slate-800" style={{ maxHeight }} tabIndex={0} role="region" aria-label="Tokenized text">
      <ol className="flex flex-wrap items-start gap-y-1.5 text-sm" aria-label={`${tokens.length} tokens`}>
        {shown.map((t, i) => (
          <li
            key={i}
            data-token-id={t.id}
            className={`inline-flex flex-col items-center rounded border px-1 leading-tight ${t.endOfWord ? 'mr-2' : 'mr-px'} ${
              i % 2 === 0
                ? 'border-sky-300 bg-sky-50 text-sky-950 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-50'
                : 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-50'
            }`}
          >
            <span className="whitespace-pre font-mono">{displaySymbol(t.text)}</span>
            <span className="text-[10px] tabular-nums text-slate-600 dark:text-slate-400">
              <span className="sr-only">id </span>
              {t.id < 0 ? '?' : t.id}
            </span>
          </li>
        ))}
      </ol>
      {tokens.length > shown.length ? <p className={`${fieldHint} mt-2`}>…and {formatInt(tokens.length - shown.length)} more tokens.</p> : null}
    </div>
  );
}

export default function TokenizerPlayground({ mode, preset, params }: DemoProps) {
  const full = mode === 'full';
  const uid = useId();
  const init = useMemo(() => initialTokenizerSettings(preset, params), [preset, params]);
  const [source, setSource] = useState<SourceId>(init.source);
  const [text, setText] = useState(init.text);
  const [target, setTarget] = useState(init.merges);
  const [k, setK] = useState(0);
  const { announcement, announce } = useAnnouncement();
  const task = useChunkedTask(bpeTrainJob, { budgetMs: 8 });
  const { run } = task;

  const tooLong = Array.from(text).length > MAX_TEXT_CHARS;
  const trainText = tooLong ? Array.from(text).slice(0, MAX_TEXT_CHARS).join('') : text;
  const empty = trainText.trim() === '';

  useEffect(() => {
    if (empty) return;
    void run(trainText, { merges: target });
  }, [trainText, target, empty, run]);

  const model = empty ? undefined : task.result;
  const learned = model?.merges.length ?? 0;
  const applied = Math.min(k, learned);

  // A new model starts the walkthrough from the characters again.
  useEffect(() => {
    setK(0);
  }, [model]);

  const tokens = useMemo(() => (model ? encode(trainText, model, applied) : []), [model, trainText, applied]);
  const counts = useMemo(() => (model ? countTokens(trainText, model, applied) : null), [model, trainText, applied]);

  const playback = usePlayback({
    advance: (steps) => setK((v) => Math.min(learned, v + steps)),
    done: !model || applied >= learned,
    stepsPerSecond: 6,
    reducedMotionSteps: 10,
  });

  const lastAnnounced = useRef('');
  useEffect(() => {
    if (playback.playing || !model || applied === 0) return;
    const key = `${applied}`;
    if (lastAnnounced.current === key) return;
    lastAnnounced.current = key;
    announce(mergeMessage(model, applied, tokens.length) + (applied >= learned ? ' All learned merges applied.' : ''));
  }, [playback.playing, applied, model, learned, tokens.length, announce]);

  const chooseSource = (id: SourceId) => {
    setSource(id);
    lastAnnounced.current = '';
    const sample = SAMPLE_TEXTS.find((s) => s.id === id);
    if (sample) {
      setText(sample.text);
      announce(`${sample.label} loaded. Training.`);
    }
  };

  const reset = () => {
    lastAnnounced.current = '';
    setSource(init.source);
    setText(init.text);
    setTarget(init.merges);
    setK(0);
    announce('Reset to the starting text.');
  };

  const sample = SAMPLE_TEXTS.find((s) => s.id === source);
  const training = task.status === 'running';
  const current = applied > 0 && model ? model.merges[applied - 1] : null;
  let error: string | null = null;
  if (tooLong) error = `The text is longer than ${formatInt(MAX_TEXT_CHARS)} characters; only the first ${formatInt(MAX_TEXT_CHARS)} are used.`;
  if (task.status === 'error') error = `Training failed: ${task.error}`;

  const mergeList = model ? (
    <ol
      className="max-h-48 overflow-auto rounded-lg border border-slate-200 text-sm dark:border-slate-800"
      aria-label="Learned merges, in order"
      tabIndex={0}
    >
      {model.merges.map((m) => {
        const isApplied = m.rank < applied;
        const isCurrent = m.rank === applied - 1;
        return (
          <li
            key={m.rank}
            aria-current={isCurrent ? 'step' : undefined}
            className={`flex justify-between gap-2 px-2 py-0.5 font-mono ${isCurrent ? 'bg-sky-100 font-semibold dark:bg-sky-900/60' : ''} ${
              isApplied ? 'text-slate-900 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <span>
              {m.rank + 1}. {displaySymbol(m.a)} + {displaySymbol(m.b)} → {displaySymbol(m.merged)}
            </span>
            <span className="tabular-nums">×{m.count}</span>
          </li>
        );
      })}
    </ol>
  ) : null;

  const controls = (
    <>
      <SelectField
        label="Training text"
        value={source}
        options={[...SAMPLE_TEXTS.map((s) => ({ value: s.id as SourceId, label: s.label })), ...(full ? [{ value: 'custom' as SourceId, label: 'Your own text' }] : [])]}
        onChange={chooseSource}
      />
      <div className="flex flex-col gap-1">
        <PlaybackControls playback={playback} stepLabel="Next merge" label="Merge playback" disabled={!model || training}>
          {full ? (
            <button
              type="button"
              className="text-sm text-sky-800 underline underline-offset-2 disabled:opacity-50 dark:text-sky-300"
              onClick={() => {
                setK(learned);
                lastAnnounced.current = '';
              }}
              disabled={!model || applied >= learned}
            >
              Apply all
            </button>
          ) : null}
        </PlaybackControls>
        <p className={fieldHint}>
          {training ? `Training… ${formatPercent(task.progress, 0)}` : model ? `${learned} merges learned${model.exhausted ? ' (no pair occurs twice any more)' : ''}.` : ' '}
        </p>
      </div>
      {full ? (
        <>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${uid}-text`} className={fieldLabel}>
              Text to train on and tokenize
            </label>
            <textarea
              id={`${uid}-text`}
              className={`${inputControl} min-h-[6rem] font-mono`}
              value={text}
              onChange={(e) => {
                setSource('custom');
                setText(e.currentTarget.value);
              }}
              aria-describedby={`${uid}-text-hint`}
            />
            <p id={`${uid}-text-hint`} className={fieldHint}>
              Up to {formatInt(MAX_TEXT_CHARS)} characters. Nothing leaves your browser.
            </p>
          </div>
          <ParamSlider label="Merges to learn" value={target} min={1} max={MAX_MERGES} step={1} onChange={setTarget} format={(v) => String(v)} />
          <ParamSlider
            label="Merges applied"
            value={applied}
            min={0}
            max={Math.max(1, learned)}
            step={1}
            onChange={(v) => {
              playback.pause();
              setK(Math.min(learned, v));
            }}
            format={(v) => `${v} of ${learned}`}
            disabled={!model || learned === 0}
          />
        </>
      ) : null}
    </>
  );

  return (
    <DemoFrame
      mode={mode}
      title="Tokenizer playground"
      claim="Byte-pair encoding builds a vocabulary by repeatedly merging the most frequent adjacent pair of symbols."
      onReset={reset}
      announcement={announcement}
      controls={controls}
      error={error}
      summary={
        <Readout
          items={[
            { label: 'Characters', value: counts ? formatInt(counts.characters) : '–' },
            { label: 'Whitespace words', value: counts ? formatInt(counts.whitespace) : '–' },
            { label: `BPE tokens (${applied} merges)`, value: counts ? formatInt(counts.bpe) : '–' },
            ...(full ? [{ label: 'Vocabulary', value: model ? formatInt(model.baseVocab.length + applied) : '–' }] : []),
          ]}
          note={
            <>
              {current ? `Latest merge: ${displaySymbol(current.a)} + ${displaySymbol(current.b)} → ${displaySymbol(current.merged)}. ` : ''}
              “_” marks the end of a word (&lt;/w&gt;); characters exclude whitespace.
              {sample?.source ? (
                <>
                  {' '}
                  Text:{' '}
                  <a className="underline underline-offset-2" href={sample.source.url} rel="noopener noreferrer" target="_blank">
                    {sample.source.title}
                  </a>
                  .
                </>
              ) : null}
            </>
          }
        />
      }
      details={
        model ? (
          <DataTable
            caption="Learned merges"
            columns={[
              { key: 'rank', header: '#', numeric: true, render: (m: BpeModel['merges'][number]) => m.rank + 1 },
              { key: 'pair', header: 'Pair', render: (m: BpeModel['merges'][number]) => `${displaySymbol(m.a)} + ${displaySymbol(m.b)}` },
              { key: 'merged', header: 'New symbol', render: (m: BpeModel['merges'][number]) => displaySymbol(m.merged) },
              { key: 'count', header: 'Count', numeric: true, render: (m: BpeModel['merges'][number]) => m.count },
              { key: 'id', header: 'Token id', numeric: true, render: (m: BpeModel['merges'][number]) => model.baseVocab.length + m.rank },
            ]}
            rows={model.merges}
            rowKey={(m) => String(m.rank)}
            emptyMessage="No pair occurs twice, so nothing was merged."
          />
        ) : undefined
      }
      detailsLabel="Show the merge table"
    >
      {empty ? (
        <p role="status" className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          Type or paste some text to train a tokenizer on.
        </p>
      ) : (
        <div className={`grid gap-3 ${full ? 'md:grid-cols-[minmax(0,1fr)_14rem]' : ''}`}>
          <TokenChips tokens={tokens} maxHeight={full ? stageHeight(mode) : stageHeight(mode) - 60} />
          {full ? mergeList : null}
        </div>
      )}
    </DemoFrame>
  );
}
