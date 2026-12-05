import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ResponsiveImage, { fallbackVariant } from '@/src/frameworks/react/components/image/ResponsiveImage';
import type { MediaImage } from '@/src/media/types';

const image: MediaImage = {
  id: 'reports-hero',
  alt: 'Jinx from Arcane',
  license: 'third-party',
  width: 4000,
  height: 2000,
  variants: [
    { width: 640, height: 320, src: '/media/derivatives/reports-hero/640.webp', bytes: 20_000 },
    { width: 960, height: 480, src: '/media/derivatives/reports-hero/960.webp', bytes: 40_000 },
    { width: 1440, height: 720, src: '/media/derivatives/reports-hero/1440.webp', bytes: 70_000 },
  ],
};

describe('fallbackVariant', () => {
  it('chooses the width nearest 960', () => {
    expect(fallbackVariant(image.variants).width).toBe(960);
  });
});

describe('ResponsiveImage', () => {
  it('renders a lazy srcset of derivatives and not the original asset path', () => {
    const { container } = render(<ResponsiveImage image={image} />);
    const img = container.querySelector('img');
    expect(img?.getAttribute('src')).toBe('/media/derivatives/reports-hero/960.webp');
    expect(img?.getAttribute('srcset')).toContain('/media/derivatives/reports-hero/640.webp 640w');
    expect(img?.getAttribute('srcset')).toContain('/media/derivatives/reports-hero/1440.webp 1440w');
    expect(img?.getAttribute('loading')).toBe('lazy');
    expect(img?.getAttribute('decoding')).toBe('async');
    expect(img?.getAttribute('alt')).toBe('Jinx from Arcane');
    expect(container.innerHTML).not.toContain('assets/images');
  });

  it('loads immediately when the image is marked priority', () => {
    const { container } = render(<ResponsiveImage image={image} priority alt="" />);
    const img = container.querySelector('img');
    expect(img?.getAttribute('loading')).toBe('eager');
    expect(img?.getAttribute('alt')).toBe('');
  });

  it('still renders an img when given a single small derivative', () => {
    const tiny: MediaImage = {
      ...image,
      id: 'profile',
      variants: [{ width: 96, height: 96, src: '/media/derivatives/profile/96.webp', bytes: 800 }],
    };
    const { container } = render(<ResponsiveImage image={tiny} sizes="48px" width={48} height={48} />);
    const img = container.querySelector('img');
    expect(img?.getAttribute('width')).toBe('48');
    expect(img?.getAttribute('src')).toBe('/media/derivatives/profile/96.webp');
  });
});
