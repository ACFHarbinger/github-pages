/**
 * Metadata for the legacy, pre-rendered HTML content (served from
 * `public/posts`, `public/reports` and `public/other`). Copied from the
 * hardcoded index arrays so the search index, feeds and the content engine can
 * list legacy items next to Markdown content. Legacy slugs are reserved: a new
 * Markdown file must not reuse them.
 */
export interface LegacyItem {
  slug: string;
  title: string;
  category: string;
  tags: string[];
  excerpt: string;
  date?: string;
}

export const LEGACY_POSTS: LegacyItem[] = [
  {
    slug: 'Notes_on_RL_an_Introduction',
    title: 'Notes on Reinforcement Learning: an Introduction',
    date: '2024-10-31',
    tags: ['RL', 'Deep Learning', 'Math'],
    category: 'Reinforcement Learning',
    excerpt:
      'A deep dive into the foundational concepts of Reinforcement Learning, exploring Markov Decision Processes (MDPs) and basic policy iteration methods.',
  },
  {
    slug: 'Attention_Learn_to_Solve_Routing_Problem',
    title: 'Attention! Learn to Solve Routing Problems',
    date: '2024-10-28',
    tags: ['Deep Learning', 'Optimization', 'VRP'],
    category: 'Deep Learning',
    excerpt:
      'Analyzing the application of Attention mechanisms in Neural Combinatorial Optimization. How transformers can replace heuristics for TSP and VRP.',
  },
  {
    slug: 'Combinatorial_Optimization_an_Introduction',
    title: 'Combinatorial Optimization: an Introduction',
    date: '2024-10-28',
    tags: ['Math', 'Optimization', 'Algorithms'],
    category: 'Math',
    excerpt:
      'An introduction to the field of Combinatorial Optimization, focusing on complexity classes (P vs NP) and exact vs. heuristic solving methods.',
  },
];

export const LEGACY_REPORTS: LegacyItem[] = [
  { slug: 'anime-gen', title: 'Anime Generation Model', category: 'Deep Learning', tags: ['Deep Learning'], excerpt: 'Report: Anime Generation Model.' },
  { slug: 'gen-arch', title: 'Generative Architecture', category: 'Architecture', tags: ['Architecture'], excerpt: 'Report: Generative Architecture.' },
  { slug: 'local-ai', title: 'Local AI Coding', category: 'DevOps', tags: ['DevOps'], excerpt: 'Report: Local AI Coding.' },
  { slug: 'semantic', title: 'Semantic Search', category: 'NLP', tags: ['NLP'], excerpt: 'Report: Semantic Search.' },
  { slug: 'strategic', title: 'Strategic Generative Pipeline', category: 'Strategy', tags: ['Strategy'], excerpt: 'Report: Strategic Generative Pipeline.' },
  { slug: 'timeseries', title: 'Time Series Forecasting', category: 'Data Science', tags: ['Data Science'], excerpt: 'Report: Time Series Forecasting.' },
  { slug: 'vrp', title: 'Vehicle Routing Problem', category: 'Optimization', tags: ['Optimization', 'VRP'], excerpt: 'Report: Vehicle Routing Problem.' },
  { slug: 'pcvrp', title: 'Periodic Capacitated Vehicle Routing Problem', category: 'Optimization', tags: ['Optimization', 'VRP'], excerpt: 'Report: Periodic Capacitated Vehicle Routing Problem.' },
  { slug: 'audio-signal-proc', title: 'Audio Signal Processing', category: 'Deep Learning', tags: ['Deep Learning', 'Audio'], excerpt: 'Report: Audio Signal Processing.' },
  { slug: 'waste-logistics-architecture', title: 'Waste Logistics Architecture', category: 'Optimization', tags: ['Optimization'], excerpt: 'Report: Waste Logistics Architecture.' },
];

export const LEGACY_OTHER: LegacyItem[] = [
  { slug: 'math-curriculum', title: 'Mathematics Curriculum', category: 'Education', tags: ['Education', 'Math'], excerpt: 'A mathematics curriculum.' },
];

/** All legacy slugs per section; new Markdown files must not collide with these. */
export const LEGACY_SLUGS: Record<'posts' | 'reports' | 'other', ReadonlySet<string>> = {
  posts: new Set(LEGACY_POSTS.map((item) => item.slug)),
  reports: new Set(LEGACY_REPORTS.map((item) => item.slug)),
  other: new Set(LEGACY_OTHER.map((item) => item.slug)),
};
