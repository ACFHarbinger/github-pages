// @vitest-environment node
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  extractCitationKeys,
  extractDemoIds,
  listContentFiles,
  parseBibKeys,
  validateContentFile,
  validateFrontmatter,
} from '@/lib/content/validate';

const FIXTURES = path.join(process.cwd(), 'test', 'fixtures', 'content');

describe('content contract validator', () => {
  it('accepts a well-formed fixture', () => {
    expect(validateContentFile(path.join(FIXTURES, 'posts', 'good-fixture-post.md'))).toEqual([]);
  });

  it('reports every class of problem in a malformed fixture', () => {
    const messages = validateContentFile(path.join(FIXTURES, 'posts', 'Bad_Fixture.md')).map((issue) => issue.message);
    const expectations = [
      /kebab-case slug/,
      /unknown front-matter key "authorz"/,
      /title must be/,
      /date must be/,
      /tags must be/,
      /excerpt must be/,
      /status must be/,
      /seriesOrder requires series/,
      /KaTeX error/,
      /only h1/,
      /unknown demo id "does-not-exist"/,
      /no bibliography listed/,
      /citation key "missing-key" not found/,
    ];
    for (const pattern of expectations) expect(messages.some((m) => pattern.test(m)), String(pattern)).toBe(true);
  });

  it('extracts citation keys but ignores code, math and emails', () => {
    const md = 'See [@a2017; @b:2]. Also [see @c-d, p. 3]. Mail x@y.com. `[@code]` $[@math]$';
    expect(extractCitationKeys(md).sort()).toEqual(['a2017', 'b:2', 'c-d']);
  });

  it('extracts demo ids from leaf directives', () => {
    expect(extractDemoIds('::demo{id="tsp-vrp"}\n\n::demo{preset="x" id=bandit-rl}\n')).toEqual(['tsp-vrp', 'bandit-rl']);
  });

  it('parses bib keys and link presence', () => {
    const keys = parseBibKeys('@article{k1,\n title={T},\n doi={10.1/x}\n}\n@book{k2,\n title={B}\n}\n');
    expect(keys.get('k1')).toEqual({ type: 'article', hasLink: true });
    expect(keys.get('k2')).toEqual({ type: 'book', hasLink: false });
  });

  it('requires drafts for pages about the author', () => {
    const base = { title: 'T', date: '2026-01-01', category: 'C', tags: ['t'], excerpt: 'An excerpt long enough to pass.' };
    expect(validateFrontmatter({ ...base }, 'x.md', 'projects').some((i) => /status: draft/.test(i.message))).toBe(true);
    expect(validateFrontmatter({ ...base, status: 'draft' }, 'x.md', 'projects')).toEqual([]);
    expect(validateFrontmatter({ ...base, kind: 'timeline' }, 'x.md', 'posts').some((i) => /status: draft/.test(i.message))).toBe(true);
  });
});

describe('app/content Markdown files', () => {
  const files = listContentFiles();
  it('lists Markdown content (may be empty)', () => {
    expect(Array.isArray(files)).toBe(true);
  });
  for (const file of files) {
    it(`${path.relative(process.cwd(), file)} satisfies docs/CONTENT_CONTRACT.md`, () => {
      expect(validateContentFile(file)).toEqual([]);
    });
  }
});
