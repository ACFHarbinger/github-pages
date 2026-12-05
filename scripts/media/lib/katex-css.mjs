/**
 * KaTeX's stylesheet references woff2, woff, and ttf for every face. Browsers
 * this site already requires use woff2, so the extra formats only add CSS and
 * copied font files. `urlPrefix` replaces the `fonts/` directory (a path
 * relative to the stylesheet that webpack can resolve).
 */
export function woff2OnlyCss(css, urlPrefix) {
  if (!css.includes('@font-face')) throw new Error('KaTeX CSS has no @font-face rules to trim.');
  let faces = 0;
  const next = css.replace(/@font-face\{[^}]*\}/g, (block) => {
    const woff2 = block.match(/url\(fonts\/([^)]+\.woff2)\) format\("woff2"\)/);
    if (!woff2) return block;
    faces += 1;
    const src = `src:url(${urlPrefix}${woff2[1]}) format("woff2")`;
    return block.replace(/src:[^}]+/, src);
  });
  if (!faces) throw new Error('KaTeX CSS had no woff2 font faces.');
  if (next.includes('.woff)') || next.includes('.ttf)')) {
    throw new Error('KaTeX CSS still references woff or ttf fonts.');
  }
  return next;
}
