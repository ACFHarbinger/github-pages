import { buildAtomFeed } from '@/lib/content/feeds';

export const dynamic = 'force-static';

/** `/atom.xml`: Atom 1.0 feed of published content (drafts excluded), emitted at build time. */
export async function GET() {
  return new Response(await buildAtomFeed(), {
    headers: { 'Content-Type': 'application/atom+xml; charset=utf-8' },
  });
}
