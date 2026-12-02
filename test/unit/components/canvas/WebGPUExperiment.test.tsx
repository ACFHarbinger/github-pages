import React from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { act } from '@testing-library/react';
import { WebGPUExperiment } from '@/src/frameworks/react/components/canvas/WebGPUExperiment';

describe('WebGPUExperiment hydration', () => {
  afterEach(() => {
    delete (navigator as any).gpu;
    document.body.innerHTML = '';
  });

  it('hydrates without a mismatch when the browser exposes navigator.gpu', async () => {
    const html = renderToString(<WebGPUExperiment />);
    expect(html).toContain('Static Fallback');

    // A WebGPU-capable browser with no adapter: detection runs after mount.
    (navigator as any).gpu = { requestAdapter: vi.fn().mockResolvedValue(null) };
    const container = document.createElement('div');
    container.innerHTML = html;
    document.body.appendChild(container);
    const errors: unknown[] = [];
    await act(async () => {
      hydrateRoot(container, <WebGPUExperiment />, { onRecoverableError: (e) => errors.push(e) });
    });
    expect(errors).toEqual([]);
    expect(container.textContent).toContain('Failed to get GPU adapter');
  });
});
