'use client';

import React from 'react';
import type { KeyboardEvent } from 'react';
import type { Playback } from './usePlayback';
import { buttonClass, primaryButtonClass } from './ui';

export interface PlaybackControlsProps {
  playback: Playback;
  /** Noun for the step counter: "Step 3 of 7" / "Pivot 3 of 7". */
  stepNoun?: string;
  /** Hide First/Last buttons (narrow embeds). */
  compact?: boolean;
  /** Accessible name of the group. */
  label?: string;
}

/**
 * First / Back / Play-Pause / Next / Last buttons with a step counter.
 * Arrow keys (Left/Right), Home and End also work while focus is inside the
 * group. Under reduced motion the Play button is disabled with a hint.
 */
export default function PlaybackControls({ playback, stepNoun = 'Step', compact = false, label = 'Step through the algorithm' }: PlaybackControlsProps) {
  const p = playback;
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowRight') p.next();
    else if (event.key === 'ArrowLeft') p.previous();
    else if (event.key === 'Home') p.first();
    else if (event.key === 'End') p.last();
    else return;
    event.preventDefault();
  };
  const total = Math.max(1, p.length);
  // Step buttons use aria-disabled (not disabled) so keyboard focus is never lost at either end.

  return (
    <div role="group" aria-label={label} onKeyDown={onKeyDown} className="flex flex-wrap items-center gap-1.5">
      {compact ? null : (
        <button type="button" className={buttonClass} onClick={p.atStart ? undefined : p.first} aria-disabled={p.atStart} aria-label="First step">
          <span aria-hidden="true">⏮</span>
        </button>
      )}
      <button type="button" className={buttonClass} onClick={p.atStart ? undefined : p.previous} aria-disabled={p.atStart}>
        Back
      </button>
      <button
        type="button"
        className={primaryButtonClass}
        onClick={p.toggle}
        disabled={!p.canPlay}
        aria-pressed={p.playing}
        title={p.reducedMotion && !p.canPlay ? 'Autoplay is off because your system asks for reduced motion; use Next.' : undefined}
      >
        {p.playing ? 'Pause' : 'Play'}
      </button>
      <button type="button" className={buttonClass} onClick={p.atEnd ? undefined : p.next} aria-disabled={p.atEnd}>
        Next
      </button>
      {compact ? null : (
        <button type="button" className={buttonClass} onClick={p.atEnd ? undefined : p.last} aria-disabled={p.atEnd} aria-label="Last step">
          <span aria-hidden="true">⏭</span>
        </button>
      )}
      <span className="ml-1 text-xs tabular-nums text-slate-600 dark:text-slate-300">
        {stepNoun} {Math.min(p.index + 1, total)} of {total}
      </span>
      {p.reducedMotion && !p.canPlay && p.length > 1 ? (
        <span className="w-full text-xs text-slate-500 dark:text-slate-400">Reduced motion is on: step with Next or the arrow keys.</span>
      ) : null}
    </div>
  );
}
