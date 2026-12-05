import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import PostWrapper from '@/src/frameworks/react/PostWrapper';

describe('PostWrapper', () => {
  const content = '<pre><code>def test(): pass</code></pre>';

  it('renders content', () => {
    render(<PostWrapper content={content} title="Test Post" />);
    expect(document.querySelector('.post-container')).toBeInTheDocument();
  });

  it('attempts to highlight code', async () => {
    render(<PostWrapper content={content} title="Test Post" />);

    await waitFor(() => {
      expect(screen.getByText(/def/)).toBeInTheDocument();
    });
  });

  it('renders a legacy code block as a keyboard-scrollable region', () => {
    const { container } = render(<PostWrapper content={content} />);
    expect(container.querySelector('pre')).toHaveAttribute('tabindex', '0');
  });

  it('does not add a second tabindex when the markup already has one', () => {
    const { container } = render(<PostWrapper content={'<pre tabindex="-1"><code>x</code></pre>'} />);
    expect(container.querySelector('pre')).toHaveAttribute('tabindex', '-1');
  });
});
