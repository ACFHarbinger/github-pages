'use client';

/**
 * HEAVY MODULE (imports @react-three/fiber and, through it, three.js).
 * Import it only from code that is itself loaded lazily: a demo module
 * registered with a dynamic `import()`, or a `next/dynamic(..., { ssr: false })`
 * target. Never import it from the home page or from a light module.
 */

import { Canvas } from '@react-three/fiber';
import type { RootState } from '@react-three/fiber';
import { Box, List, Pause, Play, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ComponentProps, CSSProperties, KeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import {
  createOrbit,
  describeOrbit,
  dragToOrbitAction,
  keyToOrbitAction,
  orbitReducer,
  orbitToPosition,
  resolveLimits,
} from '../../../../../simulations/three/orbit';
import type { OrbitAction, OrbitLimits, OrbitState } from '../../../../../simulations/three/orbit';
import { CameraRig } from './CameraRig';
import { scenePalette } from './palette';
import { SceneErrorBoundary } from './SceneErrorBoundary';
import { SceneRuntimeContext } from './SceneRuntime';
import type { SceneRuntime } from './SceneRuntime';
import {
  SCENE_HEIGHT_CLASS,
  sceneButtonClass,
  sceneCompactButtonClass,
  sceneCompactLabelClass,
  sceneHintClass,
  scenePanelClass,
  sceneToggleClass,
  sceneToolbarClass,
} from './sceneUi';
import { useCapability } from './useCapability';
import { useInView } from './useInView';
import { useIsDarkMode } from './useIsDarkMode';

export type SceneFailure = 'error' | 'context-lost';
export type SceneState = 'pending' | 'scene' | 'list' | 'unsupported' | SceneFailure;

export interface SceneShellProps {
  /** Accessible name of the 3D viewport, e.g. "Research map, 3D view". */
  label: string;
  /** One or two sentences on what the scene shows (screen-reader description). */
  description: string;
  /**
   * Text summary of the current state, rendered in an `aria-live="polite"`
   * region. Change it per user step (selection, preset, step button), never
   * per frame. Keep it to one to three sentences.
   */
  summary: ReactNode;
  /**
   * Static/2D equivalent (list, table, SVG). Shown when WebGL 2 is missing,
   * after an error or context loss, and when the visitor picks the text view.
   */
  fallback: ReactNode;
  /** react-three-fiber scene contents (meshes, lights). Rendered inside `<Canvas>`. */
  children: ReactNode;
  /** `embed` (article, compact) or `full` (`/lab/<id>`). Sets the viewport height. */
  mode?: 'embed' | 'full';
  /** Explicit viewport height (CSS length or px); overrides `mode`. */
  height?: number | string;
  /** Starting camera orbit. Read once on mount. `R` and Reset return here. */
  initialOrbit?: Partial<OrbitState>;
  /** Zoom/tilt limits and key step sizes. Read once on mount. */
  orbitLimits?: Partial<OrbitLimits>;
  /** Auto-rotation speed in rad/s while playing (0 = none). Never runs under reduced motion unless the visitor presses Play. */
  autoRotate?: number;
  /** Set when the scene animates by itself (for example `useFrame` trajectories). Shows the Pause button. */
  animated?: boolean;
  /** Controlled pause state (optional). Uncontrolled shells start paused under reduced motion. */
  paused?: boolean;
  onPausedChange?: (paused: boolean) => void;
  /** Extra work for Reset (clear selection, rewind). The camera reset is built in. */
  onReset?: () => void;
  /** Demo-specific keys. Return `true` when handled (the shell then calls preventDefault). Runs before the orbit keys. */
  onKeyCommand?: (event: KeyboardEvent<HTMLDivElement>) => boolean;
  /** Extra sentence for the key help, e.g. "N and P step through nodes." */
  keyHelp?: string;
  /** Extra controls appended to the toolbar (use `sceneButtonClass`). */
  toolbar?: ReactNode;
  /**
   * Demo settings to tuck behind a collapsed "Settings" toolbar toggle
   * (`aria-expanded`). Demos pass this in `embed` mode so the embed stays
   * compact, and render their settings inline in `full` mode.
   */
  settings?: ReactNode;
  /** Accessible label of the settings toggle (default "Settings"). */
  settingsLabel?: string;
  /** Label for the button that switches to the fallback (default "Text view"). */
  fallbackToggleLabel?: string;
  /** Camera options for the default perspective camera. Read once on mount. */
  camera?: { fov?: number; near?: number; far?: number };
  /** Clicks that hit no object (r3f `onPointerMissed`). */
  onPointerMissed?: (event: MouseEvent) => void;
  className?: string;
}

const NOOP = () => {};

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

type ManagedCanvasProps = ComponentProps<typeof Canvas> & {
  onReady: (state: RootState) => void;
  onContextLost: () => void;
};

/** `<Canvas>` that reports creation and WebGL context loss, and removes its listener on unmount. */
function ManagedCanvas({ onReady, onContextLost, ...canvasProps }: ManagedCanvasProps) {
  const cleanupRef = useRef<(() => void) | null>(null);
  const callbacks = useRef({ onReady, onContextLost });
  callbacks.current = { onReady, onContextLost };

  useEffect(
    () => () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    },
    [],
  );

  const handleCreated = useCallback((state: RootState) => {
    cleanupRef.current?.();
    const element = state.gl.domElement;
    const handleLost = (event: Event) => {
      event.preventDefault();
      callbacks.current.onContextLost();
    };
    element.addEventListener('webglcontextlost', handleLost, false);
    cleanupRef.current = () => element.removeEventListener('webglcontextlost', handleLost, false);
    callbacks.current.onReady(state);
  }, []);

  return <Canvas {...canvasProps} onCreated={handleCreated} />;
}

