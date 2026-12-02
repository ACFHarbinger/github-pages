'use client';

import React, { useId, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import type { DemoProps } from '@/src/demos/types';
import { secondaryButton } from './styles';

export interface DemoFrameProps {
  mode: DemoProps['mode'];
  /** Visible heading. */
  title: string;
  /** One sentence: the question the demo answers or the claim it shows. */
  claim: ReactNode;
  /** Heading level; defaults to 2 in `full` mode (under the page h1) and 3 in `embed` mode (inside an article). */
  headingLevel?: 2 | 3 | 4;
  /** The plot area: SVG, canvas or a fallback. */
  children: ReactNode;
  /** Controls (sliders, selects, PlaybackControls). Rendered in a labelled group. */
  controls?: ReactNode;
  /** Visible text summary of the current state (e.g. a `Readout`). Not a live region: it may change every frame. */
  summary?: ReactNode;
  /** Message for the polite live region. Update it per user step, never per frame (see `useAnnouncement`). */
  announcement?: string;
  /** Shows a Reset button in the header when set. */
  onReset?: () => void;
  resetLabel?: string;
  /** Optional table view or extra detail, behind a disclosure. */
  details?: ReactNode;
  detailsLabel?: string;
  /** Error text shown with role="alert"; the rest of the demo stays usable. */
  error?: string | null;
  className?: string;
}

/**
 * Shell shared by every ML demo: heading + claim, plot area, controls, a
 * visible summary, a polite live region and Reset. In `full` mode the
 * controls sit beside the plot on wide screens; in `embed` mode everything
 * stacks and stays compact.
 */
export default function DemoFrame({
  mode,
  title,
  claim,
  headingLevel,
  children,
  controls,
  summary,
  announcement = '',
  onReset,
  resetLabel = 'Reset',
  details,
  detailsLabel = 'Show the data as a table',
  error,
  className = '',
}: DemoFrameProps) {
  const uid = useId();
  const titleId = `${uid}-title`;
  const claimId = `${uid}-claim`;
  const level = headingLevel ?? (mode === 'full' ? 2 : 3);
  const Heading = `h${level}` as 'h2' | 'h3' | 'h4';
  const full = mode === 'full';

  return (
    <section
      aria-labelledby={titleId}
      aria-describedby={claimId}
      data-ml-demo=""
      data-mode={mode}
      className={`rounded-2xl border border-slate-200 bg-white/90 text-slate-800 shadow-sm dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-200 ${
        full ? 'p-4 sm:p-6' : 'p-3 sm:p-4'
      } ${className}`}
    >
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <Heading
            id={titleId}
            className={`font-semibold tracking-tight text-slate-900 dark:text-slate-50 ${full ? 'text-xl' : 'text-base'}`}
          >
            {title}
          </Heading>
          <p id={claimId} className={`mt-1 max-w-prose text-slate-600 dark:text-slate-400 ${full ? 'text-sm sm:text-base' : 'text-sm'}`}>
            {claim}
          </p>
        </div>
        {onReset ? (
          <button type="button" className={secondaryButton} onClick={onReset}>
            <RotateCcw aria-hidden="true" size={15} />
            {resetLabel}
          </button>
        ) : null}
      </header>

      <div className={`mt-3 grid gap-4 ${full && controls ? 'lg:grid-cols-[minmax(0,1fr)_17rem]' : ''}`}>
        <div data-ml-stage="" className="min-w-0">
          {children}
        </div>
        {controls ? (
          <div
            role="group"
            aria-label={`${title} controls`}
            className={full ? 'flex flex-col gap-4' : 'grid grid-cols-1 gap-3 sm:grid-cols-2'}
          >
            {controls}
          </div>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200">
          {error}
        </p>
      ) : null}

      {summary ? <div className="mt-3 text-sm">{summary}</div> : null}

      <p className="sr-only" aria-live="polite" aria-atomic="true" data-ml-live="">
        {announcement}
      </p>

      {details ? (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-medium text-sky-800 dark:text-sky-300">{detailsLabel}</summary>
          <div className="mt-2">{details}</div>
        </details>
      ) : null}
    </section>
  );
}
