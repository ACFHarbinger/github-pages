import { LEGACY_OTHER, LEGACY_POSTS, LEGACY_REPORTS } from '@/lib/content/legacy';
import { DEMO_CATALOG, DEMO_IDS } from '@/src/demos/catalog';
import { SEARCH_INDEX_VERSION } from '@/src/interfaces/search';
import type { SearchDoc, SearchIndexFile } from '@/src/interfaces/search';

export const dynamic = 'force-static';

const SECTION_PAGES: SearchDoc[] = [
  { id: 'page:home', type: 'page', title: 'Home', url: '/', excerpt: 'Research observatory home page.', tags: [] },
  { id: 'page:about', type: 'page', title: 'About', url: '/content/about', excerpt: 'Biography and contact.', tags: [] },
  { id: 'page:projects', type: 'page', title: 'Projects', url: '/content/projects', excerpt: 'Project case studies.', tags: [] },
  { id: 'page:reports', type: 'page', title: 'Reports', url: '/content/reports', excerpt: 'Long-form research reports.', tags: [] },
  { id: 'page:posts', type: 'page', title: 'Posts', url: '/content/posts', excerpt: 'Technical notes and articles.', tags: [] },
  { id: 'page:tools', type: 'page', title: 'Tools', url: '/content/tools', excerpt: 'Tool and workflow notes.', tags: [] },
  { id: 'page:media', type: 'page', title: 'Media', url: '/content/media', excerpt: 'Anime, film and television notes.', tags: [] },
  { id: 'page:other', type: 'page', title: 'Other', url: '/content/other', excerpt: 'Miscellaneous essays.', tags: [] },
  { id: 'page:lab', type: 'page', title: 'Lab', url: '/lab', excerpt: 'Interactive in-browser demos.', tags: [] },
];

/**
 * Baseline search index: section pages, legacy items and the demo catalog.
 * The content engine (lane 2) extends this with every Markdown record and its
 * plain-text body; keep the `SearchIndexFile` shape stable.
 */
export function GET() {
  const docs: SearchDoc[] = [
    ...SECTION_PAGES,
    ...LEGACY_POSTS.map<SearchDoc>((item) => ({
      id: `post:${item.slug}`,
      type: 'post',
      title: item.title,
      url: `/content/posts/${item.slug}`,
      excerpt: item.excerpt,
      tags: item.tags,
      category: item.category,
      date: item.date,
      status: 'published',
    })),
    ...LEGACY_REPORTS.map<SearchDoc>((item) => ({
      id: `report:${item.slug}`,
      type: 'report',
      title: item.title,
      url: `/content/reports/${item.slug}`,
      excerpt: item.excerpt,
      tags: item.tags,
      category: item.category,
      status: 'published',
    })),
    ...LEGACY_OTHER.map<SearchDoc>((item) => ({
      id: `other:${item.slug}`,
      type: 'other',
      title: item.title,
      url: `/content/other/${item.slug}`,
      excerpt: item.excerpt,
      tags: item.tags,
      category: item.category,
      status: 'published',
    })),
    ...DEMO_IDS.map<SearchDoc>((id) => ({
      id: `demo:${id}`,
      type: 'demo',
      title: DEMO_CATALOG[id].title,
      url: `/lab/${id}`,
      excerpt: DEMO_CATALOG[id].summary,
      tags: [...DEMO_CATALOG[id].tags],
    })),
  ];
  const body: SearchIndexFile = { version: SEARCH_INDEX_VERSION, docs };
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
}
