/**
 * Pure builder for the `research-map-3d` graph.
 *
 * Nodes:
 * - `topic`: the hand-written research areas in `src/constants/researchGraph.ts`
 * - `tag`: every tag used by an included document
 * - `writing` / `project` / `demo`: documents from the client search index
 *
 * Edges:
 * - `topic`: topic-to-topic links from the hand-written graph
 * - `reference`: a topic whose link points at an indexed document
 * - `tag`: document-to-tag membership
 * - `taxonomy`: tag-to-topic, from the site taxonomy below
 *
 * Drafts are excluded by default: the map appears on the home page, and the
 * content contract keeps drafts off it.
 */

import type { ResearchDomain, ResearchGraph } from '../../interfaces/visualization';
import type { SearchDoc, SearchDocType } from '../../interfaces/search';
import { forceLayout3d } from './forceLayout3d';
import type { Vec3 } from './vec3';

export type ResearchMapNodeKind = 'topic' | 'tag' | 'writing' | 'project' | 'demo';
export type ResearchMapEdgeKind = 'topic' | 'reference' | 'tag' | 'taxonomy';

export interface ResearchMapNode {
  /** `topic:<id>`, `tag:<slug>` or `doc:<search doc id>`. */
  id: string;
  kind: ResearchMapNodeKind;
  label: string;
  /** Short label for tight spaces (falls back to `label`). */
  shortLabel: string;
  description: string;
  /** Site-relative URL WITHOUT basePath; render with `withBasePath`. */
  href?: string;
  docType?: SearchDocType;
  domain?: ResearchDomain;
  tags: string[];
  date?: string;
  /** Number of incident edges (filled in by the builder). */
  degree: number;
}

export interface ResearchMapEdge {
  source: string;
  target: string;
  kind: ResearchMapEdgeKind;
}

export interface ResearchMapGraph {
  nodes: ResearchMapNode[];
  edges: ResearchMapEdge[];
}

export interface BuildResearchGraphOptions {
  /** Include `status: 'draft'` documents (default false). */
  includeDrafts?: boolean;
  /** Base paths stripped from hand-written hrefs (default `['/github-pages']`). */
  basePaths?: readonly string[];
}

/** Display order of node kinds (lists, legends, keyboard cycling). */
export const NODE_KIND_ORDER: readonly ResearchMapNodeKind[] = ['topic', 'writing', 'project', 'demo', 'tag'];

export const NODE_KIND_LABELS: Record<ResearchMapNodeKind, { singular: string; plural: string }> = {
  topic: { singular: 'Research area', plural: 'Research areas' },
  writing: { singular: 'Article', plural: 'Articles' },
  project: { singular: 'Project', plural: 'Projects' },
  demo: { singular: 'Demo', plural: 'Demos' },
  tag: { singular: 'Tag', plural: 'Tags' },
};

const DOC_KINDS: Partial<Record<SearchDocType, ResearchMapNodeKind>> = {
  post: 'writing',
  report: 'writing',
  tool: 'writing',
  media: 'writing',
  other: 'writing',
  project: 'project',
  demo: 'demo',
};

/** Spelling variants that should land on one tag node. */
const TAG_ALIASES: Record<string, string> = {
  rl: 'reinforcement learning',
  vrp: 'vehicle routing',
  ml: 'machine learning',
  dl: 'deep learning',
  cv: 'computer vision',
  'operations-research': 'operations research',
};

/** Preferred display labels for alias targets that may never appear verbatim. */
const TAG_LABELS: Record<string, string> = {
  'reinforcement learning': 'Reinforcement Learning',
  'vehicle routing': 'Vehicle Routing',
  'machine learning': 'Machine Learning',
  'deep learning': 'Deep Learning',
  'computer vision': 'Computer Vision',
  'operations research': 'Operations Research',
};

/** Site taxonomy: which research area a tag belongs to (by normalized tag key). */
const TAG_TOPICS: Record<string, string> = {
  'reinforcement learning': 'ai',
  'deep learning': 'ai',
  'machine learning': 'ai',
  nlp: 'ai',
  'computer vision': 'ai',
  'graph ml': 'ai',
  'adversarial ml': 'ai',
  robustness: 'ai',
  'representation learning': 'ai',
  attention: 'ai',
  optimization: 'or',
  'operations research': 'or',
  'linear programming': 'or',
  'integer programming': 'or',
  'dynamic programming': 'or',
  'mathematical optimization': 'or',
  'convex optimization': 'or',
  'combinatorial optimization': 'or',
  scheduling: 'or',
  solvers: 'or',
  algorithms: 'or',
  'vehicle routing': 'routing',
  audio: 'audio',
  math: 'research',
  visualization: 'research',
  'data analysis': 'research',
  'data science': 'research',
  benchmarks: 'research',
  notebooks: 'research',
  graph: 'research',
};

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Lower-cased, whitespace-collapsed tag key with aliases applied. */
export function normalizeTag(tag: string): string {
  const key = tag.trim().toLowerCase().replace(/\s+/g, ' ');
  return TAG_ALIASES[key] ?? key;
}