/**
 * Accessible, capability-aware host for one react-three-fiber scene.
 *
 * - Probes WebGL 2 and reduced motion (`useCapability`); renders `fallback` when 3D can't run.
 * - Creates the WebGL context only once the viewport is near the screen, and
 *   stops rendering off-screen (`frameloop="never"`), when idle (`"demand"`)
 *   and when paused. `"always"` only while something actually moves.
 * - Clamps DPR to [1, 1.75] (or [1, 1] on the reduced tier).
 * - Keyboard: arrows rotate, + and - zoom, R resets (on the focused viewport).
 *   Pointer: drag to rotate (horizontal only for touch, so pages still scroll),
 *   Ctrl/Cmd + wheel or trackpad pinch to zoom.
 * - Reset and Pause buttons, a "Text view" toggle, a loading state, and an
 *   `aria-live` summary.
 * - Error boundary and `webglcontextlost` handling swap in the fallback with a retry button.
 * - On unmount, react-three-fiber disposes the renderer and scene; the shell
 *   removes its own listeners and observers.
 */
export function SceneShell({
  label,
  description,
  summary,
  fallback,
  children,
  mode = 'embed',
  height,
  initialOrbit,
  orbitLimits,
  autoRotate = 0,
  animated = false,
  paused: pausedProp,
  onPausedChange,
  onReset,
  onKeyCommand,
  keyHelp,
  toolbar,
  settings,
  settingsLabel = 'Settings',
  fallbackToggleLabel = 'Text view',
  camera,
  onPointerMissed,
  className,
}: SceneShellProps) {
  const capability = useCapability();
  const dark = useIsDarkMode();
  const palette = scenePalette(dark);
  const baseId = useId();
  const descriptionId = `${baseId}-description`;
  const keysId = `${baseId}-keys`;
  const settingsId = `${baseId}-settings`;
  const compact = mode === 'embed' && height === undefined;
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [limits] = useState(() => resolveLimits(orbitLimits));
  const [initial] = useState(() => createOrbit(initialOrbit, orbitLimits));
  const orbitRef = useRef<OrbitState>(createOrbit(initialOrbit, orbitLimits));
  const holdRef = useRef(false);
  const invalidateRef = useRef<() => void>(NOOP);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const onResetRef = useRef(onReset);
  onResetRef.current = onReset;

  const [viewMode, setViewMode] = useState<'scene' | 'list'>('scene');
  const [failure, setFailure] = useState<SceneFailure | null>(null);
  const [ready, setReady] = useState(false);
  const [canvasKey, setCanvasKey] = useState(0);
  const [activated, setActivated] = useState(false);
  const [viewportEl, setViewportEl] = useState<HTMLDivElement | null>(null);
  const [inViewRef, inView] = useInView<HTMLDivElement>({ rootMargin: '200px' });

  // Pause: uncontrolled shells follow prefers-reduced-motion until the visitor chooses.
  const [internalPaused, setInternalPaused] = useState(true);
  const userChosePause = useRef(false);
  useEffect(() => {
    if (capability.status === 'ready' && !userChosePause.current) setInternalPaused(capability.reducedMotion);
  }, [capability.status, capability.reducedMotion]);
  const paused = pausedProp ?? internalPaused;
  const setPaused = useCallback(
    (next: boolean) => {
      userChosePause.current = true;
      if (pausedProp === undefined) setInternalPaused(next);
      onPausedChange?.(next);
    },
    [pausedProp, onPausedChange],
  );

  useEffect(() => {
    if (inView) setActivated(true);
  }, [inView]);

  const sceneVisible = capability.status === 'ready' && capability.webgl2 && viewMode === 'scene' && failure === null;
  const hasMotion = autoRotate !== 0 || animated;
  const playing = hasMotion && !paused && sceneVisible && inView;
  const frameloop: 'always' | 'demand' | 'never' = !inView ? 'never' : playing ? 'always' : 'demand';

  let state: SceneState;
  if (capability.status === 'pending') state = 'pending';
  else if (!capability.webgl2) state = 'unsupported';
  else if (failure) state = failure;
  else state = viewMode;

  const dispatchOrbit = useCallback(
    (action: OrbitAction) => {
      orbitRef.current = orbitReducer(orbitRef.current, action, initial, limits);
      if (viewportRef.current) viewportRef.current.dataset.orbit = describeOrbit(orbitRef.current);
      invalidateRef.current();
    },
    [initial, limits],
  );

  const reset = useCallback(() => {
    dispatchOrbit({ type: 'reset' });
    onResetRef.current?.();
  }, [dispatchOrbit]);

  const setViewportNode = useCallback(
    (node: HTMLDivElement | null) => {
      viewportRef.current = node;
      if (node) node.dataset.orbit = describeOrbit(orbitRef.current);
      inViewRef(node);
      setViewportEl(node);
    },
    [inViewRef],
  );

  // Ctrl/Cmd + wheel (and trackpad pinch, which arrives as ctrl+wheel) zooms; plain wheel scrolls the page.
  useEffect(() => {
    if (!viewportEl) return;
    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const exponent = Math.max(-0.3, Math.min(0.3, event.deltaY * 0.002));
      dispatchOrbit({ type: 'zoom', factor: Math.exp(exponent) });
    };
    viewportEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => viewportEl.removeEventListener('wheel', handleWheel);
  }, [viewportEl, dispatchOrbit]);

  useEffect(
    () => () => {
      dragCleanupRef.current?.();
      invalidateRef.current = NOOP;
    },
    [],
  );

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !event.isPrimary) return;
    dragCleanupRef.current?.();
    const pointerId = event.pointerId;
    const horizontalOnly = event.pointerType === 'touch';
    const width = event.currentTarget.clientWidth;
    let lastX = event.clientX;
    let lastY = event.clientY;
    const handleMove = (move: PointerEvent) => {
      if (move.pointerId !== pointerId) return;
      const dx = move.clientX - lastX;
      const dy = horizontalOnly ? 0 : move.clientY - lastY;
      lastX = move.clientX;
      lastY = move.clientY;
      if (dx === 0 && dy === 0) return;
      holdRef.current = true;
      dispatchOrbit(dragToOrbitAction(dx, dy, width));
    };
    const cleanup = () => {
      holdRef.current = false;
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleEnd);
      window.removeEventListener('pointercancel', handleEnd);
      dragCleanupRef.current = null;
    };
    function handleEnd(end: PointerEvent) {
      if (end.pointerId === pointerId) cleanup();
    }
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleEnd);
    window.addEventListener('pointercancel', handleEnd);
    dragCleanupRef.current = cleanup;
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (onKeyCommand?.(event)) {
      event.preventDefault();
      return;
    }
    const action = keyToOrbitAction(event.key, limits);
    if (!action) return;
    event.preventDefault();
    if (action.type === 'reset') reset();
    else dispatchOrbit(action);
  };

  const handleReady = useCallback((rootState: RootState) => {
    invalidateRef.current = () => rootState.invalidate();
    setReady(true);
  }, []);

  const fail = useCallback((reason: SceneFailure) => {
    invalidateRef.current = NOOP;
    setReady(false);
    setFailure(reason);
  }, []);
  const handleContextLost = useCallback(() => fail('context-lost'), [fail]);
  const handleError = useCallback(() => fail('error'), [fail]);

  const retry = () => {
    setFailure(null);
    setReady(false);
    setCanvasKey((key) => key + 1);
  };

  const toggleView = () => {
    setReady(false);
    setViewMode((current) => (current === 'scene' ? 'list' : 'scene'));
  };

  const [cameraProps] = useState(() => ({
    fov: camera?.fov ?? 45,
    near: camera?.near ?? 0.1,
    far: camera?.far ?? 200,
    position: orbitToPosition(initial) as [number, number, number],
  }));
  const glProps = useMemo(
    () => ({ antialias: capability.tier === 'full', alpha: true, powerPreference: 'default' as const }),
    [capability.tier],
  );

  const runtime = useMemo<SceneRuntime>(
    () => ({
      playing,
      paused,
      reducedMotion: capability.reducedMotion,
      tier: capability.tier,
      dark,
      palette,
      invalidate: () => invalidateRef.current(),
      dispatchOrbit,
      getOrbit: () => orbitRef.current,
    }),
    [playing, paused, capability.reducedMotion, capability.tier, dark, palette, dispatchOrbit],
  );

  const heightClass = height === undefined ? SCENE_HEIGHT_CLASS[mode] : '';
  /** Button label: icon-only below `sm` in embed mode (accessible name kept). */
  const buttonLabel = (text: string) => (compact ? <span className={sceneCompactLabelClass}>{text}</span> : text);
  const tip = (text: string) => (compact ? text : undefined);
  const toolbarButtonClass = compact ? sceneCompactButtonClass : sceneButtonClass;
  const pauseText = paused ? 'Play motion' : 'Pause motion';
  const viewText = viewMode === 'list' ? 'Show 3D view' : fallbackToggleLabel;
  const heightStyle: CSSProperties | undefined = height === undefined ? undefined : { height };

  let notice: ReactNode = null;
  if (state === 'unsupported') {
    notice = <>The 3D view needs WebGL 2, which this browser doesn&rsquo;t provide. The same information is shown as text.</>;
  } else if (state === 'error') {
    notice = <>The 3D view stopped with an error, so the text version is shown instead.</>;
  } else if (state === 'context-lost') {
    notice = <>The browser released the 3D graphics context (this can happen when many tabs use the GPU). The text version is shown instead.</>;
  }

  return (
    <SceneRuntimeContext.Provider value={runtime}>
      <div
        className={cx('flex flex-col', compact ? 'gap-2' : 'gap-3', className)}
        data-scene-state={state}
        data-render-tier={capability.tier}
        data-scene-mode={compact ? 'embed' : 'full'}
      >
        <div className={sceneToolbarClass} role="group" aria-label="View controls">
          {sceneVisible ? (
            <button type="button" className={toolbarButtonClass} onClick={reset} title={tip('Reset view')}>
              <RotateCcw aria-hidden="true" size={15} /> {buttonLabel('Reset view')}
            </button>
          ) : null}
          {sceneVisible && hasMotion ? (
            <button type="button" className={toolbarButtonClass} onClick={() => setPaused(!paused)} title={tip(pauseText)}>
              {paused ? <Play aria-hidden="true" size={15} /> : <Pause aria-hidden="true" size={15} />}
              {buttonLabel(pauseText)}
            </button>
          ) : null}
          {capability.status === 'ready' && capability.webgl2 && failure === null ? (
            <button
              type="button"
              className={cx(sceneToggleClass(viewMode === 'list'), compact && 'max-sm:px-2.5')}
              aria-pressed={viewMode === 'list'}
              onClick={toggleView}
              title={tip(viewText)}
            >
              {viewMode === 'list' ? <Box aria-hidden="true" size={15} /> : <List aria-hidden="true" size={15} />}
              {buttonLabel(viewText)}
            </button>
          ) : null}
          {settings !== undefined ? (
            <button
              type="button"
              className={cx(sceneToggleClass(settingsOpen), compact && 'max-sm:px-2.5')}
              aria-expanded={settingsOpen}
              aria-controls={settingsId}
              onClick={() => setSettingsOpen((open) => !open)}
              title={tip(settingsLabel)}
            >
              <SlidersHorizontal aria-hidden="true" size={15} /> {buttonLabel(settingsLabel)}
            </button>
          ) : null}
          {toolbar}
        </div>

        {settings !== undefined ? (
          <div id={settingsId} hidden={!settingsOpen} data-testid="scene-settings">
            {settings}
          </div>
        ) : null}

        {state === 'pending' ? (
          <div className={cx(heightClass, scenePanelClass, 'grid place-items-center text-sm text-slate-500 dark:text-slate-400')} style={heightStyle} role="status">
            Checking 3D support…
          </div>
        ) : sceneVisible ? (
          <div
            ref={setViewportNode}
            tabIndex={0}
            role="application"
            aria-roledescription="3D scene"
            aria-label={label}
            aria-describedby={`${descriptionId} ${keysId}`}
            aria-busy={!ready}
            data-testid="scene-viewport"
            onKeyDown={handleKeyDown}
            onPointerDown={handlePointerDown}
            className={cx(
              'relative touch-pan-y select-none overflow-hidden',
              heightClass,
              scenePanelClass,
              'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500',
            )}
            style={heightStyle}
          >
            {activated ? (
              <SceneErrorBoundary key={canvasKey} onError={handleError}>
                <ManagedCanvas
                  key={canvasKey}
                  aria-hidden="true"
                  dpr={capability.dpr}
                  frameloop={frameloop}
                  gl={glProps}
                  camera={cameraProps}
                  onPointerMissed={onPointerMissed}
                  onReady={handleReady}
                  onContextLost={handleContextLost}
                >
                  <CameraRig orbitRef={orbitRef} holdRef={holdRef} autoRotate={autoRotate} playing={playing} />
                  {children}
                </ManagedCanvas>
              </SceneErrorBoundary>
            ) : null}
            {!ready ? (
              <div className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-slate-500 dark:text-slate-400" role="status">
                Loading 3D view…
              </div>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-3" data-testid="scene-fallback">
            {notice ? (
              <div role="status" className={cx(scenePanelClass, 'flex flex-wrap items-center gap-3 px-4 py-3 text-sm text-slate-700 dark:text-slate-300')}>
                <p className="flex-1 min-w-[12rem]">{notice}</p>
                {state === 'error' || state === 'context-lost' ? (
                  <button type="button" className={sceneButtonClass} onClick={retry}>
                    <RotateCcw aria-hidden="true" size={15} /> {state === 'error' ? 'Try the 3D view again' : 'Restore 3D view'}
                  </button>
                ) : null}
              </div>
            ) : null}
            {fallback}
          </div>
        )}

        <p id={descriptionId} className="sr-only">
          {description}
        </p>
        {sceneVisible ? (
          <>
            {/* Embed mode shows one short line; the full help stays in the accessible description. */}
            <p id={keysId} className={compact ? 'sr-only' : sceneHintClass} data-testid="scene-key-help">
              Drag to rotate; Ctrl + scroll or pinch to zoom. With the scene focused: arrow keys rotate, + and − zoom, R resets.
              {keyHelp ? ` ${keyHelp}` : ''}
            </p>
            {compact ? (
              <p aria-hidden="true" className={cx(sceneHintClass, 'truncate')} title={keyHelp}>
                Drag or arrows rotate · +/− zoom · R resets
              </p>
            ) : null}
          </>
        ) : null}
        <div
          aria-live="polite"
          aria-atomic="true"
          className={cx(compact ? 'text-xs' : 'text-sm', 'leading-relaxed text-slate-700 dark:text-slate-300')}
        >
          {summary}
        </div>
      </div>
    </SceneRuntimeContext.Provider>
  );
}

export default SceneShell;
