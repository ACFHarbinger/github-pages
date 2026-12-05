'use client';

/**
 * HEAVY (three.js + react-three-fiber + drei). Rendered inside `SceneShell`'s
 * `<Canvas>`; imported only by `NNArchitecture3D`, which is itself code-split.
 */

import { Html } from '@react-three/drei/web/Html';
import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { formatShape, layoutBlocks } from '../../../../../simulations/three/architectures';
import type { Architecture, BlockLayout, Layer } from '../../../../../simulations/three/architectures';
import type { ScenePalette } from '../shared/palette';
import { useSceneRuntime } from '../shared/SceneRuntime';
import { useDisposable } from '../shared/useDisposable';
import { familyStyle } from './familyStyle';

interface NNArchitectureSceneProps {
  architecture: Architecture;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

const unitBox = () => {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const edges = new THREE.EdgesGeometry(box);
  return {
    box,
    edges,
    dispose() {
      box.dispose();
      edges.dispose();
    },
  };
};

function Block({
  layer,
  block,
  geometry,
  palette,
  selected,
  dimmed,
  onSelect,
}: {
  layer: Layer;
  block: BlockLayout;
  geometry: ReturnType<typeof unitBox>;
  palette: ScenePalette;
  selected: boolean;
  dimmed: boolean;
  onSelect: (id: string) => void;
}) {
  const style = familyStyle(layer.family, palette);
  const scale: [number, number, number] = [block.dims.depth, block.dims.height, block.dims.width];
  const opacity = dimmed ? Math.min(style.opacity, 0.25) : style.opacity;
  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    onSelect(layer.id);
  };
  return (
    <group position={[block.x, 0, 0]}>
      <mesh
        geometry={geometry.box}
        scale={scale}
        onClick={handleClick}
        onPointerOver={(event) => {
          event.stopPropagation();
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = '';
        }}
      >
        <meshStandardMaterial color={style.color} transparent={opacity < 1} opacity={opacity} roughness={0.6} depthWrite={opacity >= 1} />
      </mesh>
      {style.outline || selected ? (
        <lineSegments geometry={geometry.edges} scale={selected ? scale.map((v) => v * 1.06) as [number, number, number] : scale}>
          <lineBasicMaterial color={selected ? palette.highlight : style.color} transparent={dimmed} opacity={dimmed ? 0.35 : 1} />
        </lineSegments>
      ) : null}
    </group>
  );
}

export function NNArchitectureScene({ architecture, selectedId, onSelect }: NNArchitectureSceneProps) {
  const { palette, dark, dispatchOrbit, invalidate } = useSceneRuntime();
  const geometry = useDisposable(unitBox, []);
  const blocks = useMemo(() => layoutBlocks(architecture.layers), [architecture]);

  const connectors = useDisposable(() => {
    const values: number[] = [];
    for (let i = 1; i < blocks.length; i += 1) {
      const a = blocks[i - 1];
      const b = blocks[i];
      values.push(a.x + a.dims.depth / 2, 0, 0, b.x - b.dims.depth / 2, 0, 0);
    }
    const result = new THREE.BufferGeometry();
    result.setAttribute('position', new THREE.Float32BufferAttribute(values, 3));
    return result;
  }, [blocks]);

  const selectedIndex = selectedId ? architecture.layers.findIndex((layer) => layer.id === selectedId) : -1;
  const selectedBlock = selectedIndex >= 0 ? blocks[selectedIndex] : null;
  const selectedX = selectedBlock ? selectedBlock.x : 0;

  // Glide the orbit target to the selected block.
  useEffect(() => {
    dispatchOrbit({ type: 'setTarget', target: [selectedX, 0, 0] });
  }, [selectedX, dispatchOrbit]);

  useEffect(() => {
    invalidate();
  }, [architecture, selectedId, dark, invalidate]);

  useEffect(
    () => () => {
      document.body.style.cursor = '';
    },
    [],
  );

  const labelColors = dark ? 'border-slate-700 bg-slate-900/90 text-slate-100' : 'border-slate-200 bg-white/95 text-slate-800';
  const selectedLayer = selectedIndex >= 0 ? architecture.layers[selectedIndex] : null;

  return (
    <>
      <ambientLight intensity={dark ? 0.6 : 0.8} />
      <directionalLight position={[3, 8, 6]} intensity={dark ? 1.0 : 1.2} />
      <lineSegments geometry={connectors}>
        <lineBasicMaterial color={palette.edge} />
      </lineSegments>
      {architecture.layers.map((layer, index) => (
        <Block
          key={`${architecture.id}-${layer.id}`}
          layer={layer}
          block={blocks[index]}
          geometry={geometry}
          palette={palette}
          selected={layer.id === selectedId}
          dimmed={selectedId !== null && layer.id !== selectedId}
          onSelect={onSelect}
        />
      ))}
      {selectedLayer && selectedBlock ? (
        <Html position={[selectedBlock.x, selectedBlock.dims.height / 2 + 0.45, 0]} center zIndexRange={[20, 0]}>
          <span aria-hidden="true" className={`pointer-events-none whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium shadow-sm ${labelColors}`}>
            {selectedLayer.name} · {formatShape(selectedLayer.shape)}
          </span>
        </Html>
      ) : null}
    </>
  );
}

export default NNArchitectureScene;
