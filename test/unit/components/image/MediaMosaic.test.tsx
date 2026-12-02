import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import MediaMosaic from '@/src/frameworks/react/components/image/MediaMosaic';

describe('MediaMosaic', () => {
  it('shows labelled placeholders instead of broken images for missing files', () => {
    render(<MediaMosaic />);
    expect(screen.getByRole('heading', { name: 'Visual references' })).toBeTruthy();
    expect(screen.queryAllByRole('img')).toHaveLength(0);
    expect(screen.getAllByTestId('media-mosaic-placeholder')).toHaveLength(3);
    expect(screen.getByText('Visual thinking')).toBeTruthy();
  });

  it('renders a basePath-prefixed image when a src is provided', () => {
    render(<MediaMosaic items={[{ src: '/images/x.png', alt: 'An example', label: 'Example' }]} />);
    const img = screen.getByRole('img', { name: 'An example' }) as HTMLImageElement;
    expect(img.getAttribute('src')).toMatch(/\/images\/x\.png$/);
  });

  it('renders an empty grid for no items', () => {
    render(<MediaMosaic items={[]} />);
    expect(screen.queryAllByRole('figure')).toHaveLength(0);
  });
});
