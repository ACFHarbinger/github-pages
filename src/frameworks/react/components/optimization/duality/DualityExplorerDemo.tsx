'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import type { DemoProps } from '@/src/demos/types';
import { DEMO_CATALOG } from '@/src/demos/catalog';
import { LP_PRESETS_2D } from '@/src/simulations/optimization/lp/presets';
import { CONVEX_PRESETS, findConvexPreset } from '@/src/simulations/optimization/duality/lagrangian';
import { labelClass, paramChoice, pickPreset, selectClass } from '../shared';
import LpDualityView from './LpDualityView';
import LagrangianView from './LagrangianView';

type View = 'lp' | 'lagrangian';
const VIEWS: readonly View[] = ['lp', 'lagrangian'];

/**
 * Duality explorer: (a) an LP beside its dual, with shadow prices and
 * complementary slackness; (b) a 1D convex program with a λ slider showing
 * the Lagrangian, the dual function, weak/strong duality and KKT.
 *
 * `preset` may name an LP preset (opens view a) or a convex preset such as
 * `active` / `no-slater` (opens view b); `params.view` forces a view.
 */
export default function DualityExplorerDemo({ mode, preset, params }: DemoProps) {
  const title = DEMO_CATALOG['duality-explorer'].title;
  const convex = findConvexPreset(preset);
  const initialView: View = paramChoice(params, 'view', VIEWS, convex ? 'lagrangian' : 'lp');
  const [view, setView] = useState<View>(initialView);
  // Bumped on reset so each view remounts with its initial state.
  const [generation, setGeneration] = useState(0);
  const switchId = useId();
  const switchRef = useRef<HTMLSelectElement>(null);
  // Switching parts swaps the whole frame; keep keyboard focus on the switch.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    switchRef.current?.focus();
  }, [view, generation]);
  const lpPreset = pickPreset(LP_PRESETS_2D, preset ?? 'wyndor', 1);
  const convexPreset = convex ?? CONVEX_PRESETS[0];

  const viewSwitch = (
    <div className={labelClass}>
      <label htmlFor={switchId}>Part</label>
      <select ref={switchRef} id={switchId} className={selectClass} value={view} onChange={(e) => setView(e.target.value as View)}>
        <option value="lp">(a) LP and its dual</option>
        <option value="lagrangian">(b) Lagrangian and KKT</option>
      </select>
    </div>
  );
  const onResetAll = () => {
    setView(initialView);
    setGeneration((g) => g + 1);
  };

  return view === 'lp' ? (
    <LpDualityView key={`lp-${generation}`} mode={mode} title={title} initialPreset={lpPreset} viewSwitch={viewSwitch} onResetAll={onResetAll} />
  ) : (
    <LagrangianView key={`lag-${generation}`} mode={mode} title={title} initialProblem={convexPreset} viewSwitch={viewSwitch} onResetAll={onResetAll} />
  );
}
