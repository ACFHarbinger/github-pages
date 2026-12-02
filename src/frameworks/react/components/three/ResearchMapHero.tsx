'use client';

import ResearchConstellation from '../graph/ResearchConstellation';

/**
 * Home-page research-map slot (owned by lane 3).
 *
 * Contract: renders an accessible 2D/static research map in the initial HTML
 * (today: the SVG constellation), and only lazy-loads the three.js scene after
 * visibility/intent on capable devices without `prefers-reduced-motion`.
 * The home page imports this component and nothing heavier.
 */
export default function ResearchMapHero() {
  return <ResearchConstellation />;
}
