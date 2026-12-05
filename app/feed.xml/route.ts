import { buildRssFeed } from '@/lib/content/feeds';

export const dynamic = 'force-static';

/** `/feed.xml`: RSS 2.0 feed of published content (drafts excluded), emitted at build time. */
export async function GET() {
  return new Response(await buildRssFeed(), {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
}
