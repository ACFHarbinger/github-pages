'use client';

/**
 * HEAVY (three.js + react-three-fiber). Rendered inside `SceneShell`'s
 * `<Canvas>`; imported only by `LossLandscape3D`, which is itself code-split.
 */

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { pointIndexAt } from '../../../../../simulations/three/optimizers';
import type { Trajectory } from '../../../../../simulations/three/optimizers';
import { buildSurfaceMesh, DEFAULT_LAYOUT, heightTransform, sampleSurface, toWorld } from '../../../../../simulations/three/surfaces';
import type { Surface, Vec2 } from '../../../../../simulations/three/surfaces';
import { useSceneRuntime } from '../shared/SceneRuntime';
import { useDisposable } from '../shared/useDisposable';
import { OPTIMIZER_ENCODING } from './encoding';

interface LossLandscapeSceneProps {
  surface: Surface;
  trajectories: readonly Trajectory[];
  step: number;
  start: Vec2;
}

/** Trajectories float slightly above the surface so they don't z-fight with it. */
const LIFT = 0.05;

/** Surface sample density per tier (Rastrigin's ripples need more). */
export function surfaceResolution(surface: Surface, tier: 'static' | 'reduced' | 'full'): number {
  if (surface.id === 'rastrigin') return tier === 'full' ? 128 : 88;
  return tier === 'full' ? 96 : 56;
}

function srgbToLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function createMarkerGeometries() {
  const geometries = {
    circle: new THREE.SphereGeometry(0.09, 16, 12),
    square: new THREE.BoxGeometry(0.15, 0.15, 0.15),
    diamond: new THREE.OctahedronGeometry(0.12),
    start: new THREE.TorusGeometry(0.12, 0.025, 8, 24),
    minimum: new THREE.OctahedronGeometry(0.07),
  };
  return {
    ...geometries,
    dispose() {
      Object.values(geometries).forEach((geometry) => geometry.dispose());
    },
  };
}

function TrajectoryLine({
  trajectory,
  positions,
  step,
  color,
}: {
  trajectory: Trajectory;
  positions: Float32Array;
  step: number;
  color: string;
}) {
  const { invalidate } = useSceneRuntime();
  const encoding = OPTIMIZER_ENCODING[trajectory.kind];
  const line = useDisposable(() => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = encoding.dash
      ? new THREE.LineDashedMaterial({ color, dashSize: encoding.dash === '7 4' ? 0.14 : 0.05, gapSize: 0.07, depthTest: false, transparent: true })
      : new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true });
    const object = new THREE.Line(geometry, material);
    object.computeLineDistances();
    object.renderOrder = 2;
    return {
      object,
      dispose() {
        geometry.dispose();
        material.dispose();
      },
    };
  }, [positions, color, encoding.dash]);

  const count = pointIndexAt(trajectory, step) + 1;
  useEffect(() => {
    line.object.geometry.setDrawRange(0, count);
    invalidate();
  }, [line, count, invalidate]);

  return <primitive object={line.object} />;
}

export function LossLandscapeScene({ surface, trajectories, step, start }: LossLandscapeSceneProps) {
  const { palette, dark, tier, invalidate } = useSceneRuntime();
  const resolution = surfaceResolution(surface, tier);
  const sample = useMemo(() => sampleSurface(surface, resolution), [surface, resolution]);
  const transform = useMemo(() => heightTransform(surface, sample), [surface, sample]);

  const geometry = useDisposable(() => {
    const data = buildSurfaceMesh(surface, sample, { low: palette.surfaceLow, high: palette.surfaceHigh });
    const result = new THREE.BufferGeometry();
    result.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    // The ramp is in sRGB; three.js expects linear vertex colours.
    for (let i = 0; i < data.colors.length; i += 1) data.colors[i] = srgbToLinear(data.colors[i]);
    result.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
    result.setIndex(new THREE.BufferAttribute(data.indices, 1));
    result.computeVertexNormals();
    return result;
  }, [surface, sample, palette.surfaceLow, palette.surfaceHigh]);

  const markers = useDisposable(createMarkerGeometries, []);

  const world = useMemo(
    () =>
      trajectories.map((trajectory) => {
        const positions = new Float32Array(trajectory.points.length * 3);
        trajectory.points.forEach((point, index) => {
          const [x, y, z] = toWorld(surface.domain, transform, point, trajectory.values[index], DEFAULT_LAYOUT);
          positions.set([x, y + LIFT, z], index * 3);
        });
        return positions;
      }),
    [trajectories, surface.domain, transform],
  );

  const startPosition = useMemo(() => {
    const [x, y, z] = toWorld(surface.domain, transform, start, surface.f(start[0], start[1]), DEFAULT_LAYOUT);
    return [x, y + LIFT, z] as [number, number, number];
  }, [surface, transform, start]);

  const minimaPositions = useMemo(
    () =>
      surface.minima.map((point) => {
        const [x, y, z] = toWorld(surface.domain, transform, point, surface.f(point[0], point[1]), DEFAULT_LAYOUT);
        return [x, y + LIFT, z] as [number, number, number];
      }),
    [surface, transform],
  );

  // Geometry changes while frameloop is "demand" need an explicit frame.
  useEffect(() => {
    invalidate();
  }, [geometry, world, step, invalidate]);

  const half = DEFAULT_LAYOUT.size / 2;
  const frame = useDisposable(() => {
    const corners = [
      [-half, 0, -half],
      [half, 0, -half],
      [half, 0, half],
      [-half, 0, half],
    ].flat();
    const result = new THREE.BufferGeometry();
    result.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    return result;
  }, [half]);

  return (
    <>
      <ambientLight intensity={dark ? 0.6 : 0.8} />
      <directionalLight position={[4, 9, 6]} intensity={dark ? 1.0 : 1.2} />
      <mesh geometry={geometry}>
        <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.85} metalness={0} />
      </mesh>
      <lineLoop geometry={frame}>
        <lineBasicMaterial color={palette.edge} />
      </lineLoop>
      {minimaPositions.map((position) => (
        <mesh key={position.join(',')} position={position} geometry={markers.minimum} renderOrder={3}>
          <meshBasicMaterial color={palette.highlight} depthTest={false} transparent />
        </mesh>
      ))}
      <mesh position={startPosition} geometry={markers.start} rotation={[Math.PI / 2, 0, 0]} renderOrder={3}>
        <meshBasicMaterial color={palette.highlight} depthTest={false} transparent />
      </mesh>
      {trajectories.map((trajectory, index) => {
        const encoding = OPTIMIZER_ENCODING[trajectory.kind];
        const color = palette.series[encoding.series];
        const positions = world[index];
        const current = pointIndexAt(trajectory, step);
        return (
          <group key={trajectory.kind}>
            <TrajectoryLine trajectory={trajectory} positions={positions} step={step} color={color} />
            <mesh
              position={[positions[current * 3], positions[current * 3 + 1], positions[current * 3 + 2]]}
              geometry={markers[encoding.marker]}
              renderOrder={4}
            >
              <meshBasicMaterial color={color} depthTest={false} transparent />
            </mesh>
          </group>
        );
      })}
    </>
  );
}

export default LossLandscapeScene;
