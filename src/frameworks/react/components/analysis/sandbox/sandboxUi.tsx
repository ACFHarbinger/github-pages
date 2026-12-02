'use client';

import React, { useEffect, useState } from 'react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

/** Small labelled controls shared by the sandbox views (native elements, keyboard + mobile friendly). */

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500';

export function Button({ className = '', variant = 'secondary', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' }) {
  const look =
    variant === 'primary'
      ? 'border-sky-700 bg-sky-700 text-white hover:bg-sky-800 dark:border-sky-500 dark:bg-sky-600 dark:hover:bg-sky-500'
      : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800';
  return (
    <button
      type="button"
      className={`min-h-[36px] rounded-md border px-3 py-1 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${look} ${FOCUS} ${className}`}
      {...props}
    />
  );
}

export interface NumberFieldProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

/**
 * Labelled number input. Typing edits a free draft (so "15" can be typed even
 * when min is 2); the value is clamped and committed on blur or Enter, and an
 * empty or invalid draft reverts to the current value.
 */
export function NumberField({ id, label, value, min, max, step = 1, onChange, disabled }: NumberFieldProps) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const v = Number(draft);
    if (draft.trim() === '' || !Number.isFinite(v)) {
      setDraft(String(value));
      return;
    }
    const next = Math.min(max, Math.max(min, Math.round(v / step) * step));
    setDraft(String(next));
    if (next !== value) onChange(next);
  };
  return (
    <label htmlFor={id} className="flex flex-col gap-1 text-xs font-medium text-slate-700 dark:text-slate-300">
      {label}
      <input
        id={id}
        type="number"
        inputMode="numeric"
        value={draft}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
        }}
        className={`min-h-[36px] w-24 rounded-md border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 ${FOCUS}`}
      />
    </label>
  );
}

export function Checkbox({ label, checked, onChange, disabled }: { label: ReactNode; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }) {
  return (
    <label className="flex min-h-[36px] items-center gap-2 text-sm text-slate-800 dark:text-slate-200">
      <input type="checkbox" className="h-4 w-4" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export interface ChecklistProps {
  legend: string;
  options: ReadonlyArray<string>;
  selected: ReadonlyArray<string>;
  onChange: (selected: string[]) => void;
  /** Options shown but not selectable (e.g. the regression target). */
  disabledOptions?: ReadonlyArray<string>;
}

/** Fieldset of checkboxes that keeps the option order in its output. */
export function Checklist({ legend, options, selected, onChange, disabledOptions = [] }: ChecklistProps) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-xs font-medium text-slate-700 dark:text-slate-300">{legend}</legend>
      <div className="flex flex-wrap gap-x-4">
        {options.map((o) => {
          const disabled = disabledOptions.includes(o);
          return (
            <Checkbox
              key={o}
              label={o}
              disabled={disabled}
              checked={!disabled && selected.includes(o)}
              onChange={(on) => onChange(options.filter((x) => (x === o ? on : selected.includes(x) && !disabledOptions.includes(x))))}
            />
          );
        })}
      </div>
    </fieldset>
  );
}

/** Plain empty-state message for a view that cannot run on the current table. */
export function EmptyView({ children }: { children: ReactNode }) {
  return (
    <p role="note" className="rounded-md border border-dashed border-slate-300 px-3 py-6 text-center text-sm text-slate-600 dark:border-slate-600 dark:text-slate-400">
      {children}
    </p>
  );
}
