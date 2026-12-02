'use client';

import React, { type ReactNode } from 'react';
import { FastForward, Pause, Play, RotateCcw, StepForward } from 'lucide-react';
import type { PlaybackApi } from './usePlayback';
import { primaryButton, secondaryButton } from './styles';

export interface PlaybackControlsProps {
  /** From `usePlayback`. */
  playback: PlaybackApi;
  /** Adds a Reset button (omit if `DemoFrame` already shows one). */
  onReset?: () => void;
  /** Text for the single-step button, e.g. "Next merge". */
  stepLabel?: string;
  /** Group label for screen readers. */
  label?: string;
  disabled?: boolean;
  /** Extra buttons placed after the built-in ones. */
  children?: ReactNode;
}

/**
 * Play / Pause, Step and optional Reset. Under prefers-reduced-motion there
 * is no autoplay: the Play button becomes "Run N steps" and advances in one
 * batch. Play and Step disable when the simulation is done.
 */
export default function PlaybackControls({
  playback,
  onReset,
  stepLabel = 'Step',
  label = 'Playback',
  disabled = false,
  children,
}: PlaybackControlsProps) {
  const { playing, reducedMotion, done, reducedMotionSteps } = playback;
  const blocked = disabled || done;

  let main: ReactNode;
  if (reducedMotion) {
    main = (
      <button type="button" className={primaryButton} onClick={playback.play} disabled={blocked}>
        <FastForward aria-hidden="true" size={15} />
        Run {reducedMotionSteps} steps
      </button>
    );
  } else {
    main = (
      <button type="button" className={primaryButton} onClick={playback.toggle} disabled={blocked && !playing}>
        {playing ? <Pause aria-hidden="true" size={15} /> : <Play aria-hidden="true" size={15} />}
        {playing ? 'Pause' : 'Play'}
      </button>
    );
  }

  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      {main}
      <button type="button" className={secondaryButton} onClick={playback.step} disabled={blocked}>
        <StepForward aria-hidden="true" size={15} />
        {stepLabel}
      </button>
      {onReset ? (
        <button type="button" className={secondaryButton} onClick={onReset} disabled={disabled}>
          <RotateCcw aria-hidden="true" size={15} />
          Reset
        </button>
      ) : null}
      {children}
    </div>
  );
}
