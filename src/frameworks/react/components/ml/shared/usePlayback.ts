'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/src/hooks/useReducedMotion';
import { useAnimationLoop } from './useAnimationLoop';

export interface UsePlaybackOptions {
  /**
   * Advance the simulation by `steps` (>= 1). Called from the animation loop
   * while playing, and from Step / reduced-motion Run. Typically
   * `steps => setState(s => advanceN(s, steps))`. Read from a ref, so it may
   * be a new closure every render.
   */
  advance: (steps: number) => void;
  /** When true the simulation has finished: playback stops and Play/Step disable. */
  done?: boolean;
  /** Target steps per second while playing (default 8). */
  stepsPerSecond?: number;
  /** Cap on steps delivered in one frame after a stall (default 20). */
  maxStepsPerFrame?: number;
  /** Steps run by one press of Play when the visitor prefers reduced motion (default 10). */
  reducedMotionSteps?: number;
  /** Notified when playback starts or stops (e.g. to announce "Paused at step 40"). */
  onPlayingChange?: (playing: boolean) => void;
}

export interface PlaybackApi {
  playing: boolean;
  /** True when the visitor prefers reduced motion: no autoplay, Play runs `reducedMotionSteps` at once. */
  reducedMotion: boolean;
  done: boolean;
  reducedMotionSteps: number;
  play(): void;
  pause(): void;
  toggle(): void;
  /** Pause, then advance one step. */
  step(): void;
  /** Pause, then advance `n` steps in one batch. */
  runSteps(n: number): void;
}

/**
 * Play/pause/step controller shared by every iterative demo. Under
 * prefers-reduced-motion it never animates: `play()` runs a batch of steps
 * and returns to paused. Playback stops on `done` and on unmount.
 */
export function usePlayback({
  advance,
  done = false,
  stepsPerSecond = 8,
  maxStepsPerFrame = 20,
  reducedMotionSteps = 10,
  onPlayingChange,
}: UsePlaybackOptions): PlaybackApi {
  const reducedMotion = useReducedMotion();
  const [playing, setPlaying] = useState(false);
  const advanceRef = useRef(advance);
  advanceRef.current = advance;
  const onChangeRef = useRef(onPlayingChange);
  onChangeRef.current = onPlayingChange;
  const carry = useRef(0);
  const playingRef = useRef(false);

  const setPlayingAndNotify = useCallback((next: boolean) => {
    if (playingRef.current === next) return;
    playingRef.current = next;
    setPlaying(next);
    onChangeRef.current?.(next);
  }, []);

  // Stop when finished, or when the visitor switches to reduced motion mid-run.
  useEffect(() => {
    if (playing && (done || reducedMotion)) setPlayingAndNotify(false);
  }, [playing, done, reducedMotion, setPlayingAndNotify]);

  useAnimationLoop(
    ({ dt }) => {
      carry.current += dt * stepsPerSecond;
      const steps = Math.min(maxStepsPerFrame, Math.floor(carry.current));
      if (steps >= 1) {
        carry.current -= steps;
        advanceRef.current(steps);
      }
    },
    { running: playing && !done && !reducedMotion },
  );

  const runSteps = useCallback(
    (n: number) => {
      setPlayingAndNotify(false);
      const steps = Math.max(1, Math.floor(n));
      if (!done) advanceRef.current(steps);
    },
    [done, setPlayingAndNotify],
  );

  const play = useCallback(() => {
    if (done) return;
    if (reducedMotion) {
      runSteps(reducedMotionSteps);
      return;
    }
    carry.current = 0;
    setPlayingAndNotify(true);
  }, [done, reducedMotion, reducedMotionSteps, runSteps, setPlayingAndNotify]);

  const pause = useCallback(() => setPlayingAndNotify(false), [setPlayingAndNotify]);

  return {
    playing: playing && !done && !reducedMotion,
    reducedMotion,
    done,
    reducedMotionSteps,
    play,
    pause,
    toggle: () => (playingRef.current ? pause() : play()),
    step: () => runSteps(1),
    runSteps,
  };
}
