import { assembleProjectCatalog } from '@/src/projects/catalog';
import type { ProjectRecord } from '@/src/interfaces/project';
import { getSectionSlugs } from './loader';

/**
 * Build-time project catalog. Write-up links are attached only when
 * `app/content/projects/<slug>.md` is part of the content set being built.
 * Safe for server components. Do not import from client components:
 * the loader reads the filesystem.
 */
export function buildProjectCatalog(): ProjectRecord[] {
  return assembleProjectCatalog(new Set(getSectionSlugs('projects')));
}

export function projectBySlug(slug: string): ProjectRecord | undefined {
  return buildProjectCatalog().find((project) => project.id === slug);
}
