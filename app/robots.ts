import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/content/site';

export const dynamic = 'force-static';

/**
 * `/robots.txt`. Note: GitHub Pages serves this project site under
 * `/github-pages`, so crawlers only honour a robots.txt at the origin root;
 * this file still documents the sitemap location for tools that read it.
 * Draft pages opt out individually with `robots: noindex`.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/' }],
    sitemap: absoluteUrl('/sitemap.xml'),
  };
}
