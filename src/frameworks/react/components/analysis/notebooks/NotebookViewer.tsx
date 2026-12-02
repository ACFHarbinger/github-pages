'use client';

import React from 'react';
import type { DemoProps } from '@/src/demos/types';
import { DemoShell, Notice } from '../DemoShell';

/**
 * PLACEHOLDER for notebook-viewer (lane 6 worker unit). Replace this file with the real
 * demo; keep the default export and the DemoProps signature.
 */
export default function NotebookViewer({ mode }: DemoProps) {
  return (
    <DemoShell title="Notebook results viewer" claim="This tool is being built." mode={mode}>
      <Notice tone="info">This demo is not available yet.</Notice>
    </DemoShell>
  );
}
