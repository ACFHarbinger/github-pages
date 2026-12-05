import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Legend } from '../../../../src/frameworks/react/components/visualization/Legend';
import type { CategoricalPalette } from '../../../../src/utils/visualization/encodings';

const palette: CategoricalPalette<'ai' | 'optimization'> = {
  ai: { color: '#38bdf8', shape: 'square', pattern: 'solid' },
  optimization: { color: '#a78bfa', shape: 'triangle', pattern: 'solid' },
};

describe('Legend', () => {
  it('exposes each item as a named button outside aria-hidden', () => {
    render(
      <Legend
        title="Research domains"
        palette={palette}
        items={[
          { key: 'ai', label: 'AI' },
          { key: 'optimization', label: 'Optimization' },
        ]}
      />,
    );

    const group = screen.getByRole('group', { name: 'Research domains' });
    expect(group.querySelector('.vis-legend-items')).not.toHaveAttribute('aria-hidden');

    const ai = screen.getByRole('button', { name: 'AI' });
    expect(ai.closest('[aria-hidden="true"]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Optimization' })).toBeInTheDocument();
  });

  it('calls onSelect with the clicked item key', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <Legend title="Research domains" palette={palette} items={[{ key: 'ai', label: 'AI' }]} onSelect={onSelect} />,
    );

    await user.click(screen.getByRole('button', { name: 'AI' }));
    expect(onSelect).toHaveBeenCalledWith('ai');
  });

  it('marks the selected item pressed when no click handler is passed', () => {
    render(
      <Legend
        title="Research domains"
        palette={palette}
        items={[{ key: 'ai', label: 'AI' }]}
        selectedKey="ai"
      />,
    );
    expect(screen.getByRole('button', { name: 'AI' })).toHaveAttribute('aria-pressed', 'true');
  });
});
