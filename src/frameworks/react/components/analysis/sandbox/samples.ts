import { csvFormatRows } from 'd3';
import { ANSCOMBE, ANSCOMBE_SOURCE } from '@/src/utils/stats/datasets/anscombe';
import { IRIS, IRIS_SOURCE } from '@/src/utils/stats/datasets/iris';
import type { TableHints } from './infer';

/**
 * Built-in sample datasets for the analysis sandbox. All are real, public
 * data with a stated license (or, where none exists, provenance) and source;
 * none is about the site author.
 * Each `load()` returns CSV text so samples go through the same parser as a
 * visitor's own file.
 */

export type SampleId = 'iris' | 'penguins' | 'anscombe';

export interface SampleDataset {
  id: SampleId;
  label: string;
  /** One-line description shown under the data source. */
  blurb: string;
  license: string;
  sources: ReadonlyArray<{ title: string; url: string }>;
  fileName: string;
  load: () => Promise<string>;
  /** Sensible view defaults for this dataset. */
  hints?: TableHints;
}

export const SAMPLE_DATASETS: ReadonlyArray<SampleDataset> = [
  {
    id: 'penguins',
    label: 'Palmer Penguins (344 rows)',
    blurb: 'Bill, flipper and body-mass measurements of three penguin species, with some missing values.',
    license: 'CC0 1.0',
    sources: [
      { title: 'Gorman, Williams & Fraser (2014), PLOS ONE 9(3): e90081', url: 'https://doi.org/10.1371/journal.pone.0090081' },
      { title: 'palmerpenguins R package (Horst, Hill & Gorman 2020)', url: 'https://doi.org/10.5281/zenodo.3960218' },
    ],
    fileName: 'penguins.csv',
    hints: { target: 'body_mass_g', exclude: ['year'] },
    load: () => import('./penguinsData').then((m) => m.PENGUINS_CSV),
  },
  {
    id: 'iris',
    label: 'Iris (150 rows)',
    blurb: 'Fisher’s four flower measurements for three iris species.',
    license: IRIS_SOURCE.license,
    sources: [
      { title: IRIS_SOURCE.title, url: IRIS_SOURCE.url },
      { title: 'Iris data set, UCI Machine Learning Repository', url: IRIS_SOURCE.datasetUrl },
    ],
    fileName: 'iris.csv',
    hints: { target: 'petal_width_cm' },
    load: async () =>
      csvFormatRows([
        ['sepal_length_cm', 'sepal_width_cm', 'petal_length_cm', 'petal_width_cm', 'species'],
        ...IRIS.map((r) => [r.sepalLength, r.sepalWidth, r.petalLength, r.petalWidth, r.species].map(String)),
      ]),
  },
  {
    id: 'anscombe',
    label: 'Anscombe’s quartet (44 rows)',
    blurb: 'Four x–y sets with near-identical summary statistics that look different when plotted.',
    license: 'no license stated; values as printed in Anscombe (1973), also distributed as R’s built-in anscombe data set',
    sources: [{ title: ANSCOMBE_SOURCE.title, url: ANSCOMBE_SOURCE.url }],
    fileName: 'anscombe.csv',
    hints: { target: 'y' },
    load: async () =>
      csvFormatRows([['set', 'x', 'y'], ...ANSCOMBE.flatMap((s) => s.x.map((x, i) => [s.id, String(x), String(s.y[i])]))]),
  },
];

export function isSampleId(v: string | undefined): v is SampleId {
  return SAMPLE_DATASETS.some((s) => s.id === v);
}

export function sampleById(id: SampleId): SampleDataset {
  const s = SAMPLE_DATASETS.find((d) => d.id === id);
  if (!s) throw new Error(`Unknown sample ${id}`);
  return s;
}
