import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';
import { SHOWCASE_PROJECTS, assembleProjectCatalog } from '@/src/projects/catalog';
import { withProjectDiscovery } from '@/src/projects/searchDocs';
import { validateProjectInput } from '@/src/projects/validate';
import {
  EMPTY_PROJECT_QUERY,
  filterProjects,
  parseProjectQuery,
  serializeProjectQuery,
  toggleCompare,
} from '@/src/projects/query';
import { flipProjectCards, projectMotionMode } from '@/src/projects/motion';
import type { ProjectInput } from '@/src/interfaces/project';
import type { SearchDoc } from '@/src/interfaces/search';

describe('project query', () => {
  it('round-trips filters, view, comparison and focus', () => {
    const query = {
      ...EMPTY_PROJECT_QUERY,
      q: 'route',
      categories: ['AI Research'],
      technologies: ['GNN', 'NLP'],
      view: 'table' as const,
      compare: ['msc-dissertation', 'wsmart-route-plus'],
      focus: 'clt-contrastive-learning-transformer',
    };
    expect(parseProjectQuery(serializeProjectQuery(query))).toEqual(query);
  });

  it('drops unknown view values and caps comparison at three', () => {
    const parsed = parseProjectQuery('?view=orbit&compare=a,b,c,d');
    expect(parsed.view).toBe('bento');
    expect(parsed.compare).toEqual(['a', 'b', 'c']);
  });

  it('filters by text, category and technology together', () => {
    const projects = assembleProjectCatalog(new Set());
    const matches = filterProjects(projects, {
      ...EMPTY_PROJECT_QUERY,
      q: 'segmentation',
      categories: ['AI Research'],
      technologies: ['Computer Vision'],
    });
    expect(matches.map((project) => project.id)).toEqual(['clt-contrastive-learning-transformer']);
  });

  it('refuses a fourth comparison id', () => {
    expect(toggleCompare(['a', 'b', 'c'], 'd').rejected).toBe(true);
    expect(toggleCompare(['a', 'b'], 'a').compare).toEqual(['b']);
  });
});

describe('project catalog', () => {
  it('keeps showcase copy valid and links write-ups only when the file exists', () => {
    const slugs = new Set(
      fs
        .readdirSync(path.join(process.cwd(), 'app', 'content', 'projects'))
        .filter((name) => name.endsWith('.md'))
        .map((name) => name.replace(/\.md$/, '')),
    );
    const records = assembleProjectCatalog(slugs);
    expect(records).toHaveLength(SHOWCASE_PROJECTS.length);
    for (const input of SHOWCASE_PROJECTS) {
      const record = records.find((item) => item.id === input.id)!;
      if (input.writeupSlug) {
        expect(slugs.has(input.writeupSlug)).toBe(true);
        expect(record.writeupHref).toBe(`/content/projects/${input.id}`);
        expect(record.isDraft).toBe(true);
      } else {
        expect(record.writeupHref).toBeUndefined();
        expect(record.isDraft).toBe(false);
      }
      expect(record.metrics.filter((metric) => metric.kind === 'measured')).toEqual([]);
    }
  });

  it('rejects a measured metric or visualization point without a source', () => {
    const broken: ProjectInput = {
      ...SHOWCASE_PROJECTS[0],
      id: 'measured-without-source',
      metrics: [{ label: 'Accuracy', value: '99%', kind: 'measured' }],
      visualization: { title: 'Scores', summary: 'Invented.', points: [{ label: 'A', value: 1, source: '' }] },
      chapters: [],
    };
    const issues = validateProjectInput(broken);
    expect(issues.some((issue) => issue.includes('needs a source'))).toBe(true);
  });
});

describe('project search discovery', () => {
  it('enriches an existing project doc and adds filter pages', () => {
    const [project] = assembleProjectCatalog(new Set(['clt-contrastive-learning-transformer']));
    const existing: SearchDoc = {
      id: 'project:clt-contrastive-learning-transformer',
      type: 'project',
      title: project.title,
      url: '/content/projects/clt-contrastive-learning-transformer',
      excerpt: project.excerpt,
      tags: ['Transformers'],
      status: 'draft',
    };
    const docs = withProjectDiscovery([existing], [project]);
    const enriched = docs.find((doc) => doc.id === existing.id)!;
    expect(enriched.url).toBe(existing.url);
    expect(enriched.tags).toEqual(expect.arrayContaining(['Transformers', 'Deep Learning', 'Computer Vision', 'AI Research']));
    expect(docs.find((doc) => doc.id === 'page:project-filter-tech-deep-learning')?.url).toBe(
      '/content/projects?tech=Deep%20Learning',
    );
    expect(docs.filter((doc) => doc.id === existing.id)).toHaveLength(1);
  });
});

describe('project motion', () => {
  it('stays still under reduced motion and prefers view transitions when they exist', () => {
    expect(projectMotionMode(true, true)).toBe('none');
    expect(projectMotionMode(false, true)).toBe('view-transition');
    expect(projectMotionMode(false, false)).toBe('flip');
  });

  it('does not animate when motion is reduced', () => {
    const animate = vi.fn();
    const node = {
      getAttribute: () => 'alpha',
      getBoundingClientRect: () => ({ left: 10, top: 0 }),
      animate,
    };
    const root = {
      querySelectorAll: () => [node],
    } as unknown as ParentNode;
    const previous = new Map([['alpha', { left: 0, top: 0 }]]);
    expect(flipProjectCards(root, previous, true)).toBe(0);
    expect(animate).not.toHaveBeenCalled();
    expect(flipProjectCards(root, previous, false)).toBe(1);
    expect(animate).toHaveBeenCalledOnce();
  });
});
