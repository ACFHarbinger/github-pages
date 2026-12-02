'use client';

import { useEffect, useRef } from 'react';

export interface FrameInfo {
  /** Seconds since the previous frame, capped at `maxDt` (no huge jumps after a stall). */
  dt: number;
  /** Seconds of running time since the loop (re)started, excluding hidden time. */
  elapsed: number;
  /** Frames delivered since the loop (re)started. */
  frame: number;
}

export interface AnimationLoopOptions {
  /** Loop only while true. Toggling false cancels the pending frame immediately. */
  running: boolean;
  /** Largest `dt` reported, in seconds (default 0.1). */
  maxDt?: number;
}

/**
 * requestAnimationFrame loop with teardown. The callback is read from a ref,
 * so it may change every render without restarting the loop. The loop
 * pauses while the document is hidden and resumes without a time jump.
 * It never starts on its own: callers decide `running` (and must keep it
 * false under prefers-reduced-motion; see `usePlayback`).
 */
export function useAnimationLoop(onFrame: (info: FrameInfo) => void, { running, maxDt = 0.1 }: AnimationLoopOptions): void {
  const callback = useRef(onFrame);
  callback.current = onFrame;

  useEffect(() => {
    if (!running || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return undefined;
    let handle: number | null = null;
    let last: number | null = null;
    let elapsed = 0;
    let frame = 0;

    const tick = (now: number) => {
      handle = null;
      const dt = last === null ? 0 : Math.min(maxDt, Math.max(0, (now - last) / 1000));
      last = now;
      elapsed += dt;
      frame += 1;
      callback.current({ dt, elapsed, frame });
      if (handle === null && !document.hidden) handle = window.requestAnimationFrame(tick);
    };

    const start = () => {
      if (handle === null) {
        last = null;
        handle = window.requestAnimationFrame(tick);
      }
    };
    const stop = () => {
      if (handle !== null) window.cancelAnimationFrame(handle);
      handle = null;
    };
    const onVisibility = () => (document.hidden ? stop() : start());

    if (!document.hidden) start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [running, maxDt]);
}
