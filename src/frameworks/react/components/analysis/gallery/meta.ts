import type { DemoId, DemoMeta } from '@/src/demos/types';

/** Plain-data copy for chart-kit-gallery (imported by src/demos/meta/viz.ts). */
export const galleryMeta: Partial<Record<DemoId, DemoMeta>> = {
  'chart-kit-gallery': {
    about: [
      'The site’s chart kit: line, scatter, bar, histogram, heatmap, box plot and a small scatter-plot matrix. d3 computes scales and shapes; React draws the SVG.',
      'Each chart is one keyboard stop with a text summary, a hover/focus readout and a data-table twin, and series are told apart by marker shape as well as color. Colors follow the site’s light or dark theme.',
      'Sample data is Fisher’s Iris measurements, except the line chart, which uses seeded synthetic curves and says so.',
    ],
    howTo: [
      'Pick a chart from the “Chart” menu.',
      'Tab to a chart, then use the arrow keys to step through its points, bars, bins or cells; Home and End jump to the ends; Escape clears.',
      'Open “Show data table” under any chart to read every plotted value.',
    ],
    references: [
      { title: 'Fisher (1936), The use of multiple measurements in taxonomic problems', url: 'https://doi.org/10.1111/j.1469-1809.1936.tb02137.x' },
      { title: 'Iris data set, UCI Machine Learning Repository', url: 'https://archive.ics.uci.edu/dataset/53/iris' },
      { title: 'Freedman & Diaconis (1981), On the histogram as a density estimator: L2 theory', url: 'https://doi.org/10.1007/BF01025868' },
      { title: 'W3C WAI tutorial: complex images', url: 'https://www.w3.org/WAI/tutorials/images/complex/' },
      { title: 'D3 (scales, shapes, formatting)', url: 'https://d3js.org/' },
    ],
  },
};
