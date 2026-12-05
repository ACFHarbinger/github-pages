'use client';

import React, { useId } from 'react';
import type { ReactNode } from 'react';
import type { DemoProps } from '@/src/demos/types';
import styles from './orTheme.module.css';
import { buttonClass } from './ui';

export interface DemoFrameProps {
  /** Visible heading. */
  title: string;
  /** One-sentence claim / visitor question, shown under the heading. */
  claim: string;
  mode: DemoProps['mode'];
  /** Controls row (buttons, selects, editor toggles). Rendered as a labelled group. */
  controls?: ReactNode;
  /** The picture (usually a `<Plot2D>`). */
  plot: ReactNode;
  /** Visible text/table summary of the current state (the non-visual equivalent of `plot`). */
  summary: ReactNode;
  /**
   * Short sentence for screen readers, announced politely. Update it once per
   * user step (pivot, node, move), never per animation frame.
   */
  announcement?: string;
  /** Called by the Reset button; omit to hide the button. */
  onReset?: () => void;
  resetLabel?: string;
  /** Error message shown in an alert above the plot (e.g. "Model needs two variables"). */
  error?: string | null;
  /** Optional extra panel below plot + summary (tableau, DP table, editor, ...). */
  details?: ReactNode;
  /** Small print: notes, sources, licence. */
  footer?: ReactNode;
  /** Heading level; defaults to 2 in `full` mode and 3 in `embed` mode. */
  headingLevel?: 2 | 3;
  /** Optional extra class on the root element. */
  className?: string;
  /** `data-demo` attribute, handy for tests and screenshots. */
  demoId?: string;
}

/**
 * Standard layout for the optimization demos: heading + claim, controls,
 * plot beside a text summary (stacked on narrow screens and in embeds), a
 * polite live region, Reset, and the shared colour roles (`orTheme.module.css`).
 */
export default function DemoFrame({
  title,
  claim,
  mode,
  controls,
  plot,
  summary,
  announcement,
  onReset,
  resetLabel = 'Reset',
  error,
  details,
  footer,
  headingLevel,
  className,
  demoId,
}: DemoFrameProps) {
  const uid = useId();
  const headingId = `${uid}-title`;
  const claimId = `${uid}-claim`;
  const Heading = (headingLevel ?? (mode === 'full' ? 2 : 3)) === 2 ? 'h2' : 'h3';
  const embed = mode === 'embed';

  return (
    <section
      aria-labelledby={headingId}
      aria-describedby={claimId}
      data-demo={demoId}
      data-mode={mode}
      className={[
        styles.root,
        'flex w-full min-w-0 flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 text-slate-900 sm:p-4 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100',
        className ?? '',
      ].join(' ')}
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <Heading id={headingId} className={embed ? 'text-base font-semibold' : 'text-xl font-semibold'}>
            {title}
          </Heading>
          <p id={claimId} className="mt-0.5 max-w-[70ch] text-sm text-slate-600 dark:text-slate-300">
            {claim}
          </p>
        </div>
        {onReset ? (
          <button type="button" className={buttonClass} onClick={onReset}>
            {resetLabel}
          </button>
        ) : null}
      </header>

      {controls ? (
        <div role="group" aria-label={`${title} controls`} className="flex flex-wrap items-end gap-2">
          {controls}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      ) : null}

      <div className={embed ? 'flex flex-col gap-3' : 'grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]'}>
        <div className={['min-w-0', styles.plot, embed ? 'max-h-[300px] [&>svg]:max-h-[300px]' : ''].join(' ')}>{plot}</div>
        <div
          aria-label={`${title} summary`}
          role="region"
          className={['min-w-0 text-sm', embed ? 'max-h-[160px] overflow-auto' : ''].join(' ')}
        >
          {summary}
        </div>
      </div>

      {details ? <div className="min-w-0 overflow-x-auto">{details}</div> : null}

      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement ?? ''}
      </p>

      {footer ? <footer className="text-xs text-slate-500 dark:text-slate-400">{footer}</footer> : null}
    </section>
  );
}
