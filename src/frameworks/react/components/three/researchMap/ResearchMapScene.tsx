'use client';

/**
 * HEAVY (three.js + react-three-fiber + drei). Rendered inside `SceneShell`'s
 * `<Canvas>`; imported only by `ResearchMap3D`, which is itself code-split.
 */

import { Html } from '@react-three/drei/web/Html';
import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { ResearchMapGraph, ResearchMapNode, ResearchMapNodeKind } from '../../../../../simulations/three/researchGraph';
import type { Vec3 } from '../../../../../simulations/three/vec3';
import type { ScenePalette } from '../shared/palette';
import { useSceneRuntime } from '../shared/SceneRuntime';
import { useDisposable } from '../shared/useDisposable';

interface ResearchMapSceneProps {
  graph: ResearchMapGraph;
  positions: Readonly<Record<string, Vec3>>;
  selectedId: string | null;
  /** Selected node plus its neighbours (empty = no focus, everything at full strength). */
  focusIds: ReadonlySet<string>;
  onSelect: (id: string) => void;
}

/** Shape per kind, so colour is never the only cue. */
function createGeometries() {
  const geometries: Record<ResearchMapNodeKind, THREE.BufferGeometry> = {
    topic: new THREE.IcosahedronGeometry(0.42, 1),
    writing: new THREE.SphereGeometry(0.22, 16, 12),
    project: new THREE.BoxGeometry(0.36, 0.36, 0.36),
    demo: new THREE.OctahedronGeometry(0.3),
    tag: new THREE.TetrahedronGeometry(0.17),
  };
  return {
    ...geometries,
    dispose() {
      Object.values(geometries).forEach((geometry) => geometry.dispose());
    },
  };
}

export function nodeColor(kind: ResearchMapNodeKind, palette: ScenePalette): string {
  switch (kind) {
    case 'writing':
      return palette.series[0];
    case 'project':
      return palette.series[1];
    case 'demo':
      return palette.series[2];
    case 'topic':
      return palette.edgeActive;
    default:
      return palette.neutral;
  }
}

function segmentGeometry(graph: ResearchMapGraph, positions: Readonly<Record<string, Vec3>>, keep: (source: string, target: string) => boolean) {
  const values: number[] = [];
  for (const edge of graph.edges) {
    const a = positions[edge.source];
    const b = positions[edge.target];
    if (!a || !b || !keep(edge.source, edge.target)) continue;
    values.push(a[0], a[1], a[2], b[0], b[1], b[2]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(values, 3));
  return geometry;
}

function NodeMesh({
  node,
  position,
  geometry,
  color,
  dimmed,
  selected,
  onSelect,
}: {
  node: ResearchMapNode;
  position: Vec3;
  geometry: THREE.BufferGeometry;
  color: string;
  dimmed: boolean;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    onSelect(node.id);
  };
  return (
    <mesh
      position={position as [number, number, number]}
      geometry={geometry}
      scale={selected ? 1.45 : 1}
      onClick={handleClick}
      onPointerOver={(event) => {
        event.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = '';
      }}
    >
      <meshStandardMaterial color={color} roughness={0.55} metalness={0.05} transparent={dimmed} opacity={dimmed ? 0.22 : 1} />
    </mesh>
  );
}

const labelClass =
  'pointer-events-none whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium shadow-sm';

export function ResearchMapScene({ graph, positions, selectedId, focusIds, onSelect }: ResearchMapSceneProps) {
  const { palette, dark, dispatchOrbit } = useSceneRuntime();
  const geometries = useDisposable(createGeometries, []);
  const hasFocus = focusIds.size > 0;

  const baseEdges = useDisposable(
    () => segmentGeometry(graph, positions, (a, b) => !(selectedId && (a === selectedId || b === selectedId))),
    [graph, positions, selectedId],
  );
  const activeEdges = useDisposable(
    () => segmentGeometry(graph, positions, (a, b) => Boolean(selectedId) && (a === selectedId || b === selectedId)),
    [graph, positions, selectedId],
  );

  // Glide the orbit target to the selection (the camera keeps its angle and distance).
  const selectedPosition = selectedId ? positions[selectedId] : undefined;
  useEffect(() => {
    dispatchOrbit({ type: 'setTarget', target: selectedPosition ?? [0, 0, 0] });
  }, [selectedPosition, dispatchOrbit]);

  // A node under the pointer at unmount would otherwise leave the cursor stuck.
  useEffect(() => () => {
    document.body.style.cursor = '';
  }, []);

  const labelled = useMemo(
    () => graph.nodes.filter((node) => node.kind === 'topic' || node.id === selectedId),
    [graph.nodes, selectedId],
  );
  const labelColors = dark
    ? 'border-slate-700 bg-slate-900/85 text-slate-100'
    : 'border-slate-200 bg-white/90 text-slate-800';

  return (
    <>
      <ambientLight intensity={dark ? 0.55 : 0.75} />
      <directionalLight position={[6, 10, 8]} intensity={dark ? 1.1 : 1.3} />
      <lineSegments geometry={baseEdges}>
        <lineBasicMaterial color={palette.edge} transparent opacity={hasFocus ? 0.18 : 0.55} />
      </lineSegments>
      <lineSegments geometry={activeEdges}>
        <lineBasicMaterial color={palette.edgeActive} />
      </lineSegments>
      {graph.nodes.map((node) => {
        const position = positions[node.id];
        if (!position) return null;
        return (
          <NodeMesh
            key={node.id}
            node={node}
            position={position}
            geometry={geometries[node.kind]}
            color={nodeColor(node.kind, palette)}
            dimmed={hasFocus && !focusIds.has(node.id)}
            selected={node.id === selectedId}
            onSelect={onSelect}
          />
        );
      })}
      {labelled.map((node) => {
        const position = positions[node.id];
        if (!position) return null;
        const selected = node.id === selectedId;
        return (
          <Html key={node.id} position={[position[0], position[1] + (node.kind === 'topic' ? 0.7 : 0.5), position[2]]} center zIndexRange={[20, 0]}>
            <span aria-hidden="true" className={`${labelClass} ${labelColors} ${selected ? 'ring-2 ring-sky-500' : ''}`}>
              {node.shortLabel}
            </span>
          </Html>
        );
      })}
    </>
  );
}

export default ResearchMapScene;
