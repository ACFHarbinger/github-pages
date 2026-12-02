'use client';

import dynamic from 'next/dynamic';
import { Box, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import ResearchConstellation from '../graph/ResearchConstellation';

const loadResearchMap3D = () => import('./researchMap/ResearchMap3D');

/** The 3D map is its own chunk, fetched only after the visitor asks for it. */
const ResearchMap3D = dynamic(() => import('./researchMap/ResearchMap3D'), {
  ssr: false,
  loading: () => (
    <p role="status" className="py-6 text-sm text-slate-500 dark:text-slate-400">
      Loading the 3D research map…
    </p>
  ),
});

const buttonClass =
  'inline-flex min-h-[2.5rem] items-center gap-1.5 rounded-full border border-slate-300 bg-white/80 px-4 text-sm font-medium text-slate-700 ' +
  'transition-colors hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ' +
  'dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-800';

/**
 * Home-page research-map slot (owned by lane 3).
 *
 * The SVG constellation is server-rendered and works without JavaScript or
 * WebGL. The three.js scene is a separate chunk loaded only after explicit
 * intent ("Explore in 3D"); hovering or focusing the button warms the chunk.
 * Nothing from three.js or react-three-fiber is in the home page's initial JS.
 */
export default function ResearchMapHero() {
  const [open, setOpen] = useState(false);
  const regionId = useId();
  const regionRef = useRef<HTMLDivElement | null>(null);
  const openedByUser = useRef(false);

  useEffect(() => {
    if (open && openedByUser.current) regionRef.current?.focus();
  }, [open]);

  const prefetch = () => {
    void loadResearchMap3D().catch(() => undefined);
  };

  const toggle = () => {
    openedByUser.current = true;
    setOpen((value) => !value);
  };

  return (
    <div className="research-map-hero" data-research-map-3d={open ? 'open' : 'closed'}>
      <ResearchConstellation />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={buttonClass}
          aria-expanded={open}
          aria-controls={regionId}
          onClick={toggle}
          onPointerEnter={prefetch}
          onFocus={prefetch}
        >
          {open ? <X aria-hidden="true" size={15} /> : <Box aria-hidden="true" size={15} />}
          {open ? 'Close the 3D map' : 'Explore in 3D'}
        </button>
        {!open ? (
          <span className="text-xs text-slate-500 dark:text-slate-400">Every article, project, demo and tag on the site as a 3D graph.</span>
        ) : null}
      </div>
      <div id={regionId} ref={regionRef} tabIndex={-1} className="mt-4 focus:outline-none">
        {open ? <ResearchMap3D mode="embed" headingLevel={3} /> : null}
      </div>
    </div>
  );
}
