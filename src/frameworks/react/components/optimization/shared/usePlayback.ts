'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/src/hooks/useReducedMotion';

export interface PlaybackOptions {
  /** Number of recorded steps (indices 0..length-1). */
  length: number;
  /** Delay between automatic steps in ms (default 900). */
  intervalMs?: number;
  /** Starting index (default 0). */
  initialIndex?: number;
  /** Change this (e.g. to the parsed model or seed) to rewind to `initialIndex` and stop. */
  resetKey?: unknown;
  /**
   * Allow Play when the visitor prefers reduced motion (default false: Play is
   * disabled and stepping replaces animation, per the demo contract).
   */
  allowPlayWithReducedMotion?: boolean;
}

export interface Playback {
  index: number;
  length: number;
  playing: boolean;
  /** False when reduced motion forbids autoplay or there is nothing to play. */
  canPlay: boolean;
  reducedMotion: boolean;
  atStart: boolean;
  atEnd: boolean;
  play(): void;
  pause(): void;
  toggle(): void;
  next(): void;
  previous(): void;
  first(): void;
  last(): void;
  /** Jump to an index (clamped); pauses playback. */
  seek(index: number): void;
  /** Rewind to `initialIndex` and pause. */
  reset(): void;
}

const clamp = (value: number, length: number) => Math.max(0, Math.min(Math.max(0, length - 1), Math.floor(value)));

/**
 * Step cursor over a recorded algorithm trace (simplex steps, B&B nodes, DP
 * cells, 2-opt moves...). Manual stepping always works; Play advances on a
 * timer that is cleared on pause, at the end, on reset and on unmount. Under
 * `prefers-reduced-motion`, Play is unavailable unless explicitly allowed.
 *
 * Playing never starts by itself. Announce the step in the live region from
 * the component (it changes at most once per `intervalMs`).
 */
export function usePlayback(options: PlaybackOptions): Playback {
  const { length, intervalMs = 900, initialIndex = 0, resetKey, allowPlayWithReducedMotion = false } = options;
  const reducedMotion = useReducedMotion();
  const [index, setIndex] = useState(() => clamp(initialIndex, length));
  const [playing, setPlaying] = useState(false);
  const timer = useRef<number | null>(null);

  const canPlay = length > 1 && (!reducedMotion || allowPlayWithReducedMotion);

  // Rewind when the trace changes.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setPlaying(false);
    setIndex(clamp(initialIndex, length));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  // Keep the cursor inside the trace if it shrinks.
  useEffect(() => {
    setIndex((i) => clamp(i, length));
  }, [length]);

  // Stop if reduced motion is switched on while playing.
  useEffect(() => {
    if (!canPlay) setPlaying(false);
  }, [canPlay]);

  useEffect(() => {
    if (!playing) return undefined;
    timer.current = window.setInterval(() => {
      setIndex((i) => clamp(i + 1, length));
    }, intervalMs);
    return () => {
      if (timer.current !== null) window.clearInterval(timer.current);
      timer.current = null;
    };
  }, [playing, intervalMs, length]);

  // Stop at the last step.
  useEffect(() => {
    if (playing && index >= length - 1) setPlaying(false);
  }, [playing, index, length]);

  const play = useCallback(() => {
    if (!canPlay) return;
    setIndex((i) => (i >= length - 1 ? 0 : i));
    setPlaying(true);
  }, [canPlay, length]);
  const pause = useCallback(() => setPlaying(false), []);
  const seek = useCallback(
    (target: number) => {
      setPlaying(false);
      setIndex(clamp(target, length));
    },
    [length],
  );

  return {
    index,
    length,
    playing,
    canPlay,
    reducedMotion,
    atStart: index <= 0,
    atEnd: index >= length - 1,
    play,
    pause,
    toggle: () => (playing ? pause() : play()),
    next: () => seek(index + 1),
    previous: () => seek(index - 1),
    first: () => seek(0),
    last: () => seek(length - 1),
    seek,
    reset: () => seek(initialIndex),
  };
}
