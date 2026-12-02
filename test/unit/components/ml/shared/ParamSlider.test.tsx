import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ParamSlider, { fromLogPosition, toLogPosition } from '@/src/frameworks/react/components/ml/shared/ParamSlider';

describe('ParamSlider', () => {
  it('is labelled and exposes its value as text', () => {
    render(<ParamSlider label="Momentum" value={0.9} min={0} max={0.99} step={0.01} onChange={() => {}} description="Fraction of the last step kept." />);
    const slider = screen.getByRole('slider', { name: 'Momentum' });
    expect(slider).toHaveAttribute('aria-valuetext', '0.9');
    expect(slider).toHaveAccessibleDescription('Fraction of the last step kept.');
    expect(screen.getByText('0.9', { selector: 'output' })).toBeInTheDocument();
  });

  it('reports linear changes', () => {
    const onChange = vi.fn();
    render(<ParamSlider label="Steps" value={10} min={0} max={100} step={1} unit="steps" onChange={onChange} />);
    const slider = screen.getByRole('slider', { name: 'Steps' });
    expect(slider).toHaveAttribute('aria-valuetext', '10 steps');
    fireEvent.change(slider, { target: { value: '42' } });
    expect(onChange).toHaveBeenCalledWith(42);
  });

  it('maps a log scale through slider positions', () => {
    function Controlled() {
      const [lr, setLr] = useState(0.01);
      return <ParamSlider label="Learning rate" value={lr} min={1e-4} max={1} scale="log" logSteps={4} onChange={setLr} />;
    }
    render(<Controlled />);
    const slider = screen.getByRole('slider', { name: 'Learning rate' });
    expect(slider).toHaveValue('2');
    fireEvent.change(slider, { target: { value: '3' } });
    expect(slider).toHaveAttribute('aria-valuetext', '0.1');
    expect(toLogPosition(0.001, 1e-4, 1, 120)).toBe(30);
    expect(fromLogPosition(30, 1e-4, 1, 120)).toBeCloseTo(0.001, 10);
    expect(toLogPosition(5, 1e-4, 1, 120)).toBe(120); // clamped
  });

  it('rejects a log scale with min <= 0', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<ParamSlider label="Bad" value={1} min={0} max={1} scale="log" onChange={() => {}} />)).toThrow(RangeError);
    spy.mockRestore();
  });
});
