import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/src/demos/registry', () => ({
  DEMO_LOADERS: {
    'bandit-rl': () => Promise.resolve({ default: ({ mode }: { mode: string }) => <p>bandit demo in {mode} mode</p> }),
    'tsp-vrp': () => Promise.reject(new Error('chunk failed')),
  },
}));

import DemoEmbed from '@/src/demos/DemoEmbed';

describe('DemoEmbed', () => {
  it('renders a visible notice for unknown ids', () => {
    render(<DemoEmbed id="nope" />);
    expect(screen.getByRole('note')).toHaveTextContent('Unknown demo');
  });

  it('shows the static fallback with a Lab link for unregistered demos', () => {
    render(<DemoEmbed id="simplex-2d" />);
    expect(screen.getByText(/not available yet/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /in the Lab/i })).toHaveAttribute('href', '/lab/simplex-2d');
  });

  it('lazy-loads a registered demo', async () => {
    render(<DemoEmbed id="bandit-rl" mode="full" />);
    expect(await screen.findByText('bandit demo in full mode')).toBeInTheDocument();
  });

  it('falls back when the demo chunk fails to load', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<DemoEmbed id="tsp-vrp" mode="full" />);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText(/Construct and improve tours/)).toBeInTheDocument());
    spy.mockRestore();
  });
});
