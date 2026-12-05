/**
 * Legacy posts are stored as HTML and injected by `PostWrapper`. Markdown
 * posts already get a focusable code block from the rehype pipeline; this
 * gives the legacy HTML the same keyboard path for `overflow-x: auto` regions.
 */
export function focusLegacyCodeBlocks(html: string): string {
  return html.replace(/<pre\b([^>]*)>/gi, (full, attrs: string) => {
    if (/\btabindex\s*=/i.test(attrs)) return full;
    return `<pre tabindex="0"${attrs}>`;
  });
}
