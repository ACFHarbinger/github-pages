// @vitest-environment node
import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { describe, expect, it } from 'vitest';
import { prefixUrl, renderMarkdown } from '@/lib/content/render';

const FIXTURE = path.join(process.cwd(), 'test', 'fixtures', 'content', 'site', 'posts', 'fixture-linear-programs.md');

async function renderFixture(urlPrefix = '/github-pages') {
  const { content, data } = matter(fs.readFileSync(FIXTURE, 'utf8'));
  return renderMarkdown(content, { bibliography: data.bibliography as string[], urlPrefix });
}

describe('renderMarkdown', () => {
  it('renders inline and display math with KaTeX', async () => {
    const result = await renderMarkdown('Inline $a^2$ and\n\n$$\n\\int_0^1 x\\,dx\n$$\n');
    expect(result.html).toContain('class="katex"');
    expect(result.html).toContain('katex-display');
    expect(result.hasMath).toBe(true);
  });

  it('highlights fenced code at build time with light and dark themes', async () => {
    const result = await renderMarkdown('```python title="a.py"\nx = 1\n```\n');
    expect(result.html).toContain('data-rehype-pretty-code-figure');
    expect(result.html).toMatch(/--shiki-dark/);
    expect(result.html).toContain('a.py');
  });

  it('turns GitHub alerts into callouts, numbering math environments', async () => {
    const md = '> [!THEOREM] Name\n> Body $x$.\n\n> [!THEOREM]\n> Second.\n\n> [!NOTE]\n> Note body.\n\n> [!PROOF]\n> Done.\n';
    const result = await renderMarkdown(md);
    expect(result.html).toContain('class="callout callout--theorem"');
    expect(result.html).toContain('id="callout-theorem-2"');
    expect(result.html).toContain('Theorem 1');
    expect(result.html).toContain('role="note"');
    expect(result.html).toContain('callout--proof');
    expect(result.callouts.map((c) => c.type)).toEqual(['theorem', 'theorem', 'note', 'proof']);
    expect(result.callouts[0].title).toBe('Name');
  });

  it('leaves ordinary blockquotes alone', async () => {
    const result = await renderMarkdown('> just a quote\n');
    expect(result.html).toContain('<blockquote>');
    expect(result.callouts).toEqual([]);
  });

  it('renders GFM footnotes with a Notes heading', async () => {
    const result = await renderMarkdown('Text.[^a]\n\n[^a]: The note.\n');
    expect(result.html).toContain('data-footnotes');
    expect(result.html).toContain('The note.');
    expect(result.hasFootnotes).toBe(true);
  });

  it('numbers citations and builds a bibliography from BibTeX', async () => {
    const result = await renderFixture();
    expect(result.citedEntries.map((c) => c.key)).toEqual(['BERNARDO20172947', 'HOOS200513', 'baty2023combinatorial', 'greif2024combinatorial']);
    expect(result.citedEntries.map((c) => c.number)).toEqual([1, 2, 3, 4]);
    expect(result.html).toContain('href="#ref-BERNARDO20172947"');
    expect(result.html).toContain('role="doc-biblioref"');
    expect(result.html).toMatch(/\[see <a[^>]*>2<\/a>, ch\. 1\]/);
    expect(result.bibliographyHtml).toContain('<ol class="bibliography">');
    expect(result.bibliographyHtml).toContain('id="ref-HOOS200513"');
    expect(result.missingCitations).toEqual([]);
  });

  it('does not treat emails or code as citations', async () => {
    const result = await renderFixture();
    expect(result.html).toContain('user@example.com');
    expect(result.html).toContain('[@code]');
  });

  it('flags unknown citation keys and throws in strict mode', async () => {
    const result = await renderMarkdown('See [@nope].');
    expect(result.missingCitations).toEqual(['nope']);
    expect(result.html).toContain('citation__missing');
    await expect(renderMarkdown('See [@nope].', { strict: true })).rejects.toThrow(/nope/);
  });

  it('turns ::demo directives into slots with a static fallback', async () => {
    const result = await renderFixture();
    expect(result.demoIds).toEqual(['simplex-2d']);
    expect(result.html).toContain('data-demo-slot');
    expect(result.html).toContain('data-demo-id="simplex-2d"');
    expect(result.html).toContain('data-demo-preset="classic"');
    expect(result.html).toContain('data-demo-params="{&#x22;speed&#x22;:&#x22;2&#x22;}"');
    expect(result.html).toContain('href="/github-pages/lab/simplex-2d"');
    expect(result.html).toContain('demo-embed__summary');
  });

  it('renders a notice for unknown demo ids and keeps other directives as text', async () => {
    const result = await renderMarkdown('::demo{id="nope"}\n\nAt 10:30 the ratio a:b held.\n');
    expect(result.demoIds).toEqual([]);
    expect(result.demos[0]).toMatchObject({ id: 'nope', known: false });
    expect(result.html).toContain('demo-embed--unknown');
    expect(result.html).toContain('10:30');
    expect(result.html).toContain('a:b');
  });

  it('prefixes root-relative links and images with basePath', async () => {
    const md = '[a](/content/posts/x) [b](https://example.com) [c](#h) ![alt](/images/posts/x/f.svg) [d](/github-pages/lab)';
    const result = await renderMarkdown(md, { urlPrefix: '/github-pages' });
    expect(result.html).toContain('href="/github-pages/content/posts/x"');
    expect(result.html).toContain('href="https://example.com"');
    expect(result.html).toContain('href="#h"');
    expect(result.html).toContain('src="/github-pages/images/posts/x/f.svg"');
    expect(result.html).toContain('href="/github-pages/lab"');
    const abs = await renderMarkdown(md, { absoluteUrls: true });
    expect(abs.html).toContain('href="https://acfharbinger.github.io/github-pages/content/posts/x"');
    expect(abs.html).toContain('href="https://acfharbinger.github.io/github-pages/lab"');
  });

  it('prefixUrl handles edge cases', () => {
    expect(prefixUrl('/x', '/bp')).toBe('/bp/x');
    expect(prefixUrl('//cdn/x', '/bp')).toBe('//cdn/x');
    expect(prefixUrl('rel/x', '/bp')).toBe('rel/x');
    expect(prefixUrl('/bp/x', '/bp', '/bp')).toBe('/bp/x');
    expect(prefixUrl('/x', '')).toBe('/x');
  });

  it('adds heading ids, anchors and a TOC', async () => {
    const result = await renderMarkdown('## First $x$\n\n### Sub\n\n## Second\n');
    expect(result.toc.map((t) => [t.id, t.depth])).toEqual([
      ['first-x', 2],
      ['sub', 3],
      ['second', 2],
    ]);
    expect(result.html).toContain('class="heading-anchor"');
    expect(result.toc[0].text).toContain('x');
  });

  it('drops raw HTML', async () => {
    const result = await renderMarkdown('<script>alert(1)</script>\n\nok');
    expect(result.html).not.toContain('<script');
  });

  it('wraps tables in a focusable scroller and estimates reading time', async () => {
    const result = await renderFixture();
    expect(result.html).toContain('class="table-scroll"');
    expect(result.readingTimeMinutes).toBeGreaterThanOrEqual(1);
  });
});
