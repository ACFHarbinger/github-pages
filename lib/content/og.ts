import type { ContentSection } from '@/src/interfaces/content';
import type { ContentEntry } from './loader';
import { getAllContent, getRecord } from './loader';
import { EMPTY_SECTION_SLUG } from './routes';
import { SECTION_INFO, SITE_NAME, SITE_URL } from './site';

/**
 * Build-time OpenGraph images: one PNG per Markdown record (drafts included,
 * since their pages exist too), emitted at `/og/<section>/<slug>.png` by
 * `app/og/[section]/[file]/route.tsx`. The route segment param carries the
 * `.png` extension so the static export writes real `.png` files that GitHub
 * Pages serves as `image/png`.
 */

export const OG_FILE_EXTENSION = '.png';

export interface OgImageParam {
  section: ContentSection;
  /** `<slug>.png`. */
  file: string;
}

/** Static params for the OG route: every record of every section. Never empty. */
export function getOgImageParams(entries: readonly ContentEntry[] = getAllContent()): OgImageParam[] {
  const params = entries
    .filter((entry) => entry.slug !== EMPTY_SECTION_SLUG)
    .map((entry) => ({ section: entry.section, file: `${entry.slug}${OG_FILE_EXTENSION}` }));
  // `output: "export"` refuses a dynamic route with no params: emit a placeholder
  // image (the generic site card) when there is no Markdown content yet.
  return params.length > 0 ? params : [{ section: 'posts', file: `${EMPTY_SECTION_SLUG}${OG_FILE_EXTENSION}` }];
}

/** `<slug>.png` -> `<slug>`; `undefined` for any other extension. */
export function slugFromOgFile(file: string): string | undefined {
  if (!file.endsWith(OG_FILE_EXTENSION)) return undefined;
  const slug = file.slice(0, -OG_FILE_EXTENSION.length);
  return slug.length > 0 ? slug : undefined;
}

/**
 * Text that the bundled Noto Sans (Latin) font can draw: inline TeX is
 * unwrapped, other scripts and symbols are dropped. Keeping to covered glyphs
 * also stops the image renderer from fetching fallback fonts over the network.
 */
/** TeX operators that read as words (`\\max` -> "max"); other commands are dropped. */
const TEX_WORD_OPERATORS = new Set(['max', 'min', 'arg', 'argmax', 'argmin', 'log', 'ln', 'exp', 'sin', 'cos', 'tan', 'lim', 'sup', 'inf', 'det', 'Pr', 'mod']);

export function ogSafeText(text: string): string {
  return text
    .replace(/\$\$?([^$]*)\$\$?/g, (_match, tex: string) =>
      tex
        .replace(/\\([a-zA-Z]+)\s*/g, (_cmd, name: string) => (TEX_WORD_OPERATORS.has(name) ? `${name} ` : ''))
        .replace(/[{}^_\\]/g, ''),
    )
    .normalize('NFC')
    .replace(/[^\u0020-\u024F\u2010-\u2027\u2030-\u205E]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface OgCardModel {
  title: string;
  /** Category, upper-cased by the renderer. */
  category: string;
  sectionLabel: string;
  siteName: string;
  /** Host and path shown in the footer (`acfharbinger.github.io/github-pages`). */
  siteHost: string;
  date?: string;
  isDraft: boolean;
  tags: string[];
  /** Title font size in px, smaller for longer titles. */
  titleSize: number;
}

export function ogTitleSize(title: string): number {
  const n = title.length;
  if (n <= 32) return 72;
  if (n <= 60) return 60;
  if (n <= 90) return 50;
  return 42;
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}\u2026`;
}

const SITE_HOST = SITE_URL.replace(/^https?:\/\//, '');

/** Card data for an entry, or the generic site card when `entry` is undefined. */
export function getOgCardModel(entry: ContentEntry | undefined): OgCardModel {
  if (!entry) {
    return { title: SITE_NAME, category: 'Research notes', sectionLabel: 'Site', siteName: SITE_NAME, siteHost: SITE_HOST, isDraft: false, tags: [], titleSize: 72 };
  }
  const title = truncate(ogSafeText(entry.title) || SITE_NAME, 120);
  return {
    title,
    category: truncate(ogSafeText(entry.category), 40),
    sectionLabel: SECTION_INFO[entry.section].label,
    siteName: SITE_NAME,
    siteHost: SITE_HOST,
    date: entry.date,
    isDraft: entry.isDraft,
    tags: entry.tags.map(ogSafeText).filter(Boolean).slice(0, 4).map((tag) => truncate(tag, 24)),
    titleSize: ogTitleSize(title),
  };
}

/** Card data for a route param pair. */
export function getOgCardModelFor(section: ContentSection, file: string): OgCardModel {
  const slug = slugFromOgFile(file);
  return getOgCardModel(slug ? getRecord(section, slug) : undefined);
}
