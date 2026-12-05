'use client';

/*
 * Home page islands, loaded after they scroll near the viewport.
 *
 * Each island is a `next/dynamic` import with `ssr: false` wrapped in
 * LazyIsland, so its code is not part of the home page's initial JS. The
 * server-rendered HTML carries a static placeholder of the same size with the
 * island's heading and one-line summary, so the page reads the same without JS.
 */

import dynamic from 'next/dynamic';
import LazyIsland, { IslandPlaceholder } from '../../src/frameworks/react/components/ui/LazyIsland';

function HeroModelPlaceholder() {
  return (
    <div className="hero-model">
      <div className="hero-model__halo" aria-hidden="true" />
      <div className="hero-model__fallback" role="img" aria-label="Faceted research model static preview">
        ◇
      </div>
      <div className="hero-model__label" aria-hidden="true">
        <span /> Live research object
      </div>
    </div>
  );
}

const HeroModel = dynamic(() => import('../../src/frameworks/react/components/models/HeroModel'), {
  ssr: false,
  loading: () => <HeroModelPlaceholder />,
});
const FleetRouteMap = dynamic(() => import('../../src/frameworks/react/components/maps/FleetRouteMap'), { ssr: false });
const FleetRouteCanvas = dynamic(() => import('../../src/frameworks/react/components/canvas/FleetRouteCanvas'), { ssr: false });
const AudioSpectrum = dynamic(() => import('../../src/frameworks/react/components/audio/AudioSpectrum'), { ssr: false });
const MediaReel = dynamic(() => import('../../src/frameworks/react/components/video/MediaReel'), { ssr: false });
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
const StarfieldWrapper = dynamic(
  () => import('../../src/frameworks/astro/components/StarfieldWrapper').then((module) => module.StarfieldWrapper),
  { ssr: false },
);
const AureliaWrapper = dynamic(
  () => import('../../src/frameworks/aurelia/components/AureliaWrapper').then((module) => module.AureliaWrapper),
  { ssr: false },
);

export function HeroModelIsland() {
  return (
    <LazyIsland placeholder={<HeroModelPlaceholder />} rootMargin="0px">
      <HeroModel />
    </LazyIsland>
  );
}

export function FleetRouteMapIsland() {
  const placeholder = (
    <IslandPlaceholder
      title="Fleet coverage map"
      headingLevel={2}
      description="Select a stop to inspect a routing scenario."
      media="aspect-[1.7]"
      className="min-h-full"
    />
  );
  return (
    <LazyIsland placeholder={placeholder}>
      <FleetRouteMap />
    </LazyIsland>
  );
}

export function FleetRouteCanvasIsland() {
  const placeholder = (
    <IslandPlaceholder
      title="Fleet route canvas"
      description="Two illustrative recycling truck routes connecting a depot and collection points."
      media="h-44"
    />
  );
  return (
    <LazyIsland placeholder={placeholder}>
      <FleetRouteCanvas />
    </LazyIsland>
  );
}

export function AudioSpectrumIsland() {
  const placeholder = (
    <IslandPlaceholder
      title="Audio feature extractor"
      headingLevel={2}
      description="A visual companion for signal-processing experiments."
      media="h-28"
    />
  );
  return (
    <LazyIsland placeholder={placeholder}>
      <AudioSpectrum />
    </LazyIsland>
  );
}

export function MediaReelIsland() {
  const placeholder = (
    <IslandPlaceholder
      title="Media reel"
      headingLevel={2}
      description="A video slot for research explainers and game-world development logs."
      media="aspect-video"
    />
  );
  return (
    <LazyIsland placeholder={placeholder}>
      <MediaReel />
    </LazyIsland>
  );
}

export function WebGPUExperimentIsland() {
  const placeholder = (
    <IslandPlaceholder
      title="WebGPU Renderer Experiment"
      description="Renders with WebGPU where the browser supports it, with a static fallback elsewhere."
      media="aspect-video"
      className="max-w-2xl"
    />
  );
  return (
    <LazyIsland placeholder={placeholder}>
      <WebGPUExperiment />
    </LazyIsland>
  );
}

export function GaussianSplatGalleryIsland() {
  const placeholder = (
    <IslandPlaceholder
      title="Gaussian Splat Gallery"
      description="An opt-in gallery of 3D Gaussian splats; nothing heavy downloads until you choose to load it."
      media="aspect-video"
    />
  );
  return (
    <LazyIsland placeholder={placeholder}>
      <GaussianSplatGallery />
    </LazyIsland>
  );
}

export function WebXRExperimentIsland() {
  const placeholder = (
    <IslandPlaceholder
      title="WebXR Viewing Mode"
      description="An opt-in immersive viewing mode; all navigation stays available with mouse and keyboard."
      media="aspect-video"
      minHeight="34rem"
    />
  );
  return (
    <LazyIsland placeholder={placeholder}>
      <WebXRExperiment />
    </LazyIsland>
  );
}

export function StarfieldIsland() {
  const placeholder = (
    <IslandPlaceholder title="Astro Starfield" description="An Astro island embedded in a frame." minHeight="334px" />
  );
  return (
    <LazyIsland placeholder={placeholder}>
      <StarfieldWrapper />
    </LazyIsland>
  );
}

export function AureliaIsland() {
  const placeholder = (
    <IslandPlaceholder
      title="Optimization simulation"
      headingLevel={2}
      description="The convergence simulation, rendered by an Aurelia island."
      minHeight="150px"
    />
  );
  return (
    <LazyIsland placeholder={placeholder}>
      <AureliaWrapper />
    </LazyIsland>
  );
}
