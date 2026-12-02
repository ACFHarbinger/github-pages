import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ChartKitGallery from '@/src/frameworks/react/components/analysis/gallery/ChartKitGallery';
import { vizLoaders } from '@/src/demos/registry/viz';
import { vizMeta } from '@/src/demos/meta/viz';
import { DEMO_CATALOG } from '@/src/demos/catalog';

describe('chart-kit-gallery demo', () => {
  it('embeds one chart with a heading, claim and chart picker', () => {
    render(<ChartKitGallery mode="embed" />);
    expect(screen.getByRole('heading', { name: 'Chart kit gallery' })).toBeInTheDocument();
    expect(screen.getAllByRole('img')).toHaveLength(1);
    expect(screen.getByText(/seeded synthetic curves/)).toBeInTheDocument();
  });

  it('switches charts from the keyboard-accessible select and announces it', () => {
    render(<ChartKitGallery mode="embed" />);
    fireEvent.change(screen.getByLabelText('Chart'), { target: { value: 'heatmap' } });
    expect(screen.getByRole('img', { name: /Pearson correlations/ })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Showing Heatmap (diverging).');
    expect(screen.queryByText(/seeded synthetic curves/)).toBeNull();
  });

  it('honours the preset and shows every chart in full mode', () => {
    const { unmount } = render(<ChartKitGallery mode="embed" preset="box" />);
    expect(screen.getByRole('img', { name: /Box plot/ })).toBeInTheDocument();
    unmount();
    render(<ChartKitGallery mode="full" />);
    expect(screen.getAllByRole('img')).toHaveLength(7);
    // Every chart ships its table-view fallback.
    expect(screen.getAllByText('Show data table')).toHaveLength(7);
  });

  it('is registered with a lazy loader and real references for every lane-6 id', async () => {
    const vizIds = Object.entries(DEMO_CATALOG)
      .filter(([, entry]) => entry.lane === 'viz')
      .map(([id]) => id);
    for (const id of vizIds) expect(typeof vizLoaders[id as keyof typeof vizLoaders]).toBe('function');
    const mod = await vizLoaders['chart-kit-gallery']!();
    expect(mod.default).toBe(ChartKitGallery);
    for (const ref of vizMeta['chart-kit-gallery']?.references ?? []) expect(ref.url).toMatch(/^https:\/\//);
  });
});
