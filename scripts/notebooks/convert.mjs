/**
 * Pure(ish) Jupyter notebook -> sanitized JSON conversion used by
 * scripts/notebooks/export.mjs and by the unit tests. No file-system access:
 * images are returned as buffers for the caller to write.
 *
 * Output document (consumed by app/lab/notebooks/[name]/page.tsx through
 * src/frameworks/react/components/analysis/notebooks/types.ts):
 *   - markdown cells -> `html` rendered with remark-gfm and sanitized with
 *     rehype-sanitize's default (GitHub) schema; raw HTML in Markdown is dropped.
 *   - code cells -> plain `source` plus Shiki `tokens` ([text, color][] per
 *     line), so the page never injects highlighter HTML.
 *   - stream / text/plain outputs -> plain text (ANSI codes stripped, local
 *     paths redacted, long text truncated).
 *   - image/png (and image/jpeg) outputs -> separate files under
 *     public/data/notebooks/<name>/, referenced by site-relative `src`.
 *   - text/html outputs -> sanitized with the default schema (no scripts,
 *     styles, event handlers or data: URLs); text/markdown is rendered like a
 *     markdown cell; everything else (widgets, JS, SVG) is dropped and noted.
 *   - errors -> ename / evalue / traceback as redacted plain text.
 * No timestamps are written, so exporting twice gives identical files.
 */
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeParse from 'rehype-parse';
import rehypeSanitize from 'rehype-sanitize';
import rehypeStringify from 'rehype-stringify';
import { createHighlighter } from 'shiki';

export const MAX_TEXT_CHARS = 20000;
export const CODE_THEME = 'github-dark';
const SUPPORTED_LANGS = ['python', 'javascript', 'typescript', 'bash', 'json', 'r', 'julia', 'sql'];

/** Strips ANSI escape sequences (colored tracebacks). */
export function stripAnsi(text) {
  // eslint-disable-next-line no-control-regex
  return text.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\u001b[@-_]/g, '');
}

