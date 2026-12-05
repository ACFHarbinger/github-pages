import { buildSearchIndex, registeredDemoIds } from '@/lib/content/search';
import { DEMO_LOADERS } from '@/src/demos/registry';

export const dynamic = 'force-static';

/**
 * Static client search index (`/search-index.json`, `SearchIndexFile` shape):
 * section pages, legacy items, every Markdown record (drafts flagged
 * `status: 'draft'`) with a plain-text body, tag and series pages, registered
 * demos, and project-explorer filter pages. Built by `lib/content/search.ts`.
 */
export function GET() {
  const body = buildSearchIndex({ registeredDemoIds: registeredDemoIds(DEMO_LOADERS) });
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
}
