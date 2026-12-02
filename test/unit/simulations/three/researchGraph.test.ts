import { describe, expect, it } from 'vitest';
import { RESEARCH_GRAPH } from '../../../../src/constants/researchGraph';
import type { SearchDoc } from '../../../../src/interfaces/search';
import {
  buildResearchGraph,
  countByKind,
  layoutResearchGraph,
  neighborIds,
  normalizeTag,
  readSearchDocs,
  stripBasePath,
  topicForTag,
} from '../../../../src/simulations/three/researchGraph';

const docs: SearchDoc[] = [
  { id: 'post:rl', type: 'post', title: 'Notes on RL', url: '/content/posts/Notes_on_RL_an_Introduction', excerpt: 'RL intro', tags: ['Reinforcement Learning', 'RL'] },
  { id: 'demo:bandit', type: 'demo', title: 'Bandits', url: '/lab/bandit-rl', excerpt: 'Bandits', tags: ['reinforcement learning'] },
  { id: 'project:pcvrp', type: 'project', title: 'PCVRP', url: '/content/projects/PCVRP/', excerpt: 'Routing', tags: ['Vehicle Routing'] },
  { id: 'post:draft', type: 'post', title: 'Draft', url: '/content/posts/draft', excerpt: 'wip', tags: ['Secret'], status: 'draft' },
  { id: 'page:home', type: 'page', title: 'Home', url: '/', excerpt: '', tags: [] },
];

describe('buildResearchGraph', () => {
  const graph = buildResearchGraph(docs, RESEARCH_GRAPH);
  const ids = new Set(graph.nodes.map((node) => node.id));

  it('creates topic, document and tag nodes, skipping pages and drafts', () => {
    expect(ids.has('topic:research')).toBe(true);
    expect(ids.has('doc:post:rl')).toBe(true);
    expect(ids.has('doc:demo:bandit')).toBe(true);
    expect(ids.has('doc:page:home')).toBe(false);
    expect(ids.has('doc:post:draft')).toBe(false);
    expect(ids.has('tag:secret')).toBe(false);
    expect(buildResearchGraph(docs, RESEARCH_GRAPH, { includeDrafts: true }).nodes.some((n) => n.id === 'doc:post:draft')).toBe(true);
  });

  it('merges tag aliases and links documents by shared tags', () => {
    const rlTags = graph.nodes.filter((node) => node.kind === 'tag' && node.label === 'Reinforcement Learning');
    expect(rlTags).toHaveLength(1);
    const members = neighborIds(graph, rlTags[0].id);
    expect(members.has('doc:post:rl')).toBe(true);
    expect(members.has('doc:demo:bandit')).toBe(true);
    expect(members.has('topic:ai')).toBe(true);
  });

  it('links research areas to the documents they reference and strips basePath', () => {
    expect(neighborIds(graph, 'topic:rl_notes').has('doc:post:rl')).toBe(true);
    expect(neighborIds(graph, 'topic:pcvrp').has('doc:project:pcvrp')).toBe(true);
    expect(graph.nodes.find((n) => n.id === 'topic:pcvrp')?.href).toBe('/content/projects/PCVRP');
    expect(stripBasePath('/github-pages')).toBe('/');
  });

  it('is independent of document order and counts degrees', () => {
    const reversed = buildResearchGraph(docs.slice().reverse(), RESEARCH_GRAPH);
    expect(reversed).toEqual(graph);
    const degreeSum = graph.nodes.reduce((sum, node) => sum + node.degree, 0);
    expect(degreeSum).toBe(graph.edges.length * 2);
    expect(countByKind(graph).find((entry) => entry.kind === 'project')?.count).toBe(1);
  });

  it('normalizes tags and maps them to research areas', () => {
    expect(normalizeTag('  Deep   Learning ')).toBe('deep learning');
    expect(normalizeTag('RL')).toBe('reinforcement learning');
    expect(topicForTag('graph neural networks')).toBe('ai');
    expect(topicForTag('stochastic optimization')).toBe('or');
    expect(topicForTag('anime')).toBeNull();
  });

  it('lays the graph out deterministically with the research hub at the origin', () => {
    const a = layoutResearchGraph(graph);
    const b = layoutResearchGraph(buildResearchGraph(docs.slice().reverse(), RESEARCH_GRAPH));
    expect(b).toEqual(a);
    expect(a['topic:research']).toEqual([0, 0, 0]);
    expect(Object.keys(a)).toHaveLength(graph.nodes.length);
  });
});

describe('readSearchDocs', () => {
  it('validates the index shape and drops malformed docs', () => {
    expect(readSearchDocs(null)).toBeNull();
    expect(readSearchDocs({ docs: 'nope' })).toBeNull();
    expect(readSearchDocs({ version: 1, docs: [docs[0], { id: 1 }, null] })).toEqual([docs[0]]);
  });
});
