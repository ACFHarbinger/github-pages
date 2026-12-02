import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import ConvExplorer, { initialConvSettings, parseKernel } from '@/src/frameworks/react/components/ml/conv-explorer/ConvExplorer';
import { mockMatchMedia } from '../helpers';

let restoreMedia: () => void = () => {};
afterEach(() => {
  restoreMedia();
  restoreMedia = () => {};
});

const live = (container: HTMLElement) => container.querySelector('[data-ml-live]') as HTMLElement;

describe('ConvExplorer', () => {
  it('renders compactly in embed mode with the size formula', () => {
    render(<ConvExplorer mode="embed" />);
    expect(screen.getByRole('heading', { level: 3, name: 'Convolution explorer' })).toBeInTheDocument();
    expect(screen.getByLabelText('Kernel')).toHaveValue('sobel-x');
    expect(screen.queryByRole('slider', { name: 'Padding p' })).not.toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Stride s' })).toBeInTheDocument();
    expect(screen.getByTestId('size-formula')).toHaveTextContent('⌊(28 + 2·1 − 1·(3 − 1) − 1) / 1⌋ + 1 = 28');
    expect(screen.getByRole('group', { name: 'Input image' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Output feature map' })).toBeInTheDocument();
  });

  it('renders the kernel editor and all arithmetic controls in full mode', () => {
    render(<ConvExplorer mode="full" preset="laplacian" params={{ padding: '0', stride: '2' }} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Convolution explorer' })).toBeInTheDocument();
    expect(screen.getByLabelText('Kernel')).toHaveValue('laplacian');
    expect(screen.getAllByRole('textbox', { name: /Kernel weight row/ })).toHaveLength(9);
    expect(screen.getByRole('textbox', { name: 'Kernel weight row 2, column 2' })).toHaveValue('-4');
    // floor((28 - 2 - 1) / 2) + 1 = 13
    expect(screen.getByTestId('size-formula')).toHaveTextContent('= 13');
    expect(screen.getByText('13×13')).toBeInTheDocument();
  });

  it('updates the output size from the keyboard and announces it', () => {
    const { container } = render(<ConvExplorer mode="full" />);
    const stride = screen.getByRole('slider', { name: 'Stride s' });
    fireEvent.change(stride, { target: { value: '2' } });
    expect(screen.getByTestId('size-formula')).toHaveTextContent('= 14');
    expect(live(container)).toHaveTextContent('Stride 2. Output is 14 by 14.');
    const dilation = screen.getByRole('slider', { name: 'Dilation d' });
    fireEvent.change(dilation, { target: { value: '3' } });
    // floor((28 + 2 - 6 - 1) / 2) + 1 = 12
    expect(screen.getByTestId('size-formula')).toHaveTextContent('= 12');
  });

  it('highlights the receptive field of the focused output cell', async () => {
    const user = userEvent.setup();
    const { container } = render(<ConvExplorer mode="full" />);
    const out = screen.getByRole('group', { name: 'Output feature map' });
    act(() => out.focus());
    await user.keyboard('{ArrowRight}');
    // Corner cell with padding 1: 4 of the 9 taps are inside the image.
    expect(container.querySelectorAll('[data-receptive]')).toHaveLength(4);
    expect(screen.getByText(/Output \(1, 1\) = .*5 of 9 taps read zero padding/)).toBeInTheDocument();
    await user.keyboard('{ArrowRight}{ArrowDown}');
    expect(container.querySelectorAll('[data-receptive]')).toHaveLength(9);
    expect(screen.getByRole('region', { name: 'Weighted sum for output cell (2, 2)' })).toBeInTheDocument();
  });

  it('previews the receptive field on pointer hover without changing the selection', () => {
    const { container } = render(<ConvExplorer mode="full" />);
    const svg = screen.getByRole('group', { name: 'Output feature map' });
    // jsdom has no layout: give the output SVG a 280x280 box (28 cells of 10px).
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 280, height: 280, right: 280, bottom: 280, x: 0, y: 0, toJSON: () => ({}) });
    fireEvent.mouseMove(svg, { clientX: 55, clientY: 55 });
    expect(container.querySelectorAll('[data-receptive]')).toHaveLength(9);
    expect(screen.getByText('Select an output cell to see its weighted sum.')).toBeInTheDocument();
    fireEvent.mouseLeave(screen.getByTestId('output-wrap'));
    expect(container.querySelectorAll('[data-receptive]')).toHaveLength(0);
  });

  it('paints input pixels with Enter', async () => {
    const user = userEvent.setup();
    const { container } = render(<ConvExplorer mode="embed" params={{ pattern: 'blank' }} />);
    const input = screen.getByRole('group', { name: 'Input image' });
    act(() => input.focus());
    await user.keyboard('{ArrowRight}{Enter}');
    expect(live(container)).toHaveTextContent('Pixel row 1, column 1 set to white.');
    await user.keyboard('{Enter}');
    expect(live(container)).toHaveTextContent('Pixel row 1, column 1 set to black.');
  });

  it('shows an error and keeps the demo usable when a kernel weight is not a number', async () => {
    const user = userEvent.setup();
    render(<ConvExplorer mode="full" />);
    const w = screen.getByRole('textbox', { name: 'Kernel weight row 1, column 1' });
    await user.clear(w);
    await user.type(w, 'abc');
    expect(screen.getByRole('alert')).toHaveTextContent('Kernel weight in row 1, column 1 is not a number.');
    expect(screen.getByLabelText('Kernel')).toHaveValue('custom');
    expect(screen.getByRole('img', { name: 'No output' })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Kernel'), 'box');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Output feature map' })).toBeInTheDocument();
  });

  it('has nothing to animate: under reduced motion it renders the same static view and an empty table state', () => {
    restoreMedia = mockMatchMedia(true);
    render(<ConvExplorer mode="full" />);
    expect(screen.queryByRole('button', { name: /Play|Run/ })).not.toBeInTheDocument();
    expect(screen.getByText('Select an output cell to see its weighted sum.')).toBeInTheDocument();
  });

  it('resets', async () => {
    const user = userEvent.setup();
    render(<ConvExplorer mode="full" />);
    await user.selectOptions(screen.getByLabelText('Kernel'), 'emboss');
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByLabelText('Kernel')).toHaveValue('sobel-x');
  });
});

describe('settings helpers', () => {
  it('parses params defensively', () => {
    expect(initialConvSettings(undefined, { kernel: 'gaussian', pattern: 'ring', padding: '9', stride: '2', dilation: 'x' })).toEqual({
      pattern: 'ring',
      kernel: 'gaussian',
      opts: { padding: 1, stride: 2, dilation: 1 },
    });
    expect(initialConvSettings('custom').kernel).toBe('sobel-x');
  });

  it('parses kernels', () => {
    expect(parseKernel([['1', ' 2 '], ['-0.5', '0']])).toEqual({ weights: [[1, 2], [-0.5, 0]] });
    expect(parseKernel([['1', '']])).toEqual({ error: 'Kernel weight in row 1, column 2 is not a number.' });
  });
});
