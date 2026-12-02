'use client';

import React from 'react';
import { LazyMotion, m } from 'framer-motion';

const loadFeatures = () => import('./motionFeatures').then((module) => module.default);

/** Fade + 6px rise for a page that was reached by client-side navigation. */
export default function MotionPage({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      <m.div
        data-page-transition="animate"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
      >
        {children}
      </m.div>
    </LazyMotion>
  );
}
