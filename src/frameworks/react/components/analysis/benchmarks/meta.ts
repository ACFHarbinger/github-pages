import type { DemoId, DemoMeta } from '@/src/demos/types';

/** Plain-data copy for benchmark-table (shown on /lab/benchmark-table). */
export const benchmarksMeta: Partial<Record<DemoId, DemoMeta>> = {
  'benchmark-table': {
    about: [
      'Three small benchmark tables for the travelling salesman problem: proven-optimal tour lengths for classic TSPLIB instances, best tours and lower bounds for the National TSP instances, and the learned-versus-classical heuristic comparison from Table 1 of Kool, van Hoof and Welling (ICLR 2019).',
      'Every number was copied from its source page and checked against it. Each row links to the page its results come from; supporting sources for instance details (node counts, edge-weight types, countries) are cited in each dataset’s notes. Values a source does not report are left blank rather than estimated.',
      'Sorting, filtering and CSV export run in your browser. On this page the current view is kept in the address bar, so a sorted and filtered table can be shared as a link.',
    ],
    howTo: [
      'Select a column header (Tab to it, then Enter) to sort by it; select it again to reverse the order. Earlier sort choices are kept as tie-breakers, up to three keys.',
      'Type in "Search rows" to keep only rows containing that text, or pick a column under "Numeric range filter" and set a minimum and/or maximum.',
      'Use "Columns" to show or hide columns, and "Download CSV" to save the rows and columns currently shown, with their source links.',
      'In tables that compare methods, values marked "best" are the best in their column among the rows shown (lowest tour length or gap).',
    ],
    references: [
      { title: 'TSPLIB: optimal solutions for symmetric TSPs (Heidelberg University)', url: 'https://comopt.ifi.uni-heidelberg.de/software/TSPLIB95/tsp/TSP-BEST.html' },
      { title: 'Status of National TSP Instances (University of Waterloo)', url: 'https://www.math.uwaterloo.ca/tsp/world/summary.html' },
      { title: 'Kool, van Hoof and Welling (2019). Attention, Learn to Solve Routing Problems! (arXiv:1803.08475)', url: 'https://arxiv.org/abs/1803.08475' },
    ],
  },
};
