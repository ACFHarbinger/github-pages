'use client';

import React, { useId } from 'react';
import type { LpPreset } from '@/src/simulations/optimization/lp/presets';
import type { LpTextState } from './useLpModel';
import { labelClass, selectClass } from './ui';

export interface LpEditorProps {
  value: string;
  onChange(text: string): void;
  /** Parse state for `value` (from `useLpModel().state`). */
  state: LpTextState;
  label?: string;
  rows?: number;
  /** Optional preset menu shown above the textarea. */
  presets?: readonly LpPreset[];
  /** Selected preset id ('' when the text was edited by hand). */
  presetId?: string;
  onPresetChange?(preset: LpPreset): void;
  /** Extra help under the textarea. */
  help?: string;
}

const DEFAULT_HELP = 'One line each: objective ("max 3x + 2y"), constraints ("x + 3y <= 6"), then "x, y >= 0". Optional: "int x", "free y".';

/**
 * Textarea for LP models with a preset menu, inline line/column errors and
 * warnings. Errors are linked with `aria-describedby` and flagged with
 * `aria-invalid`; the error list is a polite live region so typing does not
 * shout (it only changes when the parse result changes).
 */
export default function LpEditor({ value, onChange, state, label = 'Model', rows = 6, presets, presetId, onPresetChange, help = DEFAULT_HELP }: LpEditorProps) {
  const uid = useId();
  const textId = `${uid}-text`;
  const helpId = `${uid}-help`;
  const issuesId = `${uid}-issues`;
  const presetSelectId = `${uid}-preset`;
  const issues = [...state.errors.map((e) => ({ ...e, kind: 'error' as const })), ...state.warnings.map((w) => ({ ...w, kind: 'warning' as const }))];

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {presets && presets.length && onPresetChange ? (
        <div className={labelClass}>
          <label htmlFor={presetSelectId}>Example</label>
          <select
            id={presetSelectId}
            className={selectClass}
            value={presetId ?? ''}
            onChange={(event) => {
              const preset = presets.find((p) => p.id === event.target.value);
              if (preset) onPresetChange(preset);
            }}
          >
            {presetId ? null : <option value="">Custom model</option>}
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div className={labelClass}>
        <label htmlFor={textId}>{label}</label>
        <textarea
          id={textId}
          value={value}
          rows={rows}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-invalid={!state.ok}
          aria-describedby={`${helpId} ${issuesId}`}
          onChange={(event) => onChange(event.target.value)}
          className={[
            'w-full resize-y rounded-md border bg-white px-2 py-1.5 font-mono text-sm leading-relaxed text-slate-900 dark:bg-slate-950 dark:text-slate-100',
            'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400',
            state.ok ? 'border-slate-300 dark:border-slate-600' : 'border-red-500 dark:border-red-400',
          ].join(' ')}
        />
      </div>
      <p id={helpId} className="text-xs text-slate-500 dark:text-slate-400">
        {help}
      </p>
      <div id={issuesId} aria-live="polite">
        {issues.length ? (
          <ul className="flex flex-col gap-0.5 text-xs">
            {issues.map((issue, i) => (
              <li
                key={`${issue.kind}-${issue.line}-${issue.column}-${i}`}
                className={issue.kind === 'error' ? 'text-red-700 dark:text-red-300' : 'text-amber-800 dark:text-amber-300'}
              >
                <span className="font-semibold">{issue.kind === 'error' ? 'Error' : 'Note'}</span>, line {issue.line}, column {issue.column}: {issue.message}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
