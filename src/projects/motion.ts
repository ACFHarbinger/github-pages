import { flushSync } from 'react-dom';

/** Layout motion for the project explorer. Reduced motion never animates. */
export type ProjectMotionMode = 'none' | 'flip' | 'view-transition';

export const PROJECT_MOTION = {
  hoverMs: 180,
  layoutMs: 280,
  easing: 'cubic-bezier(0.2, 0, 0, 1)',
} as const;

export interface ProjectRect {
  left: number;
  top: number;
}

interface ViewTransitionHost {
  startViewTransition?: (update: () => void) => { finished: Promise<void> };
}

export interface FlipTarget {
  getAttribute(name: string): string | null;
  getBoundingClientRect(): { left: number; top: number };
  animate?: (keyframes: Keyframe[], options: KeyframeAnimationOptions) => unknown;
}

/** `view-transition` when the browser can run one; otherwise FLIP; `none` when motion is reduced. */
export function projectMotionMode(reduced: boolean, viewTransitions: boolean): ProjectMotionMode {
  if (reduced) return 'none';
  return viewTransitions ? 'view-transition' : 'flip';
}

export function supportsViewTransitions(): boolean {
  if (typeof document === 'undefined') return false;
  return typeof (document as unknown as ViewTransitionHost).startViewTransition === 'function';
}

/** Runs `update` inside a View Transition when the mode asks for one. */
export function runProjectUpdate(mode: ProjectMotionMode, update: () => void): void {
  if (mode !== 'view-transition' || typeof document === 'undefined') {
    update();
    return;
  }
  const start = (document as unknown as ViewTransitionHost).startViewTransition;
  if (typeof start !== 'function') {
    update();
    return;
  }
  start.call(document, () => {
    flushSync(update);
  });
}

/** Records each `[data-project-id]` box inside `root`. */
export function captureProjectRects(root: ParentNode | null): Map<string, ProjectRect> {
  const rects = new Map<string, ProjectRect>();
  if (!root) return rects;
  root.querySelectorAll('[data-project-id]').forEach((node) => {
    const element = node as unknown as FlipTarget;
    const id = element.getAttribute('data-project-id');
    if (!id) return;
    const box = element.getBoundingClientRect();
    rects.set(id, { left: box.left, top: box.top });
  });
  return rects;
}

/**
 * Plays a FLIP translate on cards that stayed on screen.
 * Returns how many animations started. Reduced motion and a missing Web Animations API play nothing.
 */
export function flipProjectCards(root: ParentNode | null, previous: Map<string, ProjectRect>, reduced: boolean): number {
  if (reduced || !root || previous.size === 0) return 0;
  let played = 0;
  root.querySelectorAll('[data-project-id]').forEach((node) => {
    const element = node as unknown as FlipTarget;
    const id = element.getAttribute('data-project-id');
    if (!id || typeof element.animate !== 'function') return;
    const before = previous.get(id);
    if (!before) return;
    const after = element.getBoundingClientRect();
    const dx = before.left - after.left;
    const dy = before.top - after.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    element.animate(
      [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0px, 0px)' }],
      { duration: PROJECT_MOTION.layoutMs, easing: PROJECT_MOTION.easing },
    );
    played += 1;
  });
  return played;
}
