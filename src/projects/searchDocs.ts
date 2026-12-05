import type { SearchDoc } from '@/src/interfaces/search';
import type { ProjectRecord } from '@/src/interfaces/project';

/** Kebab-case slug for a filter label. "Hardware & Software" → `hardware-and-software`. */
export function projectFilterSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function unique(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}

/**
 * Adds showcase projects that are not already indexed, and one page doc per
 * category and technology so the command palette can open a filtered explorer.
 * Existing Markdown project docs keep their URLs and gain the catalog tags.
 */
export function withProjectDiscovery(docs: readonly SearchDoc[], projects: readonly ProjectRecord[]): SearchDoc[] {
  const byId = new Map(projects.map((project) => [`project:${project.id}`, project]));
  const enriched = docs.map((doc) => {
    const project = byId.get(doc.id);
    if (!project) return doc;
    return {
      ...doc,
      category: doc.category ?? project.category,
      tags: unique([...doc.tags, ...project.technologies, project.category]),
    };
  });

  const seen = new Set(enriched.map((doc) => doc.id));
  const extra: SearchDoc[] = [];

  const add = (doc: SearchDoc) => {
    if (seen.has(doc.id)) return;
    seen.add(doc.id);
    extra.push(doc);
  };

  for (const project of projects) {
    add({
      id: `project:${project.id}`,
      type: 'project',
      title: project.title,
      url: project.writeupHref ?? `/content/projects?focus=${encodeURIComponent(project.id)}`,
      excerpt: project.excerpt,
      tags: unique([...project.technologies, project.category]),
      category: project.category,
      status: project.isDraft ? 'draft' : 'published',
    });
  }

  for (const category of unique(projects.map((project) => project.category))) {
    const slug = projectFilterSlug(category);
    add({
      id: `page:project-filter-category-${slug}`,
      type: 'page',
      title: `Projects: ${category}`,
      url: `/content/projects?category=${encodeURIComponent(category)}`,
      excerpt: `Open the project explorer filtered to ${category}.`,
      tags: [category],
    });
  }

  for (const tech of unique(projects.flatMap((project) => project.technologies))) {
    const slug = projectFilterSlug(tech);
    add({
      id: `page:project-filter-tech-${slug}`,
      type: 'page',
      title: `Projects: ${tech}`,
      url: `/content/projects?tech=${encodeURIComponent(tech)}`,
      excerpt: `Open the project explorer filtered to ${tech}.`,
      tags: [tech],
    });
  }

  return [...enriched, ...extra];
}