/** URL-safe slug for a normalized tag key. */
export function tagSlug(key: string): string {
  return key
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

/** Research-area id for a normalized tag, or `null` when the taxonomy has no opinion. */
export function topicForTag(key: string): string | null {
  if (TAG_TOPICS[key]) return TAG_TOPICS[key];
  if (key.includes('routing')) return 'routing';
  if (key.includes('optimization') || (key.includes('programming') && !key.includes('probabilistic'))) return 'or';
  if (key.includes('learning') || key.includes('neural')) return 'ai';
  return null;
}

/** Removes a known basePath prefix so every href in the graph is site-relative. */
export function stripBasePath(href: string, basePaths: readonly string[] = ['/github-pages']): string {
  for (const base of basePaths) {
    if (!base) continue;
    if (href === base) return '/';
    if (href.startsWith(`${base}/`)) return href.slice(base.length);
  }
  return href;
}

function trimTrailingSlash(url: string): string {
  return url.length > 1 && url.endsWith('/') ? url.slice(0, -1) : url;
}

export function buildResearchGraph(
  docs: readonly SearchDoc[],
  topics: ResearchGraph,
  options: BuildResearchGraphOptions = {},
): ResearchMapGraph {
  const basePaths = options.basePaths ?? ['/github-pages'];
  const nodes = new Map<string, ResearchMapNode>();
  const edges = new Map<string, ResearchMapEdge>();

  const addEdge = (source: string, target: string, kind: ResearchMapEdgeKind) => {
    if (source === target || !nodes.has(source) || !nodes.has(target)) return;
    const [a, b] = source < target ? [source, target] : [target, source];
    const key = `${a}\u0000${b}`;
    if (!edges.has(key)) edges.set(key, { source, target, kind });
  };

  // 1. Research areas.
  for (const topic of topics.nodes) {
    nodes.set(`topic:${topic.id}`, {
      id: `topic:${topic.id}`,
      kind: 'topic',
      label: topic.label,
      shortLabel: topic.shortLabel || topic.label,
      description: topic.description,
      href: topic.href ? stripBasePath(topic.href, basePaths) : undefined,
      domain: topic.domain,
      tags: [],
      degree: 0,
    });
  }
  for (const edge of topics.edges) addEdge(`topic:${edge.source}`, `topic:${edge.target}`, 'topic');

  // 2. Documents (sorted so tag labels and ties never depend on fetch order).
  const sortedDocs = docs
    .filter((doc) => doc && typeof doc.id === 'string' && typeof doc.title === 'string')
    .slice()
    .sort((a, b) => compareStrings(a.id, b.id));

  const tagDocUrls = new Map<string, string>();
  for (const doc of sortedDocs) {
    if (doc.type === 'tag' && doc.url) tagDocUrls.set(normalizeTag(doc.title), doc.url);
  }

  const tagVariants = new Map<string, Map<string, number>>();
  const docTagKeys = new Map<string, string[]>();
  for (const doc of sortedDocs) {
    const kind = DOC_KINDS[doc.type];
    if (!kind) continue;
    if (doc.status === 'draft' && !options.includeDrafts) continue;
    const id = `doc:${doc.id}`;
    const tags = Array.isArray(doc.tags) ? doc.tags.filter((tag): tag is string => typeof tag === 'string' && tag.trim() !== '') : [];
    nodes.set(id, {
      id,
      kind,
      label: doc.title,
      shortLabel: doc.title,
      description: doc.excerpt ?? '',
      href: doc.url ? trimTrailingSlash(doc.url) : undefined,
      docType: doc.type,
      tags,
      date: doc.date,
      degree: 0,
    });
    const keys: string[] = [];
    for (const tag of tags) {
      const key = normalizeTag(tag);
      if (!key) continue;
      keys.push(key);
      const variants = tagVariants.get(key) ?? new Map<string, number>();
      variants.set(tag.trim(), (variants.get(tag.trim()) ?? 0) + 1);
      tagVariants.set(key, variants);
    }
    docTagKeys.set(id, Array.from(new Set(keys)));
  }

  // 3. Tags: label = preferred label, else most frequent spelling (ties: alphabetical).
  for (const [key, variants] of Array.from(tagVariants.entries()).sort((a, b) => compareStrings(a[0], b[0]))) {
    const slug = tagSlug(key);
    if (!slug) continue;
    const spelled = Array.from(variants.entries()).sort((a, b) => b[1] - a[1] || compareStrings(a[0], b[0]))[0][0];
    const label = TAG_LABELS[key] ?? spelled;
    nodes.set(`tag:${slug}`, {
      id: `tag:${slug}`,
      kind: 'tag',
      label,
      shortLabel: label,
      description: '',
      href: tagDocUrls.get(key),
      tags: [],
      degree: 0,
    });
  }

  // 4. Edges: membership, taxonomy, references.
  for (const [docId, keys] of Array.from(docTagKeys.entries())) {
    for (const key of keys) addEdge(docId, `tag:${tagSlug(key)}`, 'tag');
  }
  for (const key of Array.from(tagVariants.keys())) {
    const topic = topicForTag(key);
    if (topic) addEdge(`tag:${tagSlug(key)}`, `topic:${topic}`, 'taxonomy');
  }
  const docsByUrl = new Map<string, string>();
  for (const node of Array.from(nodes.values())) {
    if (node.kind !== 'topic' && node.kind !== 'tag' && node.href) docsByUrl.set(node.href, node.id);
  }
  for (const node of Array.from(nodes.values())) {
    if (node.kind !== 'topic' || !node.href) continue;
    const docId = docsByUrl.get(trimTrailingSlash(node.href));
    if (docId) addEdge(node.id, docId, 'reference');
  }

  // 5. Degrees, tag descriptions, canonical ordering.
  const edgeList = Array.from(edges.values()).sort(
    (x, y) => compareStrings(x.source, y.source) || compareStrings(x.target, y.target),
  );
  for (const edge of edgeList) {
    (nodes.get(edge.source) as ResearchMapNode).degree += 1;
    (nodes.get(edge.target) as ResearchMapNode).degree += 1;
  }
  for (const node of Array.from(nodes.values())) {
    if (node.kind !== 'tag') continue;
    const members = edgeList.filter((edge) => edge.kind === 'tag' && (edge.source === node.id || edge.target === node.id)).length;
    node.description = `Tag shared by ${members} ${members === 1 ? 'item' : 'items'} on this site.`;
  }

  const kindRank = new Map(NODE_KIND_ORDER.map((kind, i) => [kind, i] as const));
  const nodeList = Array.from(nodes.values()).sort(
    (a, b) =>
      (kindRank.get(a.kind) ?? 0) - (kindRank.get(b.kind) ?? 0) ||
      compareStrings(a.label.toLowerCase(), b.label.toLowerCase()) ||
      compareStrings(a.id, b.id),
  );
  return { nodes: nodeList, edges: edgeList };
}

/** Ids of the nodes directly connected to `id`. */
export function neighborIds(graph: ResearchMapGraph, id: string): Set<string> {
  const result = new Set<string>();
  for (const edge of graph.edges) {
    if (edge.source === id) result.add(edge.target);
    else if (edge.target === id) result.add(edge.source);
  }
  return result;
}

/** Counts per node kind, in `NODE_KIND_ORDER`. */
export function countByKind(graph: ResearchMapGraph): Array<{ kind: ResearchMapNodeKind; count: number }> {
  return NODE_KIND_ORDER.map((kind) => ({ kind, count: graph.nodes.filter((node) => node.kind === kind).length }));
}

/**
 * Validates a parsed `/search-index.json` payload and returns its documents,
 * or `null` when the shape is wrong. Malformed individual docs are dropped.
 */
export function readSearchDocs(value: unknown): SearchDoc[] | null {
  if (!value || typeof value !== 'object') return null;
  const docs = (value as { docs?: unknown }).docs;
  if (!Array.isArray(docs)) return null;
  return docs.filter(
    (doc): doc is SearchDoc =>
      Boolean(doc) &&
      typeof doc === 'object' &&
      typeof (doc as SearchDoc).id === 'string' &&
      typeof (doc as SearchDoc).type === 'string' &&
      typeof (doc as SearchDoc).title === 'string',
  );
}

export interface ResearchMapLayoutOptions {
  seed?: number;
  radius?: number;
}

/**
 * Deterministic 3D positions for a research-map graph: a force layout with
 * the central "research" topic (when present) pinned at the origin.
 */
export function layoutResearchGraph(graph: ResearchMapGraph, options: ResearchMapLayoutOptions = {}): Record<string, Vec3> {
  const anchor = graph.nodes.some((node) => node.id === 'topic:research') ? 'topic:research' : undefined;
  return forceLayout3d(graph.nodes, graph.edges, { seed: options.seed ?? 7, radius: options.radius ?? 6, anchor, repulsion: 2, gravity: 0.6 }).positions;
}
