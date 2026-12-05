'use client';

import dynamic from 'next/dynamic';
import LazyIsland, { IslandPlaceholder } from '../../src/frameworks/react/components/ui/LazyIsland';

const WebGPUExperiment = dynamic(
  () => import('../../src/frameworks/react/components/canvas/WebGPUExperiment').then((module) => module.WebGPUExperiment),
  { ssr: false },
);
const GaussianSplatGallery = dynamic(
  () => import('../../src/frameworks/react/components/models/GaussianSplatGallery').then((module) => module.GaussianSplatGallery),
  { ssr: false },
);
const WebXRExperiment = dynamic(
  () => import('../../src/frameworks/react/components/canvas/WebXRExperiment').then((module) => module.WebXRExperiment),
  { ssr: false },
);

/**
 * Optional home-page graphics. Imported only when
 * `NEXT_PUBLIC_GRAPHICS_EXPERIMENTS=1`. Each island still waits until it is
 * near the viewport, and each experiment keeps its own static fallback.
 */
export default function GraphicsExperiments() {
  return (
    <>
      <div className="lg:col-span-2">
        <LazyIsland
          placeholder={
            <IslandPlaceholder
              title="WebGPU Renderer Experiment"
              description="Renders with WebGPU where the browser supports it, with a static fallback elsewhere."
              media="aspect-video"
              className="max-w-2xl"
            />
          }
        >
          <WebGPUExperiment />
        </LazyIsland>
      </div>
      <div className="lg:col-span-2">
        <LazyIsland
          placeholder={
            <IslandPlaceholder
              title="Gaussian Splat Gallery"
              description="An opt-in gallery of 3D Gaussian splats; nothing heavy downloads until you choose to load it."
              media="aspect-video"
            />
          }
        >
          <GaussianSplatGallery />
        </LazyIsland>
      </div>
      <div className="lg:col-span-2">
        <LazyIsland
          placeholder={
            <IslandPlaceholder
              title="WebXR Viewing Mode"
              description="An opt-in immersive viewing mode; all navigation stays available with mouse and keyboard."
              media="aspect-video"
              minHeight="34rem"
            />
          }
        >
          <WebXRExperiment />
        </LazyIsland>
      </div>
    </>
  );
}
