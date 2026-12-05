import { ImageResponse } from 'next/og';
import type { ContentSection } from '@/src/interfaces/content';
import type { OgImageParam } from '@/lib/content/og';
import { getOgCardModelFor, getOgImageParams } from '@/lib/content/og';
import { OG_IMAGE_SIZE } from '@/lib/content/site';

export const dynamic = 'force-static';
export const dynamicParams = false;

/**
 * `/og/<section>/<slug>.png`: a 1200x630 OpenGraph card per Markdown record,
 * rendered once at build time. The `[file]` param already ends in `.png`, so
 * the static export writes real PNG files. Only the font bundled with
 * `next/og` is used (no network fonts). A dark card with a light frame stays
 * legible whether a link preview sits on a light or a dark background.
 */
export function generateStaticParams(): OgImageParam[] {
  return getOgImageParams();
}

const COLORS = {
  bg: '#0b1220',
  panel: '#111a2e',
  frame: '#334155',
  title: '#f8fafc',
  muted: '#cbd5e1',
  accent: '#5eead4',
  accent2: '#818cf8',
  draft: '#fbbf24',
  draftText: '#1c1917',
} as const;

export async function GET(_request: Request, { params }: { params: Promise<{ section: string; file: string }> }) {
  const { section, file } = await params;
  const card = getOgCardModelFor(section as ContentSection, file);
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          backgroundColor: COLORS.bg,
          padding: 28,
        }}
      >
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            backgroundColor: COLORS.panel,
            border: `2px solid ${COLORS.frame}`,
            borderRadius: 24,
            padding: '52px 64px',
            position: 'relative',
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: 48,
              bottom: 48,
              width: 10,
              borderRadius: 5,
              backgroundImage: `linear-gradient(180deg, ${COLORS.accent}, ${COLORS.accent2})`,
            }}
          />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', fontSize: 28, letterSpacing: 3, color: COLORS.accent, textTransform: 'uppercase' }}>
              <span>{card.sectionLabel}</span>
              <span style={{ margin: '0 16px', color: COLORS.frame }}>/</span>
              <span>{card.category}</span>
            </div>
            {card.isDraft ? (
              <div
                style={{
                  display: 'flex',
                  fontSize: 26,
                  padding: '6px 20px',
                  borderRadius: 999,
                  backgroundColor: COLORS.draft,
                  color: COLORS.draftText,
                  letterSpacing: 2,
                  textTransform: 'uppercase',
                }}
              >
                Draft
              </div>
            ) : null}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontSize: card.titleSize, lineHeight: 1.15, color: COLORS.title, fontWeight: 700 }}>{card.title}</div>
            {card.tags.length > 0 ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', marginTop: 28 }}>
                {card.tags.map((tag) => (
                  <div
                    key={tag}
                    style={{
                      display: 'flex',
                      fontSize: 24,
                      color: COLORS.muted,
                      border: `2px solid ${COLORS.frame}`,
                      borderRadius: 999,
                      padding: '4px 18px',
                      marginRight: 12,
                    }}
                  >
                    {tag}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', fontSize: 26, color: COLORS.muted }}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 34, color: COLORS.title }}>{card.siteName}</span>
              <span>{card.siteHost}</span>
            </div>
            {card.date ? <span>{card.date}</span> : null}
          </div>
        </div>
      </div>
    ),
    { ...OG_IMAGE_SIZE },
  );
}
