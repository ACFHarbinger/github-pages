'use client';

/**
 * HEAVY (three.js + react-three-fiber). Rendered inside `SceneShell`'s
 * `<Canvas>`; imported only by `PointCloud3D`, which is itself code-split.
 */

import { useEffect } from 'react';
import * as THREE from 'three';
import type { PipelineResult } from '../../../../../simulations/three/geometry';
import { useSceneRuntime } from '../shared/SceneRuntime';
import { useDisposable } from '../shared/useDisposable';

export interface PointCloudDisplay {
  points: boolean;
  edges: boolean;
  normals: boolean;
}

interface PointCloudSceneProps {
  result: PipelineResult;
  display: PointCloudDisplay;
}

/** Normals drawn on the reduced tier are capped so the line count stays small. */
const REDUCED_MAX_NORMALS = 400;
const NORMAL_LENGTH = 0.18;

function pointGeometry(result: PipelineResult, colors: readonly [string, string]) {
  const positions = new Float32Array(result.points.length * 3);
  const vertexColors = new Float32Array(result.points.length * 3);
  const a = new THREE.Color(colors[0]);
  const b = new THREE.Color(colors[1]);
  result.points.forEach((p, i) => {
    positions.set(p, i * 3);
    const c = result.labels && result.labels[i] === 1 ? b : a;
    vertexColors.set([c.r, c.g, c.b], i * 3);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(vertexColors, 3));
  return geometry;
}

function edgeGeometry(result: PipelineResult) {
  const values = new Float32Array(result.edges.length * 6);
  result.edges.forEach(([i, j], e) => {
    values.set(result.points[i], e * 6);
    values.set(result.points[j], e * 6 + 3);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(values, 3));
  return geometry;
}

function normalGeometry(result: PipelineResult, limit: number) {
  const count = Math.min(limit, result.points.length);
  const stride = result.points.length / Math.max(1, count);
  const values = new Float32Array(count * 6);
  for (let s = 0; s < count; s += 1) {
    const i = Math.floor(s * stride);
    const p = result.points[i];
    const n = result.estimatedNormals[i];
    values.set(p, s * 6);
    values.set([p[0] + n[0] * NORMAL_LENGTH, p[1] + n[1] * NORMAL_LENGTH, p[2] + n[2] * NORMAL_LENGTH], s * 6 + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(values, 3));
  return geometry;
}

export function PointCloudScene({ result, display }: PointCloudSceneProps) {
  const { palette, tier, invalidate } = useSceneRuntime();
  const points = useDisposable(() => pointGeometry(result, [palette.series[0], palette.series[1]]), [result, palette]);
  const edges = useDisposable(() => edgeGeometry(result), [result]);
  const normalLimit = tier === 'reduced' ? REDUCED_MAX_NORMALS : Infinity;
  const normals = useDisposable(() => normalGeometry(result, normalLimit), [result, normalLimit]);

  // frameloop is "demand" while idle: draw once after every change.
  useEffect(() => {
    invalidate();
  }, [points, edges, normals, display, invalidate]);

  const pointSize = result.points.length > 1500 ? 0.04 : result.points.length > 400 ? 0.055 : 0.08;

  return (
    <>
      {display.points ? (
        <points geometry={points}>
          <pointsMaterial size={pointSize} vertexColors sizeAttenuation />
        </points>
      ) : null}
      {display.edges ? (
        <lineSegments geometry={edges}>
          <lineBasicMaterial color={palette.edge} transparent opacity={result.edgeKind === 'mesh' ? 0.8 : 0.45} />
        </lineSegments>
      ) : null}
      {display.normals ? (
        <lineSegments geometry={normals}>
          <lineBasicMaterial color={palette.series[2]} />
        </lineSegments>
      ) : null}
    </>
  );
}

export default PointCloudScene;