/** Replaces home directories and kernel temp paths so local machine details are not published. */
export function redactPaths(text) {
  return text
    .replace(/\/(?:home|Users)\/[^/\s'"]+/g, '~')
    .replace(/[A-Za-z]:\\Users\\[^\\\s'"]+/g, '~')
    .replace(/\/tmp\/ipykernel_\d+\/\d+\.py/g, '<ipython-input>')
    .replace(/\/var\/folders\/[^\s'"]+\/ipykernel_\d+\/\d+\.py/g, '<ipython-input>');
}

export function cleanText(text, max = MAX_TEXT_CHARS) {
  const clean = redactPaths(stripAnsi(text)).replace(/\r\n?/g, '\n');
  if (clean.length <= max) return { text: clean, truncated: false };
  return { text: `${clean.slice(0, max)}\n… [output truncated: ${clean.length - max} more characters]`, truncated: true };
}

const joinSource = (src) => (Array.isArray(src) ? src.join('') : typeof src === 'string' ? src : '');

const markdownProcessor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype)
  .use(rehypeSanitize)
  .use(rehypeStringify);

const htmlProcessor = unified().use(rehypeParse, { fragment: true }).use(rehypeSanitize).use(rehypeStringify);

export async function renderMarkdown(markdown) {
  return String(await markdownProcessor.process(markdown));
}

export async function sanitizeHtml(html) {
  return String(await htmlProcessor.process(html));
}

let highlighterPromise = null;
function getHighlighter() {
  if (!highlighterPromise) highlighterPromise = createHighlighter({ themes: [CODE_THEME], langs: SUPPORTED_LANGS });
  return highlighterPromise;
}

const COLOR_RE = /^#[0-9a-f]{3,8}$/i;

/** Shiki tokens as plain data: one array per line of [text, color?] pairs. */
export async function highlightCode(code, lang) {
  const hl = await getHighlighter();
  const language = SUPPORTED_LANGS.includes(lang) ? lang : 'text';
  if (language === 'text') return code.split('\n').map((line) => [[line]]);
  const { tokens } = hl.codeToTokens(code, { lang: language, theme: CODE_THEME });
  return tokens.map((line) => line.map((t) => (t.color && COLOR_RE.test(t.color) ? [t.content, t.color] : [t.content])));
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Width/height from a PNG IHDR chunk, or null if the buffer is not a PNG. */
export function pngSize(buf) {
  if (buf.length < 24 || PNG_MAGIC.some((b, i) => buf[i] !== b)) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function isJpeg(buf) {
  return buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

/**
 * @param {unknown} nb parsed .ipynb JSON (nbformat 4)
 * @param {{ name: string, title: string, description?: string, status?: 'draft', draftReason?: string,
 *           sourcePath?: string, imageAlt?: Record<string, string> }} entry manifest entry
 * @returns {Promise<{ doc: object, images: Array<{ file: string, data: Buffer }> }>}
 */
export async function convertNotebook(nb, entry) {
  if (!nb || typeof nb !== 'object' || !Array.isArray(nb.cells)) throw new Error(`${entry.name}: not a Jupyter notebook (no cells array).`);
  if (typeof nb.nbformat === 'number' && nb.nbformat < 4) throw new Error(`${entry.name}: nbformat ${nb.nbformat} is not supported (need 4).`);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.name)) throw new Error(`Notebook name "${entry.name}" must be kebab-case.`);

  const lang = String(nb.metadata?.language_info?.name ?? nb.metadata?.kernelspec?.language ?? 'python').toLowerCase();
  const images = [];
  const cells = [];
  const stats = { cells: 0, codeCells: 0, markdownCells: 0, outputs: 0, images: 0, errors: 0, dropped: 0 };
  let codeIndex = 0;

  for (const [cellIdx, cell] of nb.cells.entries()) {
    const source = joinSource(cell.source);
    stats.cells += 1;
    if (cell.cell_type === 'markdown') {
      stats.markdownCells += 1;
      cells.push({ type: 'markdown', html: await renderMarkdown(redactPaths(source)) });
      continue;
    }
    if (cell.cell_type === 'raw') {
      cells.push({ type: 'raw', text: cleanText(source).text });
      continue;
    }
    if (cell.cell_type !== 'code') continue;
    stats.codeCells += 1;
    codeIndex += 1;
    const code = redactPaths(source).replace(/\s+$/, '');
    const outputs = [];
    for (const [outIdx, out] of (Array.isArray(cell.outputs) ? cell.outputs : []).entries()) {
      const id = `${cellIdx}-${outIdx}`;
      if (out.output_type === 'stream') {
        const { text, truncated } = cleanText(joinSource(out.text));
        if (text.trim()) outputs.push({ type: 'stream', name: out.name === 'stderr' ? 'stderr' : 'stdout', text, truncated });
        continue;
      }
      if (out.output_type === 'error') {
        stats.errors += 1;
        const tb = Array.isArray(out.traceback) ? out.traceback.join('\n') : '';
        outputs.push({
          type: 'error',
          ename: cleanText(String(out.ename ?? 'Error'), 200).text,
          evalue: cleanText(String(out.evalue ?? ''), 2000).text,
          traceback: cleanText(tb).text,
        });
        continue;
      }
      if (out.output_type !== 'display_data' && out.output_type !== 'execute_result') continue;
      const data = out.data ?? {};
      const plain = data['text/plain'] !== undefined ? cleanText(joinSource(data['text/plain'])).text : '';
      if (typeof data['image/png'] === 'string' || typeof data['image/jpeg'] === 'string') {
        const isPng = typeof data['image/png'] === 'string';
        const buf = Buffer.from(String(isPng ? data['image/png'] : data['image/jpeg']).replace(/\s+/g, ''), 'base64');
        const size = isPng ? pngSize(buf) : null;
        if ((isPng && !size) || (!isPng && !isJpeg(buf))) {
          stats.dropped += 1;
          outputs.push({ type: 'omitted', reason: 'An image output could not be decoded and was left out.' });
          continue;
        }
        const file = `${id}.${isPng ? 'png' : 'jpg'}`;
        images.push({ file, data: buf });
        stats.images += 1;
        outputs.push({
          type: 'image',
          src: `/data/notebooks/${entry.name}/${file}`,
          alt: entry.imageAlt?.[id] ?? `Figure output of code cell ${codeIndex}${plain ? ` (${plain})` : ''}`,
          ...(size ?? {}),
        });
      } else if (typeof data['text/html'] === 'string' || Array.isArray(data['text/html'])) {
        const html = await sanitizeHtml(joinSource(data['text/html']));
        if (html.trim()) outputs.push({ type: 'html', html: redactPaths(html) });
        else {
          stats.dropped += 1;
          outputs.push({ type: 'omitted', reason: 'An HTML output had no safe content and was left out.' });
        }
      } else if (data['text/markdown'] !== undefined) {
        outputs.push({ type: 'html', html: await renderMarkdown(redactPaths(joinSource(data['text/markdown']))) });
      } else if (plain) {
        outputs.push({ type: 'text', text: plain });
      } else {
        stats.dropped += 1;
        outputs.push({ type: 'omitted', reason: `An output of type ${Object.keys(data).join(', ') || 'unknown'} is not shown on the web.` });
      }
    }
    stats.outputs += outputs.length;
    cells.push({
      type: 'code',
      index: codeIndex,
      executionCount: typeof cell.execution_count === 'number' ? cell.execution_count : null,
      source: code,
      tokens: await highlightCode(code, lang),
      outputs,
    });
  }

  const doc = {
    name: entry.name,
    title: entry.title,
    description: entry.description ?? '',
    status: 'draft',
    draftReason: entry.draftReason ?? 'Outputs pending author review.',
    sourcePath: entry.sourcePath ?? '',
    language: lang,
    codeTheme: CODE_THEME,
    stats,
    cells,
  };
  return { doc, images };
}

/** Summary entry for public/data/notebooks/index.json. */
export function indexEntry(doc) {
  return { name: doc.name, title: doc.title, description: doc.description, status: doc.status, stats: doc.stats };
}
