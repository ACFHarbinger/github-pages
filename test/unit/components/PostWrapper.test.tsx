import React from 'react';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import PostWrapper from '@/src/frameworks/react/PostWrapper';

describe('PostWrapper', () => {
  it('renders a legacy code block as a keyboard-scrollable region', () => {
    const { container } = render(<PostWrapper content={'<pre><code>def f():\n    return 1</code></pre>'} />);
    expect(container.querySelector('pre')).toHaveAttribute('tabindex', '0');
  });

  it('does not add a second tabindex when the markup already has one', () => {
    const { container } = render(<PostWrapper content={'<pre tabindex="-1"><code>x</code></pre>'} />);
    expect(container.querySelector('pre')).toHaveAttribute('tabindex', '-1');
  });
});
