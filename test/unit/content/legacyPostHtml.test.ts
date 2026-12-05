import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { focusLegacyCodeBlocks } from '@/lib/content/legacyPostHtml';

const root = process.cwd();

function documentOf(relativePath: string): Document {
  const html = readFileSync(path.join(root, relativePath), 'utf8');
  return new DOMParser().parseFromString(html, 'text/html');
}

function unnamedSelectIds(doc: Document): string[] {
  return [...doc.querySelectorAll('select')]
    .filter((select) => {
      const id = select.id;
      const labelled =
        select.getAttribute('aria-label') ||
        select.getAttribute('aria-labelledby') ||
        select.closest('label') ||
        (id && doc.querySelector(`label[for="${id}"]`));
      return !labelled;
    })
    .map((select) => select.id || select.outerHTML.slice(0, 80));
}

describe('focusLegacyCodeBlocks', () => {
  it('adds tabindex to a code block that cannot be focused', () => {
    expect(focusLegacyCodeBlocks('<pre><code>x = 1</code></pre>')).toBe(
      '<pre tabindex="0"><code>x = 1</code></pre>',
    );
  });

  it('keeps an author-supplied tabindex and other attributes', () => {
    const html = '<pre class="language-python" tabindex="0"><code>pass</code></pre>';
    expect(focusLegacyCodeBlocks(html)).toBe(html);
    expect(focusLegacyCodeBlocks('<pre class="sample"><code>pass</code></pre>')).toBe(
      '<pre tabindex="0" class="sample"><code>pass</code></pre>',
    );
  });

  it('leaves markup with no code block unchanged', () => {
    expect(focusLegacyCodeBlocks('<p>No code</p>')).toBe('<p>No code</p>');
  });
});

describe('legacy report select names', () => {
  it('associates every local-ai select with its visible label', () => {
    const doc = documentOf('public/reports/html/Local_AI_Coding.html');
    expect(unnamedSelectIds(doc)).toEqual([]);
    expect(doc.querySelector('label[for="modelSize"]')?.textContent).toMatch(/Model Size/);
    expect(doc.querySelector('label[for="quantLevel"]')?.textContent).toMatch(/Quantization/);
  });

  it('associates every semantic-search select with its visible label', () => {
    const doc = documentOf('public/reports/html/Semantic_Search.html');
    expect(unnamedSelectIds(doc)).toEqual([]);
    expect(doc.querySelector('label[for="inputModality"]')?.textContent).toMatch(/Search/);
    expect(doc.querySelector('label[for="inputDomain"]')?.textContent).toMatch(/Domain/);
    expect(doc.querySelector('label[for="inputScale"]')?.textContent).toMatch(/Scale/);
  });

  it('names the anime model select from the visible Select Model text', () => {
    const doc = documentOf('public/reports/html/Anime_Gen_Model.html');
    expect(doc.getElementById('modelSelectLabel')?.textContent).toMatch(/Select Model/);
    const script = readFileSync(path.join(root, 'public/reports/javascript/Anime_Gen_Model.js'), 'utf8');
    expect(script).toContain("selectEl.id = 'modelSelect'");
    expect(script).toContain("selectEl.setAttribute('aria-labelledby', 'modelSelectLabel')");
  });
});

describe('RL notes legacy post', () => {
  const html = readFileSync(path.join(root, 'public/posts/Notes_on_RL_an_Introduction.html'), 'utf8');

  it('points the chapter 8 link at the tabular-methods heading', () => {
    expect(html).not.toContain('tabula-methods');
    expect(html).toContain('href="#chapter-8-planning-and-learning-with-tabular-methods"');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect(doc.getElementById('chapter-8-planning-and-learning-with-tabular-methods')?.tagName).toBe('H2');
  });
});
