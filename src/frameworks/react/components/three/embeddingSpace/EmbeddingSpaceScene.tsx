'use client';

/**
 * HEAVY (three.js + react-three-fiber + drei). Rendered inside `SceneShell`'s
 * `<Canvas>`; imported only by `EmbeddingSpace3D`, which is itself code-split.
 */

import { Html } from '@react-three/drei/web/Html';
import { useFrame } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { EmbeddingSpace, EmbeddingWord } from '../../../../../simulations/three/embeddings';
import { lerp } from '../../../../../simulations/three/vec3';
import type { Vec3 } from '../../../../../simulations/three/vec3';
import { useSceneRuntime } from '../shared/SceneRuntime';
import { useDisposable } from '../shared/useDisposable';
import { themeFill } from './EmbeddingGlyph';
import type { ThemeKey } from './EmbeddingGlyph';

/** Where the camera should look (and from how far). `key` changes for every request. */
export interface CameraGoal {
  key: number;
  target: Vec3;
  distance: number;
}

/** Shape per theme so colour is never the only cue (matches the legend in EmbeddingSpace3D). */
function createGeometries() {
  const geometries: Record<ThemeKey, THREE.BufferGeometry> = {
    kitchen: new THREE.SphereGeometry(0.17, 16, 12),
    weather: new THREE.BoxGeometry(0.28, 0.28, 0.28),
    sea: new THREE.OctahedronGeometry(0.22),
    shared: new THREE.TetrahedronGeometry(0.16),
  };
  return {
    ...geometries,
    dispose() {
      Object.values(geometries).forEach((g) => g.dispose());
    },
  };
}


const GLIDE_SECONDS = 1.4;
const TOUR_DWELL_SECONDS = 3.5;

function ease(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/**
 * Moves the orbit target and distance. User requests (`goal`) glide, or jump
 * under reduced motion. While the shell is playing, the camera also tours
 * the `stops` in order (the fly-through); it never tours under reduced motion
 * because `EmbeddingSpace3D` doesn't offer Play there.
 */
function FlyController({ goal, stops }: { goal: CameraGoal | null; stops: readonly CameraGoal[] }) {
  const { playing, reducedMotion, dispatchOrbit, getOrbit, invalidate } = useSceneRuntime();
  const glide = useRef<{ from: Vec3; fromDistance: number; to: Vec3; toDistance: number; t: number } | null>(null);
  const tour = useRef({ clock: 0, index: -1 });

  const start = (target: Vec3, distance: number) => {
    if (reducedMotion) {
      glide.current = null;
      dispatchOrbit({ type: 'set', state: { target, distance } });
      return;
    }
    const orbit = getOrbit();
    glide.current = { from: orbit.target, fromDistance: orbit.distance, to: target, toDistance: distance, t: 0 };
    invalidate();
  };
  const startRef = useRef(start);
  startRef.current = start;

  useEffect(() => {
    if (goal) startRef.current(goal.target, goal.distance);
    else glide.current = null;
  }, [goal]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    if (playing && stops.length > 0 && !glide.current) {
      tour.current.clock += dt;
      if (tour.current.index < 0 || tour.current.clock >= TOUR_DWELL_SECONDS) {
        tour.current.clock = 0;
        tour.current.index = (tour.current.index + 1) % stops.length;
        const stop = stops[tour.current.index];
        startRef.current(stop.target, stop.distance);
      }
    }
    const g = glide.current;
    if (!g) return;
    g.t = Math.min(1, g.t + dt / GLIDE_SECONDS);
    const e = ease(g.t);
    dispatchOrbit({ type: 'set', state: { target: lerp(g.from, g.to, e), distance: g.fromDistance + (g.toDistance - g.fromDistance) * e } });
    if (g.t >= 1) glide.current = null;
  });

  return null;
}

interface EmbeddingSpaceSceneProps {
  space: EmbeddingSpace;
  selectedIndex: number | null;
  /** Selected word plus its neighbours (empty = nothing dimmed). */
  focus: ReadonlySet<number>;
  neighborIndices: readonly number[];
  goal: CameraGoal | null;
  tourStops: readonly CameraGoal[];
  onSelect: (index: number) => void;
}

const labelClass = 'pointer-events-none whitespace-nowrap rounded-full px-1.5 py-0.5 text-[10px] font-medium';

function WordMesh({
  word,
  geometry,
  color,
  dimmed,
  selected,
  onSelect,
}: {
  word: EmbeddingWord;
  geometry: THREE.BufferGeometry;
  color: string;
  dimmed: boolean;
  selected: boolean;
  onSelect: (index: number) => void;
}) {
  return (
    <mesh
      position={word.position as [number, number, number]}
      geometry={geometry}
      scale={selected ? 1.6 : 1}
      onClick={(event: ThreeEvent<MouseEvent>) => {
        event.stopPropagation();
        onSelect(word.index);
      }}
      onPointerOver={(event) => {
        event.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = '';
      }}
    >
      <meshStandardMaterial color={color} roughness={0.5} transparent={dimmed} opacity={dimmed ? 0.2 : 1} />
    </mesh>
  );
}

export function EmbeddingSpaceScene({ space, selectedIndex, focus, neighborIndices, goal, tourStops, onSelect }: EmbeddingSpaceSceneProps) {
  const { palette, dark, invalidate } = useSceneRuntime();
  const geometries = useDisposable(createGeometries, []);
  const links = useDisposable(() => {
    const values: number[] = [];
    const from = selectedIndex === null ? undefined : space.words[selectedIndex];
    if (from) {
      for (const i of neighborIndices) {
        const to = space.words[i];
        if (to) values.push(...from.position, ...to.position);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(values, 3));
    return geometry;
  }, [space, selectedIndex, neighborIndices]);

  useEffect(() => {
    invalidate();
  }, [links, focus, palette, invalidate]);

  useEffect(
    () => () => {
      document.body.style.cursor = '';
    },
    [],
  );

  const hasFocus = focus.size > 0;
  const labelColors = dark ? 'bg-slate-900/80 text-slate-100' : 'bg-white/85 text-slate-800';

  return (
    <>
      <ambientLight intensity={dark ? 0.6 : 0.8} />
      <directionalLight position={[6, 9, 7]} intensity={dark ? 1.1 : 1.25} />
      <FlyController goal={goal} stops={tourStops} />
      <lineSegments geometry={links}>
        <lineBasicMaterial color={palette.edgeActive} />
      </lineSegments>
      {space.words.map((word) => (
        <WordMesh
          key={word.index}
          word={word}
          geometry={geometries[word.theme]}
          color={themeFill(word.theme, palette)}
          dimmed={hasFocus && !focus.has(word.index)}
          selected={word.index === selectedIndex}
          onSelect={onSelect}
        />
      ))}
      {space.words.map((word) => {
        const inFocus = !hasFocus || focus.has(word.index);
        const selected = word.index === selectedIndex;
        return (
          <Html key={word.index} position={[word.position[0], word.position[1] + 0.32, word.position[2]]} center zIndexRange={[20, 0]}>
            <span
              aria-hidden="true"
              className={`${labelClass} ${labelColors} ${selected ? 'ring-2 ring-sky-500' : ''}`}
              style={{ opacity: inFocus ? 1 : 0.25 }}
            >
              {word.word}
            </span>
          </Html>
        );
      })}
    </>
  );
}

export default EmbeddingSpaceScene;
