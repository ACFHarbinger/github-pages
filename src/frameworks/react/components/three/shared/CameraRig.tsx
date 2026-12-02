'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useLayoutEffect } from 'react';
import type { MutableRefObject } from 'react';
import { narrowViewportFactor, orbitToPosition, wrapAngle } from '../../../../../simulations/three/orbit';
import type { OrbitState } from '../../../../../simulations/three/orbit';

interface CameraRigProps {
  orbitRef: MutableRefObject<OrbitState>;
  /** True while the visitor drags; auto-rotation holds still meanwhile. */
  holdRef?: MutableRefObject<boolean>;
  /** Radians per second added to the azimuth while `playing`. */
  autoRotate: number;
  playing: boolean;
}

/**
 * HEAVY (imports @react-three/fiber). Rendered by `SceneShell` inside the
 * `<Canvas>`: copies the shared orbit state onto the default camera before
 * every frame. Keyboard and pointer input mutate `orbitRef` and call
 * `invalidate()`, so this works with `frameloop="demand"`.
 */
export function CameraRig({ orbitRef, holdRef, autoRotate, playing }: CameraRigProps) {
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  const aspect = useThree((state) => state.size.width / Math.max(1, state.size.height));
  const factor = narrowViewportFactor(aspect);

  const apply = useCallback(() => {
    const orbit = orbitRef.current;
    const [x, y, z] = orbitToPosition(factor === 1 ? orbit : { ...orbit, distance: orbit.distance * factor });
    camera.position.set(x, y, z);
    camera.lookAt(orbit.target[0], orbit.target[1], orbit.target[2]);
    camera.updateMatrixWorld();
  }, [camera, orbitRef, factor]);

  useLayoutEffect(() => {
    apply();
    invalidate();
  }, [apply, invalidate]);

  useFrame((_, delta) => {
    if (playing && autoRotate !== 0 && !holdRef?.current) {
      orbitRef.current.azimuth = wrapAngle(orbitRef.current.azimuth + autoRotate * Math.min(delta, 0.1));
    }
    apply();
  });

  return null;
}
