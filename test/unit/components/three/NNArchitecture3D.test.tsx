import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NNArchitecture3D, { layerSentence } from '../../../../src/frameworks/react/components/three/nnArchitecture/NNArchitecture3D';
import { buildCnn } from '../../../../src/simulations/three/architectures';
import { setupThreeEnvironment } from './helpers/environment';
import { resetFiberState } from './helpers/fiberMock';

vi.mock('@react-three/fiber', async () => (await import('./helpers/fiberMock')).fiberModule);
vi.mock('@react-three/drei', async () => (await import('./helpers/fiberMock')).dreiModule);

let restore: (() => void) | undefined;
beforeEach(() => resetFiberState());
afterEach(() => {
  restore?.();
  restore = undefined;
});

function liveText(): string {
  return document.querySelector('[aria-live="polite"]')?.textContent ?? '';
}

describe('NNArchitecture3D', () => {
  it('shows the layer table when WebGL 2 is missing, and selecting a row fills the card', async () => {
    restore = setupThreeEnvironment({ webgl2: false });
    const user = userEvent.setup();
    render(<NNArchitecture3D mode="full" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Neural network architecture explorer' })).toBeInTheDocument();
    const table = await screen.findByRole('table', { name: /Multilayer perceptron.*total 235,146/ });
    expect(within(table).getAllByRole('row')).toHaveLength(5);
    expect(screen.queryByTestId('r3f-canvas')).toBeNull();
    expect(liveText()).toBe('Multilayer perceptron: 4 layers and 235,146 parameters in total. Select a layer to see its shape and parameter count.');

    await user.click(within(table).getByRole('button', { name: 'Hidden 1' }));
    const card = screen.getByTestId('nn-layer-card');
    expect(within(card).getByText('200,960 = 784 × 256 weights + 256 biases')).toBeInTheDocument();
    expect(liveText()).toMatch(/^Layer 2 of 4: Hidden 1, Dense \+ ReLU\. Output 256 \(features\), 256 values; 200,960 parameters/);
    expect(liveText()).toMatch(/Running total: 200,960 parameters\.$/);
    expect(within(table).getByRole('button', { name: 'Hidden 1' }).closest('tr')).toHaveAttribute('aria-current', 'true');

    await user.click(within(card).getByRole('button', { name: /Clear/ }));
    expect(liveText()).toMatch(/^Multilayer perceptron: 4 layers/);
  });

  it('switches architectures and clears the selection', async () => {
    restore = setupThreeEnvironment({ webgl2: false });
    const user = userEvent.setup();
    render(<NNArchitecture3D mode="full" />);
    await user.click(screen.getByRole('button', { name: 'Hidden 2' }));
    const cnnButton = screen.getByRole('button', { name: 'LeNet-like CNN' });
    await user.click(cnnButton);
    expect(cnnButton).toHaveAttribute('aria-pressed', 'true');
    const table = screen.getByRole('table', { name: /LeNet-like convolutional network.*total 61,706/ });
    expect(within(table).getAllByRole('row')).toHaveLength(10);
    expect(within(table).getByText('16 × 5 × 5')).toBeInTheDocument();
    expect(liveText()).toMatch(/^LeNet-like convolutional network: 9 layers and 61,706 parameters/);
    expect(screen.getByRole('list', { name: 'Legend' })).toHaveTextContent(/Learned weights \(solid\)/);
  });

  it('steps through layers with the keyboard in the 3D view', async () => {
    restore = setupThreeEnvironment({ webgl2: true });
    render(<NNArchitecture3D mode="full" preset="transformer" />);
    await screen.findByTestId('r3f-canvas');
    const viewport = screen.getByRole('application', { name: /Transformer encoder block, 3D view/ });
    expect(liveText()).toMatch(/8 layers and 3,152,384 parameters/);
    fireEvent.keyDown(viewport, { key: 'n' });
    expect(liveText()).toMatch(/^Layer 1 of 8: Input/);
    fireEvent.keyDown(viewport, { key: 'n' });
    expect(liveText()).toMatch(/^Layer 2 of 8: Q, K, V, /);
    expect(liveText()).toMatch(/787,968 parameters/);
    fireEvent.keyDown(viewport, { key: 'End' });
    expect(liveText()).toMatch(/^Layer 8 of 8: Add & norm 2.*Running total: 3,152,384 parameters\.$/);
    fireEvent.keyDown(viewport, { key: 'n' });
    expect(liveText()).toMatch(/^Layer 1 of 8/);
    fireEvent.keyDown(viewport, { key: 'p' });
    expect(liveText()).toMatch(/^Layer 8 of 8/);
    fireEvent.keyDown(viewport, { key: 'Escape' });
    expect(liveText()).toMatch(/^Transformer encoder block: 8 layers/);
    // Static scene: no motion controls, and R still resets the camera.
    expect(screen.queryByRole('button', { name: /Play motion|Pause motion/ })).toBeNull();
    fireEvent.keyDown(viewport, { key: 'ArrowUp' });
    const moved = viewport.dataset.orbit;
    fireEvent.keyDown(viewport, { key: 'r' });
    expect(viewport.dataset.orbit).not.toBe(moved);
  });

  it('falls back to the MLP for an unknown preset and accepts aliases', () => {
    restore = setupThreeEnvironment({ webgl2: false });
    const { unmount } = render(<NNArchitecture3D mode="full" preset="resnet-152" />);
    expect(screen.getByRole('button', { name: 'MLP' })).toHaveAttribute('aria-pressed', 'true');
    unmount();
    render(<NNArchitecture3D mode="full" preset="lenet" />);
    expect(screen.getByRole('button', { name: 'LeNet-like CNN' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('condenses embed mode: a network select in the toolbar and collapsed legend and layer details', async () => {
    restore = setupThreeEnvironment({ webgl2: true });
    const user = userEvent.setup();
    render(<NNArchitecture3D mode="embed" />);
    await screen.findByTestId('r3f-canvas');
    // No toggle row; one labelled select instead.
    expect(screen.queryByRole('button', { name: 'LeNet-like CNN' })).toBeNull();
    const select = screen.getByRole('combobox', { name: 'Network' });
    expect(select).toHaveValue('mlp');
    await user.selectOptions(select, 'cnn');
    expect(liveText()).toMatch(/^LeNet-like convolutional network: 9 layers and 61,706 parameters/);
    const details = screen.getByTestId('nn-details-disclosure');
    expect(details.tagName).toBe('DETAILS');
    expect(details).not.toHaveAttribute('open');
    expect(details).toContainElement(screen.getByTestId('nn-layer-card'));
    expect(document.querySelector('[data-scene-mode="embed"]')).not.toBeNull();
  });

  it('keeps the legend and layer card inline in full mode', () => {
    restore = setupThreeEnvironment({ webgl2: false });
    render(<NNArchitecture3D mode="full" />);
    expect(screen.queryByTestId('nn-details-disclosure')).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Network' })).toBeNull();
    expect(screen.getByRole('list', { name: 'Legend' })).toBeVisible();
  });

  it('describes a parameter-free layer', () => {
    const cnn = buildCnn();
    expect(layerSentence(cnn.layers[2], 2, cnn.layers.length)).toBe(
      'Layer 3 of 9: Pool 1, Average pooling 2×2, stride 2. Output 6 × 14 × 14 (channels × height × width), 1,176 values; no parameters.',
    );
  });
});
