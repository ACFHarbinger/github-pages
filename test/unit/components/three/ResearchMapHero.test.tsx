import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

const loads = vi.hoisted(() => ({ map3d: 0, fiber: 0 }));

vi.mock('../../../../src/frameworks/react/components/three/researchMap/ResearchMap3D', () => {
  loads.map3d += 1;
  return { default: ({ mode }: { mode: string }) => <div data-testid="map-3d">3D map ({mode})</div> };
});
vi.mock('@react-three/fiber', () => {
  loads.fiber += 1;
  return {};
});

import ResearchMapHero from '../../../../src/frameworks/react/components/three/ResearchMapHero';

describe('ResearchMapHero', () => {
  it('renders the SVG constellation and does not load any 3D code before intent', async () => {
    const { container } = render(<ResearchMapHero />);
    expect(container.querySelector('svg')).not.toBeNull();
    expect(screen.getByRole('heading', { name: /Research is a connected system/ })).toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Explore in 3D' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('map-3d')).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(loads.map3d).toBe(0);
    expect(loads.fiber).toBe(0);
  });

  it('loads the 3D map on "Explore in 3D", keeps the SVG and can close it', async () => {
    const user = userEvent.setup();
    const { container } = render(<ResearchMapHero />);
    await user.click(screen.getByRole('button', { name: 'Explore in 3D' }));
    expect(await screen.findByTestId('map-3d')).toHaveTextContent('3D map (embed)');
    expect(loads.map3d).toBe(1);
    expect(container.querySelector('svg')).not.toBeNull();
    const close = screen.getByRole('button', { name: 'Close the 3D map' });
    expect(close).toHaveAttribute('aria-expanded', 'true');
    await user.click(close);
    expect(screen.queryByTestId('map-3d')).toBeNull();
  });
});
