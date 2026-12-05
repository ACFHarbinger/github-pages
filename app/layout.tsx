import type { Metadata, Viewport } from 'next';
import { Archivo, JetBrains_Mono, Source_Serif_4 } from 'next/font/google';
import '../src/styles/tokens.css';
import './globals.css';
import '../src/styles/article.css';
import ClientLayoutWrapper from './ClientLayoutWrapper';
import { THEME_INIT_SCRIPT } from '../src/frameworks/react/components/layout/theme';
import nextConfig from '../next.config.js';

/*
 * Type system (self-hosted by next/font at build time; no runtime font CDN):
 * - Archivo (variable weight + width): interface text, and an expanded cut for
 *   display headings. The only face preloaded on every page.
 * - Source Serif 4 (optical sizes): long-form reading in posts and reports.
 * - JetBrains Mono: code, tabular data.
 * The reading and mono faces are not preloaded, so pages that do not use them
 * (the home page) never download them.
 */
const sans = Archivo({
  subsets: ['latin'],
  axes: ['wdth'],
  variable: '--font-sans',
  display: 'swap',
});

const reading = Source_Serif_4({
  subsets: ['latin'],
  axes: ['opsz'],
  style: ['normal', 'italic'],
  variable: '--font-reading',
  display: 'swap',
  preload: false,
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
  preload: false,
});

const basePath = nextConfig.basePath || '';

export const metadata: Metadata = {
  title: 'ACF | Harbinger',
  description: 'Personal blog and portfolio.',
  icons: {
    icon: `${basePath}/favicon.ico`,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f4f6f9' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0f1a' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The init script sets `dark` / colorScheme before hydration, so the class
    // list legitimately differs from the server markup.
    <html lang="en" className={`${sans.variable} ${reading.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>
        {/*
          Blocking theme script as the first child of <body>, not in an explicit
          <head>: anything injected into <head> before hydration (browser
          extensions, the Cypress proxy) shifts React's <head> children and
          fails hydration of the whole document (React #418/#423). It still runs
          before any content is painted, so there is no theme flash.
        */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <ClientLayoutWrapper>{children}</ClientLayoutWrapper>
      </body>
    </html>
  );
}
