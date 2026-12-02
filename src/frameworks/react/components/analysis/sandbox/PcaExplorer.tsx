'use client';

import React from 'react';
import type { DemoProps } from '@/src/demos/types';
import { DemoShell, Notice } from '../DemoShell';

/**
 * PLACEHOLDER for pca-explorer (lane 6 worker unit). Replace this file with the real
 * demo; keep the default export and the DemoProps signature.
 */
export default function PcaExplorer({ mode }: DemoProps) {
  return (
    <DemoShell title="PCA explorer" claim="This tool is being built." mode={mode}>
      <Notice tone="info">This demo is not available yet.</Notice>
    </DemoShell>
  );
}
