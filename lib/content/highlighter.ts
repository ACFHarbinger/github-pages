import { bundledLanguages, createHighlighter, createJavaScriptRegexEngine } from 'shiki';
import type { Highlighter } from 'shiki';

/**
 * Build-time Shiki highlighter shared by every render. Uses the pure-JS regex
 * engine (no WASM to bundle) and a fixed language set; unknown languages fall
 * back to plain text inside rehype-pretty-code.
 */

export const CODE_THEMES = { light: 'github-light', dark: 'github-dark' } as const;

export const CODE_LANGUAGES = [
  'python',
  'typescript',
  'tsx',
  'javascript',
  'jsx',
  'json',
  'jsonc',
  'shellscript',
  'shellsession',
  'yaml',
  'toml',
  'ini',
  'markdown',
  'latex',
  'bibtex',
  'c',
  'cpp',
  'rust',
  'go',
  'java',
  'julia',
  'r',
  'matlab',
  'sql',
  'html',
  'css',
  'diff',
  'dockerfile',
  'make',
  'lua',
  'haskell',
  'glsl',
  'wgsl',
  'csv',
] as const;

let highlighter: Promise<Highlighter> | undefined;

export function getContentHighlighter(): Promise<Highlighter> {
  highlighter ??= createHighlighter({
    themes: [CODE_THEMES.light, CODE_THEMES.dark],
    langs: CODE_LANGUAGES.filter((lang) => lang in bundledLanguages),
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  });
  return highlighter;
}
