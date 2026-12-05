import type { MetadataRoute } from 'next';
import { buildSitemap } from '@/lib/content/sitemap';
import { DEMO_IDS } from '@/src/demos/catalog';
import { DEMO_LOADERS } from '@/src/demos/registry';

export const dynamic = 'force-static';

/** `/sitemap.xml`: published pages only (no drafts, no unregistered demos). */
export default function sitemap(): MetadataRoute.Sitemap {
  return buildSitemap({ registeredDemoIds: DEMO_IDS.filter((id) => Boolean(DEMO_LOADERS[id])) });
}
