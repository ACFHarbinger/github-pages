import { correlationMatrix } from '@/src/utils/stats/correlation';
import { mean } from '@/src/utils/stats/descriptive';
import { mulberry32, normalSample } from '@/src/utils/stats/random';
import { simpleLinearRegression } from '@/src/utils/stats/regression';
import { IRIS, IRIS_FEATURES, IRIS_SPECIES } from '@/src/utils/stats/datasets/iris';

/**
 * Sample data for the chart-kit gallery. Everything except the line chart is
 * Fisher's Iris data (real, public, cited in IRIS_SOURCE). The line chart is
 * SYNTHETIC (seeded) and labelled as such in the UI: it is not a measured
 * training result.
 */

export interface SyntheticCurve {
  id: string;
  label: string;
  points: { x: number; y: number }[];
}

/** Seeded, illustrative "loss-like" decay curves: y = a·exp(−t/τ) + b + noise. */
export function syntheticCurves(seed = 7, steps = 40): SyntheticCurve[] {
  const rng = mulberry32(seed);
  const specs = [
    { id: 'a', label: 'Curve A', a: 2.2, tau: 6, b: 0.35 },
    { id: 'b', label: 'Curve B', a: 2.0, tau: 12, b: 0.25 },
    { id: 'c', label: 'Curve C', a: 2.4, tau: 3.5, b: 0.55 },
  ];
  return specs.map((s) => ({
    id: s.id,
    label: s.label,
    points: Array.from({ length: steps }, (_, t) => ({
      x: t + 1,
      y: Math.max(0, s.a * Math.exp(-t / s.tau) + s.b + normalSample(rng, 0, 0.03)),
    })),
  }));
}

export const irisScatter = IRIS.map((r, i) => ({ x: r.petalLength, y: r.petalWidth, group: r.species, label: `Flower ${i + 1}` }));

export function irisPetalFit() {
  return simpleLinearRegression(
    IRIS.map((r) => r.petalLength),
    IRIS.map((r) => r.petalWidth),
    'petal length',
  );
}

export const irisMeanPetalLength = IRIS_SPECIES.map((s) => ({
  label: s,
  value: mean(IRIS.filter((r) => r.species === s).map((r) => r.petalLength)),
}));

export const irisSepalLengths = IRIS.map((r) => r.sepalLength);

export const irisFeatureLabels = IRIS_FEATURES.map((f) => f.label);

export function irisCorrelation(): number[][] {
  return correlationMatrix(IRIS_FEATURES.map((f) => IRIS.map((r) => r[f.id])), 'pearson').r;
}

export const irisPetalLengthBySpecies = IRIS_SPECIES.map((s) => ({
  label: s,
  values: IRIS.filter((r) => r.species === s).map((r) => r.petalLength),
}));

export const irisMatrixRows = IRIS.map((r) => IRIS_FEATURES.map((f) => r[f.id]));
export const irisSpeciesOf = IRIS.map((r) => r.species as string);
export const irisVariables = IRIS_FEATURES.map((f) => ({ id: f.id, label: `${f.label} (${f.unit})` }));
