import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PointCloud3D, { describePointCloud, initialPointCloudConfig } from '../../../../src/frameworks/react/components/three/pointCloud/PointCloud3D';
import { projectionPath } from '../../../../src/frameworks/react/components/three/pointCloud/PointCloudProjections';
import { runPointCloudPipeline } from '../../../../src/simulations/three/geometry';
import { setupThreeEnvironment } from './helpers/environment';
import { fiberState, resetFiberState } from './helpers/fiberMock';

vi.mock('@react-three/fiber', async () => (await import('./helpers/fiberMock')).fiberModule);
vi.mock('@react-three/drei', async () => (await import('./helpers/fiberMock')).dreiModule);

let restore: (() => void) | undefined;
beforeEach(() => resetFiberState());
afterEach(() => {
  restore?.();
  restore = undefined;
});

describe('PointCloud3D helpers', () => {
  it('reads preset and params, clamping bad values', () => {
    const config = initialPointCloudConfig('torus-mesh', { sampling: 'fps', noise: '9', count: 'abc', k: '2' });
    expect(config).toMatchObject({ shape: 'torus-mesh', sampling: 'fps', noise: 0.15, count: 1200, k: 4 });
    expect(initialPointCloudConfig('nope', { sampling: 'bogus' })).toMatchObject({ shape: 'sphere', sampling: 'none' });
  });

  it('describes sampling, coverage and normal error in words', () => {
    const text = describePointCloud(runPointCloudPipeline({ shape: 'sphere', count: 400, sampling: 'fps', sampleCount: 64 }, () => 0));
    expect(text).toMatch(/^Sphere: 400 points, noise 0\.02\. Farthest-point sample kept 64; every original point is within \d\.\d\d of a kept one\./);
    expect(text).toMatch(/off by \d+\.\d° on average/);
    expect(describePointCloud(runPointCloudPipeline({ shape: 'helix', count: 200 }, () => 0))).toMatch(/no exact reference/);
  });

  it('projects points into squares inside the SVG box', () => {
    const path = projectionPath(
      [
        [1, 0, 0],
        [-1, 0, 0],
      ],
      0,
      1,
      1,
    );
    expect(path.match(/M/g)).toHaveLength(2);
    expect(path).toMatch(/^M151\.2 79\.2h1\.6v1\.6h-1\.6zM7\.2 79\.2/);
  });
});

describe('PointCloud3D', () => {
  it('shows the three 2D projections without WebGL 2', async () => {
    restore = setupThreeEnvironment({ webgl2: false });
    render(<PointCloud3D mode="full" preset="moons" params={{ count: '200' }} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Point clouds and meshes' })).toBeInTheDocument();
    const fallback = await screen.findByTestId('point-cloud-projections');
    expect(within(fallback).getAllByRole('img')).toHaveLength(3);
    expect(within(fallback).getByRole('img', { name: /Front \(x, y\) view of 200 points/ })).toBeInTheDocument();
    expect(screen.queryByTestId('r3f-canvas')).toBeNull();
    expect(screen.getByText(/^Two moons \(3D\): 200 points, noise/)).toBeInTheDocument();
  });

  it('mounts the canvas with WebGL 2, toggles layers and changes shape by keyboard', async () => {
    restore = setupThreeEnvironment({ webgl2: true });
    render(<PointCloud3D mode="embed" />);
    await screen.findByTestId('r3f-canvas');
    expect(screen.getByRole('heading', { level: 3 })).toBeInTheDocument();
    const viewport = screen.getByRole('application', { name: /Point cloud, 3D view/ });
    // Embed mode keeps settings and layer toggles behind a collapsed toolbar toggle.
    const settings = screen.getByRole('button', { name: 'Settings and layers' });
    expect(settings).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Normals' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Shape' })).toBeNull();
    fireEvent.click(settings);
    expect(settings).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('combobox', { name: 'Shape' })).toBeVisible();
    const normals = screen.getByRole('button', { name: 'Normals' });
    expect(normals).toHaveAttribute('aria-pressed', 'false');
    fireEvent.keyDown(viewport, { key: '3' });
    expect(normals).toHaveAttribute('aria-pressed', 'true');
    fireEvent.keyDown(viewport, { key: 'n' });
    expect(await screen.findByText(/^Torus: 1,200 points/)).toBeInTheDocument();
    fireEvent.keyDown(viewport, { key: 'p' });
    fireEvent.keyDown(viewport, { key: 'p' });
    expect(await screen.findByText(/^Torus mesh: 800 vertices/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Wireframe' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText(/Points: fixed by the mesh/)).toBeDisabled();
  });

  it('applies farthest-point sampling from the controls and reports counts and timings', async () => {
    restore = setupThreeEnvironment({ webgl2: false });
    const user = userEvent.setup();
    render(<PointCloud3D mode="full" />);
    await user.selectOptions(screen.getByLabelText('Shape'), 'icosphere');
    await user.click(screen.getByRole('radio', { name: 'Farthest-point sample' }));
    expect(await screen.findByText(/^Icosphere mesh: 642 vertices.*Farthest-point sample kept 256/)).toBeInTheDocument();
    const stats = screen.getByTestId('point-cloud-stats');
    expect(within(stats).getByText('642')).toBeInTheDocument();
    expect(within(stats).getByText('256')).toBeInTheDocument();
    expect(within(stats).getByText(/generate .* normals/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Voxel grid' }));
    expect(screen.getByLabelText(/Voxel size: 0\.30/)).toBeInTheDocument();
  });

  it('offers no motion controls under reduced motion (the scene never animates)', async () => {
    restore = setupThreeEnvironment({ webgl2: true, reducedMotion: true });
    render(<PointCloud3D mode="full" />);
    await screen.findByTestId('r3f-canvas');
    expect(screen.queryByRole('button', { name: /Play motion|Pause motion/ })).toBeNull();
    expect(fiberState.canvasProps?.frameloop).toBe('demand');
  });

  it('shows an error and an empty fallback when the computation fails', async () => {
    restore = setupThreeEnvironment({ webgl2: false });
    const compute = () => {
      throw new Error('out of memory');
    };
    render(<PointCloud3D mode="embed" compute={compute} />);
    expect(screen.getByRole('alert')).toHaveTextContent(/couldn.t be computed \(out of memory\)/);
    expect(await screen.findByText('No points to draw.')).toBeInTheDocument();
    expect(screen.queryByTestId('point-cloud-stats')).toBeNull();
  });
});
