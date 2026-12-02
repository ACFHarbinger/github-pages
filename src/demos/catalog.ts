/**
 * Fixed catalog of interactive demos. Plain data, safe for server components.
 *
 * Content can embed any id with `::demo{id="<id>"}`, and every id has a page at
 * `/lab/<id>`. The owning lane implements the component and registers it in
 * `src/demos/registry/<lane>.ts` (loader) and `src/demos/meta/<lane>.ts` (copy).
 * Ids are fixed so content and demos can be written in parallel: do not rename
 * or remove ids; add new ones only via the integration branch.
 */
export const DEMO_CATALOG = {
  // ---- Lane 3: 3D and interactive (three.js / react-three-fiber) ----
  'research-map-3d': {
    lane: 'three',
    title: 'Research map',
    summary: 'A 3D graph of topics, posts, demos and projects. Pick a node to jump to it.',
    tags: ['Graph', 'Visualization'],
  },
  'loss-landscape-3d': {
    lane: 'three',
    title: 'Loss landscapes in 3D',
    summary: 'Rotate classic optimization test surfaces and watch optimizer trajectories descend them.',
    tags: ['Optimization', 'Deep Learning'],
  },
  'point-cloud-3d': {
    lane: 'three',
    title: 'Point clouds and meshes',
    summary: 'Explore procedurally generated point clouds and meshes: sampling, normals and nearest neighbours.',
    tags: ['Computer Vision', '3D'],
  },
  'nn-architecture-3d': {
    lane: 'three',
    title: 'Neural network architecture explorer',
    summary: 'Step through MLP, CNN and Transformer blocks in 3D, with tensor shapes at every layer.',
    tags: ['Deep Learning'],
  },
  'embedding-space-3d': {
    lane: 'three',
    title: 'Embedding-space flythrough',
    summary: 'Fly through a 3D projection of embeddings and inspect nearest neighbours.',
    tags: ['NLP', 'Representation Learning'],
  },

  // ---- Lane 4: interactive ML demos ----
  'optimizer-playground': {
    lane: 'ml',
    title: 'Optimizer playground',
    summary: 'Compare SGD, momentum, Nesterov, RMSProp and Adam on 2D test functions.',
    tags: ['Optimization', 'Deep Learning'],
  },
  'gridworld-rl': {
    lane: 'ml',
    title: 'Gridworld: value iteration and Q-learning',
    summary: 'Edit a gridworld and watch value iteration and tabular Q-learning converge.',
    tags: ['Reinforcement Learning'],
  },
  'bandit-rl': {
    lane: 'ml',
    title: 'Multi-armed bandits',
    summary: 'Epsilon-greedy, UCB1 and Thompson sampling side by side, with regret curves.',
    tags: ['Reinforcement Learning'],
  },
  'policy-gradient': {
    lane: 'ml',
    title: 'Policy gradient (REINFORCE)',
    summary: 'Train a softmax policy with REINFORCE and a baseline on a small task, step by step.',
    tags: ['Reinforcement Learning'],
  },
  'attention-viewer': {
    lane: 'ml',
    title: 'Attention map viewer',
    summary: 'Scaled dot-product attention over a sentence: queries, keys, values and per-head maps.',
    tags: ['Deep Learning', 'NLP'],
  },
  'conv-explorer': {
    lane: 'ml',
    title: 'Convolution and filter explorer',
    summary: 'Apply and edit convolution kernels; see padding, stride and receptive fields.',
    tags: ['Computer Vision', 'Deep Learning'],
  },
  'gnn-message-passing': {
    lane: 'ml',
    title: 'GNN message passing',
    summary: 'Animate message passing and aggregation on a small graph, layer by layer.',
    tags: ['Graph ML'],
  },
  'adversarial-fgsm-pgd': {
    lane: 'ml',
    title: 'Adversarial perturbations: FGSM and PGD',
    summary: 'Perturb inputs to a tiny local classifier and see how robustness evaluation works.',
    tags: ['Adversarial ML', 'Robustness'],
  },
  'tokenizer-playground': {
    lane: 'ml',
    title: 'Tokenizer playground',
    summary: 'Train byte-pair encoding from scratch and inspect how text splits into tokens.',
    tags: ['NLP'],
  },

  // ---- Lane 5: operations research and optimization ----
  'simplex-2d': {
    lane: 'or',
    title: 'Simplex method on 2D LPs',
    summary: 'Pivot through the vertices of a 2D linear program with the tableau alongside.',
    tags: ['Operations Research', 'Linear Programming'],
  },
  'branch-and-bound': {
    lane: 'or',
    title: 'Branch and bound',
    summary: 'Grow a branch-and-bound tree for a small integer program and watch the bounds close.',
    tags: ['Operations Research', 'Integer Programming'],
  },
  'tsp-vrp': {
    lane: 'or',
    title: 'TSP and VRP heuristics',
    summary: 'Construct and improve tours and routes with nearest neighbour, savings, sweep and 2-opt.',
    tags: ['Operations Research', 'Vehicle Routing'],
  },
  'knapsack-dp': {
    lane: 'or',
    title: 'Knapsack: dynamic programming vs greedy',
    summary: 'Fill the DP table cell by cell and compare against greedy and bounding.',
    tags: ['Operations Research', 'Dynamic Programming'],
  },
  'scheduling-gantt': {
    lane: 'or',
    title: 'Scheduling heuristics',
    summary: 'SPT, EDD, LPT and Johnson’s rule on Gantt charts, with the objectives they optimize.',
    tags: ['Operations Research', 'Scheduling'],
  },
  'duality-explorer': {
    lane: 'or',
    title: 'Convexity and duality explorer',
    summary: 'Build the Lagrangian dual of small problems and see weak/strong duality and KKT conditions.',
    tags: ['Mathematical Optimization', 'Convex Optimization'],
  },
  'lp-solver-wasm': {
    lane: 'or',
    title: 'LP/MIP solver in the browser',
    summary: 'Solve small LP and MIP models locally with a WebAssembly solver. Optional: only if it builds cleanly.',
    tags: ['Operations Research', 'Solvers'],
  },

  // ---- Lane 6: data visualization and analysis ----
  'chart-kit-gallery': {
    lane: 'viz',
    title: 'Chart kit gallery',
    summary: 'The site’s reusable, accessible chart components, each with a table equivalent.',
    tags: ['Visualization'],
  },
  'analysis-sandbox': {
    lane: 'viz',
    title: 'Data analysis sandbox',
    summary: 'Load a CSV/JSON file locally: summary stats, distributions, correlations, projections, regression.',
    tags: ['Data Analysis', 'Visualization'],
  },
  'pca-explorer': {
    lane: 'viz',
    title: 'PCA explorer',
    summary: 'Project a small dataset onto its principal components and inspect explained variance.',
    tags: ['Data Analysis', 'Machine Learning'],
  },
  'benchmark-table': {
    lane: 'viz',
    title: 'Benchmark comparison table',
    summary: 'Sort and filter published benchmark results, each row linked to its source.',
    tags: ['Visualization', 'Benchmarks'],
  },
  'notebook-viewer': {
    lane: 'viz',
    title: 'Notebook results viewer',
    summary: 'Read reviewed notebook outputs as a static, notebook-style page.',
    tags: ['Data Analysis', 'Notebooks'],
  },
} as const;

export type DemoId = keyof typeof DEMO_CATALOG;
export type DemoCatalogEntry = (typeof DEMO_CATALOG)[DemoId];

export const DEMO_IDS = Object.keys(DEMO_CATALOG) as DemoId[];

export function isDemoId(value: string): value is DemoId {
  return Object.prototype.hasOwnProperty.call(DEMO_CATALOG, value);
}
