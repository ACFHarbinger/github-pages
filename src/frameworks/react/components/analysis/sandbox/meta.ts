import type { DemoId, DemoMeta } from '@/src/demos/types';

/** Plain-data copy for analysis-sandbox and pca-explorer (imported by src/demos/meta/viz.ts). */
export const sandboxMeta: Partial<Record<DemoId, DemoMeta>> = {
  'analysis-sandbox': {
    about: [
      'A small exploratory-analysis workbench that runs entirely in your browser. Open a CSV, TSV or JSON file (up to 10 MB) or pick a public sample. The file is read with FileReader and never leaves your device.',
      'The sandbox detects the delimiter, handles quoted fields, and treats NA, N/A, null and empty cells as missing. Each column is classed as numeric, categorical or text. From there you get a summary table, histograms (Freedman–Diaconis bins), a Pearson or Spearman correlation heatmap, a scatter plot, a PCA biplot, exact t-SNE and an ordinary-least-squares fit with a residual plot. Every result can be exported as CSV.',
      'Exact t-SNE runs in a Web Worker with a fixed seed, so the same settings always give the same map. It is O(n²), so it uses at most 1,000 rows, drawn as a seeded random sample from larger tables. It starts only when you press “Run t-SNE”.',
    ],
    howTo: [
      'Pick a sample under “Sample data”, or use “Your own file” (keyboard) or drag a file onto the dashed box.',
      'Switch analyses with the “View” menu. Each view has its own column pickers and an export button.',
      'Charts are keyboard stops: Tab to a chart and use the arrow keys to step through points, bins or cells. “Show data table” lists every plotted value.',
      'In the Projection view, choose t-SNE, set the perplexity and seed, then press “Run t-SNE”. “Cancel” stops it.',
    ],
    references: [
      { title: 'RFC 4180: Common Format and MIME Type for CSV Files', url: 'https://www.rfc-editor.org/rfc/rfc4180' },
      { title: 'van der Maaten & Hinton (2008), Visualizing Data using t-SNE, JMLR 9', url: 'https://www.jmlr.org/papers/v9/vandermaaten08a.html' },
      { title: 'Wattenberg, Viégas & Johnson (2016), How to Use t-SNE Effectively, Distill', url: 'https://distill.pub/2016/misread-tsne/' },
      { title: 'Freedman & Diaconis (1981), On the histogram as a density estimator: L2 theory', url: 'https://doi.org/10.1007/BF01025868' },
      { title: 'Gorman, Williams & Fraser (2014), Ecological sexual dimorphism and environmental variability within a community of Antarctic penguins, PLOS ONE', url: 'https://doi.org/10.1371/journal.pone.0090081' },
      { title: 'palmerpenguins R package (Horst, Hill & Gorman 2020), CC0', url: 'https://doi.org/10.5281/zenodo.3960218' },
      { title: 'Iris data set, UCI Machine Learning Repository (CC BY 4.0)', url: 'https://archive.ics.uci.edu/dataset/53/iris' },
      { title: 'Anscombe (1973), Graphs in Statistical Analysis', url: 'https://doi.org/10.1080/00031305.1973.10478966' },
    ],
  },
  'pca-explorer': {
    about: [
      'Principal component analysis finds orthogonal directions of decreasing variance. This biplot projects a dataset onto two of them. Bars show the share of variance each component explains, and arrows show the loadings, that is, how each original measurement lines up with the components.',
      'With “Standardize variables” on, PCA uses the correlation matrix, so every measurement counts equally. With it off, PCA uses the covariance matrix, and measurements in large units, such as body mass in grams, dominate. Penguins with a missing measurement are left out, and the demo says how many.',
    ],
    howTo: [
      'Choose a dataset and which pair of components to plot.',
      'Toggle “Standardize variables” to compare correlation PCA with covariance PCA.',
      'Tab to the plot and use the arrow keys to read individual flowers or penguins. The loadings table under the plot gives the arrow values.',
    ],
    references: [
      { title: 'Pearson (1901), On lines and planes of closest fit to systems of points in space', url: 'https://doi.org/10.1080/14786440109462720' },
      { title: 'Jolliffe & Cadima (2016), Principal component analysis: a review and recent developments', url: 'https://doi.org/10.1098/rsta.2015.0202' },
      { title: 'Fisher (1936), The use of multiple measurements in taxonomic problems', url: 'https://doi.org/10.1111/j.1469-1809.1936.tb02137.x' },
      { title: 'Gorman, Williams & Fraser (2014), PLOS ONE 9(3): e90081', url: 'https://doi.org/10.1371/journal.pone.0090081' },
    ],
  },
};
