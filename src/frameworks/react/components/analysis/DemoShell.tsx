import React from 'react';
import type { ReactNode } from 'react';

export interface DemoShellProps {
  /** Visible heading (the demo's name). */
  title: string;
  /** One-sentence claim / visitor question. */
  claim: ReactNode;
  mode: 'embed' | 'full';
  /** Controls row (filters, selects, buttons), placed above the content. */
  controls?: ReactNode;
  /**
   * Text announced politely after a user step (selection changed, file
   * loaded, …). Update it per user action, never per frame.
   */
  status?: string;
  /** Optional notice above the content (e.g. a draft / synthetic-data banner). */
  notice?: ReactNode;
  /** Source / provenance line under the content. */
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Common chrome for lane-6 demos (DemoProps contract): heading, claim,
 * controls row, polite status region and footer. `embed` mode caps the
 * content height (~480px) and scrolls; `full` mode lets it grow.
 */
export function DemoShell({ title, claim, mode, controls, status, notice, footer, children, className = '' }: DemoShellProps) {
  const Heading = mode === 'full' ? 'h2' : 'h3';
  return (
    <section className={`flex min-w-0 flex-col gap-3 ${className}`} aria-label={title} data-demo-mode={mode}>
      <header className="flex flex-col gap-1">
        <Heading className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</Heading>
        <p className="text-sm text-slate-600 dark:text-slate-400">{claim}</p>
      </header>
      {notice}
      {controls ? <div className="flex flex-wrap items-end gap-3">{controls}</div> : null}
      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {status ?? ''}
      </p>
      <div className={mode === 'embed' ? 'max-h-[480px] overflow-y-auto overscroll-contain pr-1' : ''}>{children}</div>
      {footer ? <footer className="text-xs text-slate-600 dark:text-slate-400">{footer}</footer> : null}
    </section>
  );
}

export interface NoticeProps {
  tone: 'draft' | 'synthetic' | 'info' | 'error';
  children: ReactNode;
}

const TONE: Record<NoticeProps['tone'], { label: string; cls: string }> = {
  draft: { label: 'Draft', cls: 'border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-500/60 dark:bg-amber-950/40 dark:text-amber-100' },
  synthetic: { label: 'Synthetic data', cls: 'border-slate-300 bg-slate-50 text-slate-800 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200' },
  info: { label: 'Note', cls: 'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-600/60 dark:bg-sky-950/40 dark:text-sky-100' },
  error: { label: 'Error', cls: 'border-red-400 bg-red-50 text-red-900 dark:border-red-500/60 dark:bg-red-950/40 dark:text-red-100' },
};

/** Labelled banner: the tone is spelled out in text, never color alone. */
export function Notice({ tone, children }: NoticeProps) {
  const t = TONE[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'note'} className={`rounded-md border px-3 py-2 text-sm ${t.cls}`}>
      <strong className="mr-1 font-semibold">{t.label}:</strong>
      {children}
    </div>
  );
}

export interface SelectFieldProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
  id: string;
}

/** Labelled native select (keyboard + mobile friendly). */
export function SelectField<T extends string>({ label, value, options, onChange, id }: SelectFieldProps<T>) {
  return (
    <label htmlFor={id} className="flex min-w-0 max-w-full flex-col gap-1 text-xs font-medium text-slate-700 dark:text-slate-300">
      {label}
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="min-h-[36px] w-full max-w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
