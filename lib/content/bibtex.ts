import fs from 'fs';
import path from 'path';

/**
 * Small, dependency-free BibTeX parser and reference formatter for the
 * content engine. Handles `@string` macros, `#` concatenation, nested braces,
 * quoted values, `@comment`/`@preamble`, common LaTeX accents and name lists.
 * Pure Node; never import from client components.
 */

export const BIBLIOGRAPHY_DIR = path.join(process.cwd(), 'public', 'docs', 'bibliography');

export interface BibName {
  /** Family name ("von" particle included, e.g. "van der Waals"). */
  family: string;
  /** Given names, if any. */
  given?: string;
  /** Name suffix ("Jr."). */
  suffix?: string;
  /** True for corporate/brace-protected names ("{OpenAI}") that must not be split. */
  literal?: boolean;
}

/** A CSL-like BibTeX entry with cleaned (Unicode, brace-free) values. */
export interface BibEntry {
  key: string;
  /** Lower-case entry type: article, inproceedings, book, misc, ... */
  type: string;
  title: string;
  authors: BibName[];
  editors: BibName[];
  year?: string;
  month?: string;
  /** Journal, booktitle, school, institution or howpublished, depending on type. */
  venue?: string;
  publisher?: string;
  volume?: string;
  number?: string;
  pages?: string;
  url?: string;
  /** Bare DOI (`10.xxxx/...`), resolver prefix stripped. */
  doi?: string;
  eprint?: string;
  archivePrefix?: string;
  primaryClass?: string;
  isbn?: string;
  note?: string;
  /** Every field, lower-case keys, cleaned values. */
  fields: Record<string, string>;
}

export interface BibParseError {
  offset: number;
  message: string;
}

export interface BibParseResult {
  entries: BibEntry[];
  errors: BibParseError[];
}

const MONTHS: Record<string, string> = {
  jan: 'January',
  feb: 'February',
  mar: 'March',
  apr: 'April',
  may: 'May',
  jun: 'June',
  jul: 'July',
  aug: 'August',
  sep: 'September',
  oct: 'October',
  nov: 'November',
  dec: 'December',
};

/** Fields whose values are identifiers/URLs and must not get LaTeX text treatment. */
const VERBATIM_FIELDS = new Set(['url', 'doi', 'eprint', 'isbn', 'issn', 'file', 'archiveprefix', 'primaryclass']);

// ---------------------------------------------------------------------------
// LaTeX -> Unicode
// ---------------------------------------------------------------------------

const COMBINING: Record<string, string> = {
  "'": '\u0301',
  '`': '\u0300',
  '^': '\u0302',
  '"': '\u0308',
  '~': '\u0303',
  '=': '\u0304',
  '.': '\u0307',
  u: '\u0306',
  v: '\u030C',
  H: '\u030B',
  c: '\u0327',
  k: '\u0328',
  r: '\u030A',
  d: '\u0323',
  b: '\u0331',
};

const SYMBOLS: Record<string, string> = {
  ss: 'ß',
  o: 'ø',
  O: 'Ø',
  aa: 'å',
  AA: 'Å',
  ae: 'æ',
  AE: 'Æ',
  oe: 'œ',
  OE: 'Œ',
  l: 'ł',
  L: 'Ł',
  i: 'ı',
  j: 'ȷ',
  dh: 'ð',
  DH: 'Ð',
  th: 'þ',
  TH: 'Þ',
  textendash: '–',
  textemdash: '—',
  textquoteright: '’',
  textquoteleft: '‘',
  textquotedblleft: '“',
  textquotedblright: '”',
  ldots: '…',
  dots: '…',
  textellipsis: '…',
  S: '§',
  P: '¶',
  copyright: '©',
  textregistered: '®',
  texttrademark: '™',
  textasciitilde: '~',
  textbackslash: '\\',
  LaTeX: 'LaTeX',
  TeX: 'TeX',
};

/** Converts common LaTeX markup in BibTeX text fields to plain Unicode. */
export function latexToUnicode(input: string): string {
  let s = input;
  // Accents: \'{e}, \'e, {\'e}, \"{\i}, \c{c}, \v s
  const accentBase = (base: string) => (base === '\\i' ? 'i' : base === '\\j' ? 'j' : base);
  s = s.replace(/\\([`'^"~=.])\s*(?:\{\s*(\\[ij]|[A-Za-z])\s*\}|(\\[ij]|[A-Za-z]))/g, (_m, accent: string, a?: string, b?: string) => {
    return `${accentBase(a ?? b ?? '')}${COMBINING[accent] ?? ''}`;
  });
  s = s.replace(/\\([uvHckrdb])(?:\s*\{\s*(\\[ij]|[A-Za-z])\s*\}|\s+(\\[ij]|[A-Za-z]))/g, (_m, accent: string, a?: string, b?: string) => {
    return `${accentBase(a ?? b ?? '')}${COMBINING[accent] ?? ''}`;
  });
  // Text-formatting commands keep their argument.
  s = s.replace(/\\(?:textit|textbf|textsc|textrm|textsf|texttt|emph|mathrm|mathit|mathbf|mbox|text|url|href\{[^}]*\})\s*\{([^{}]*)\}/g, '$1');
  // Named symbols.
  s = s.replace(/\\([A-Za-z]+)(?![A-Za-z])\s?/g, (whole, name: string) => (name in SYMBOLS ? SYMBOLS[name] : name));
  // Escaped specials.
  s = s.replace(/\\([&%$#_{}])/g, '$1');
  s = s.replace(/\\\\/g, ' ');
  // Dashes and quotes.
  s = s.replace(/---/g, '—').replace(/--/g, '–').replace(/``/g, '“').replace(/''/g, '”');
  // Inline math delimiters: keep the TeX source readable.
  s = s.replace(/\$([^$]*)\$/g, '$1');
  // Ties and braces.
  s = s.replace(/(^|[^\\])~/g, '$1\u00A0').replace(/[{}]/g, '');
  return s.normalize('NFC').replace(/\s+/g, ' ').trim();
}

function stripBraces(value: string): string {
  return value.replace(/\\([&%$#_{}])/g, '$1').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
}

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

/** Splits `s` on `sep` occurrences at brace depth 0. */
function splitTopLevel(s: string, sep: RegExp): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') depth = Math.max(0, depth - 1);
    else if (depth === 0) {
      sep.lastIndex = 0;
      const rest = s.slice(i);
      const m = sep.exec(rest);
      if (m && m.index === 0) {
        parts.push(s.slice(start, i));
        i += m[0].length - 1;
        start = i + 1;
      }
    }
  }
  parts.push(s.slice(start));
  return parts.map((p) => p.trim()).filter((p) => p.length > 0);
}

/** Index of the `}` matching the `{` at `open`, or -1. */
function closingBrace(s: string, open: number): number {
  let depth = 0;
  for (let i = open; i < s.length; i += 1) {
    if (s[i] === '\\') {
      i += 1;
      continue;
    }
    if (s[i] === '{') depth += 1;
    else if (s[i] === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function isLowerWord(word: string): boolean {
  const plain = word.replace(/[{}\\]/g, '');
  return /^[a-z]/.test(plain);
}

/** Parses one BibTeX name ("Last, First", "First von Last", "{Org Name}"). */
export function parseName(raw: string): BibName {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{') && closingBrace(trimmed, 0) === trimmed.length - 1) {
    return { family: latexToUnicode(trimmed.slice(1, -1)), literal: true };
  }
  const commaParts = splitTopLevel(trimmed, /,/y);
  if (commaParts.length >= 2) {
    const family = latexToUnicode(commaParts[0]);
    if (commaParts.length === 2) return { family, given: latexToUnicode(commaParts[1]) || undefined };
    return { family, suffix: latexToUnicode(commaParts[1]) || undefined, given: latexToUnicode(commaParts.slice(2).join(' ')) || undefined };
  }
  const words = splitTopLevel(trimmed, /\s+/y);
  if (words.length === 1) return { family: latexToUnicode(words[0]) };
  // "First von Last": the family name starts at the first lower-case word
  // (the "von" part) after the first word, or is the last word.
  let familyStart = words.length - 1;
  for (let i = 1; i < words.length - 1; i += 1) {
    if (isLowerWord(words[i])) {
      familyStart = i;
      break;
    }
  }
  return {
    given: latexToUnicode(words.slice(0, familyStart).join(' ')) || undefined,
    family: latexToUnicode(words.slice(familyStart).join(' ')),
  };
}

/** Parses an `author`/`editor` field into names (split on top-level " and "). */
export function parseNames(raw: string | undefined): BibName[] {
  if (!raw || !raw.trim()) return [];
  return splitTopLevel(raw.replace(/\s+/g, ' '), /\s+and\s+/iy)
    .filter((part) => part.toLowerCase() !== 'others')
    .map(parseName)
    .concat(/\s+and\s+others\s*$/i.test(raw) ? [{ family: 'others', literal: true }] : []);
}

// ---------------------------------------------------------------------------
// Parser
// ---------------------------------------------------------------------------

class Scanner {
  pos = 0;
  constructor(readonly src: string) {}

  eof(): boolean {
    return this.pos >= this.src.length;
  }

  peek(): string {
    return this.src[this.pos] ?? '';
  }

  skipSpace(): void {
    while (!this.eof()) {
      const ch = this.peek();
      if (/\s/.test(ch)) this.pos += 1;
      else if (ch === '%') {
        while (!this.eof() && this.peek() !== '\n') this.pos += 1;
      } else break;
    }
  }

  ident(): string {
    const m = /^[A-Za-z0-9_:.+\-/'!?*@&]+/.exec(this.src.slice(this.pos, this.pos + 200));
    if (!m) return '';
    this.pos += m[0].length;
    return m[0];
  }

  /** Reads a `{...}` group (pos at `{`) and returns its inner text, braces kept. */
  braced(): string {
    const start = this.pos + 1;
    let depth = 0;
    while (!this.eof()) {
      const ch = this.src[this.pos];
      if (ch === '\\') {
        this.pos += 2;
        continue;
      }
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          this.pos += 1;
          return this.src.slice(start, this.pos - 1);
        }
      }
      this.pos += 1;
    }
    throw new Error('unterminated brace group');
  }

  /** Reads a `"..."` value (pos at `"`); quotes inside braces do not terminate it. */
  quoted(): string {
    const start = this.pos + 1;
    this.pos += 1;
    let depth = 0;
    while (!this.eof()) {
      const ch = this.src[this.pos];
      if (ch === '\\') {
        this.pos += 2;
        continue;
      }
      if (ch === '{') depth += 1;
      else if (ch === '}') depth -= 1;
      else if (ch === '"' && depth === 0) {
        this.pos += 1;
        return this.src.slice(start, this.pos - 1);
      }
      this.pos += 1;
    }
    throw new Error('unterminated quoted value');
  }

  /** Skips a balanced `{...}` or `(...)` block (pos at the opener). */
  skipBlock(): void {
    const open = this.peek();
    const close = open === '(' ? ')' : '}';
    let depth = 0;
    while (!this.eof()) {
      const ch = this.src[this.pos];
      if (ch === open) depth += 1;
      else if (ch === close) {
        depth -= 1;
        if (depth === 0) {
          this.pos += 1;
          return;
        }
      }
      this.pos += 1;
    }
  }
}

function readValue(sc: Scanner, macros: Map<string, string>): string {
  const parts: string[] = [];
  for (;;) {
    sc.skipSpace();
    const ch = sc.peek();
    if (ch === '{') parts.push(sc.braced());
    else if (ch === '"') parts.push(sc.quoted());
    else {
      const word = sc.ident();
      if (!word) throw new Error(`expected a value at offset ${sc.pos}`);
      if (/^\d+$/.test(word)) parts.push(word);
      else {
        const macro = macros.get(word.toLowerCase());
        parts.push(macro ?? (MONTHS[word.toLowerCase()] ? word.toLowerCase() : word));
      }
    }
    sc.skipSpace();
    if (sc.peek() === '#') {
      sc.pos += 1;
      continue;
    }
    return parts.join('');
  }
}

/** Normalizes a DOI field (strips `https://doi.org/`, `doi:`). */
export function normalizeDoi(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const doi = stripBraces(raw)
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .trim();
  return doi || undefined;
}

function buildEntry(type: string, key: string, raw: Record<string, string>): BibEntry {
  const fields: Record<string, string> = {};
  for (const [name, value] of Object.entries(raw)) {
    fields[name] = VERBATIM_FIELDS.has(name) ? stripBraces(value) : latexToUnicode(value);
  }
  const monthRaw = fields.month?.toLowerCase().slice(0, 3);
  const venue =
    fields.journal ||
    fields.journaltitle ||
    fields.booktitle ||
    fields.school ||
    fields.institution ||
    fields.organization ||
    fields.howpublished ||
    undefined;
  return {
    key,
    type,
    title: fields.title ?? '',
    authors: parseNames(raw.author),
    editors: parseNames(raw.editor),
    year: fields.year || (fields.date ? fields.date.slice(0, 4) : undefined),
    month: monthRaw && MONTHS[monthRaw] ? MONTHS[monthRaw] : fields.month,
    venue,
    publisher: fields.publisher,
    volume: fields.volume,
    number: fields.number || fields.issue,
    pages: fields.pages?.replace(/\s*[-–]+\s*/g, '–'),
    url: fields.url,
    doi: normalizeDoi(raw.doi),
    eprint: fields.eprint,
    archivePrefix: fields.archiveprefix || fields.eprinttype,
    primaryClass: fields.primaryclass,
    isbn: fields.isbn,
    note: fields.note,
    fields,
  };
}

/**
 * Parses BibTeX source. Malformed entries are skipped and reported in
 * `errors`; the first entry with a given key wins.
 */
export function parseBibtexWithErrors(source: string): BibParseResult {
  const sc = new Scanner(source);
  const macros = new Map<string, string>();
  const entries: BibEntry[] = [];
  const seen = new Set<string>();
  const errors: BibParseError[] = [];

  while (!sc.eof()) {
    const at = source.indexOf('@', sc.pos);
    if (at < 0) break;
    sc.pos = at + 1;
    const entryStart = at;
    try {
      sc.skipSpace();
      const type = sc.ident().toLowerCase();
      sc.skipSpace();
      const open = sc.peek();
      if (!type || (open !== '{' && open !== '(')) continue;
      if (type === 'comment' || type === 'preamble') {
        sc.skipBlock();
        continue;
      }
      const close = open === '(' ? ')' : '}';
      sc.pos += 1;
      if (type === 'string') {
        sc.skipSpace();
        const name = sc.ident().toLowerCase();
        sc.skipSpace();
        if (sc.peek() !== '=') throw new Error('expected "=" in @string');
        sc.pos += 1;
        macros.set(name, readValue(sc, macros));
        sc.skipSpace();
        if (sc.peek() === close) sc.pos += 1;
        continue;
      }
      sc.skipSpace();
      const keyMatch = /^[^,\s{}()]+/.exec(source.slice(sc.pos, sc.pos + 300));
      if (!keyMatch) throw new Error('missing citation key');
      const key = keyMatch[0];
      sc.pos += key.length;
      sc.skipSpace();
      const raw: Record<string, string> = {};
      for (;;) {
        sc.skipSpace();
        if (sc.peek() === ',') {
          sc.pos += 1;
          continue;
        }
        if (sc.peek() === close) {
          sc.pos += 1;
          break;
        }
        if (sc.eof()) throw new Error(`unterminated entry "${key}"`);
        const name = sc.ident().toLowerCase();
        if (!name) throw new Error(`unexpected "${sc.peek()}" in entry "${key}"`);
        sc.skipSpace();
        if (sc.peek() !== '=') throw new Error(`expected "=" after field "${name}" in entry "${key}"`);
        sc.pos += 1;
        const value = readValue(sc, macros);
        if (!(name in raw)) raw[name] = value;
      }
      if (!seen.has(key)) {
        seen.add(key);
        entries.push(buildEntry(type, key, raw));
      }
    } catch (error) {
      errors.push({ offset: entryStart, message: (error as Error).message });
      // Resume scanning after the failed entry's opening "@".
      sc.pos = entryStart + 1;
    }
  }
  return { entries, errors };
}

/** Parses BibTeX source, ignoring malformed entries. */
export function parseBibtex(source: string): BibEntry[] {
  return parseBibtexWithErrors(source).entries;
}

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

const fileCache = new Map<string, BibEntry[]>();

/** Parses one file under `public/docs/bibliography/` (cached per process). */
export function loadBibFile(file: string, root: string = BIBLIOGRAPHY_DIR): BibEntry[] {
  const full = path.isAbsolute(file) ? file : path.join(root, file);
  let entries = fileCache.get(full);
  if (!entries) {
    const result = parseBibtexWithErrors(fs.readFileSync(full, 'utf8'));
    if (result.errors.length > 0) {
      const rel = path.relative(process.cwd(), full);
      throw new Error(`BibTeX errors in ${rel}:\n${result.errors.map((e) => `  offset ${e.offset}: ${e.message}`).join('\n')}`);
    }
    entries = result.entries;
    fileCache.set(full, entries);
  }
  return entries;
}

/**
 * Loads the given bibliography files into one key -> entry map. Earlier files
 * win on duplicate keys (same rule as the validator).
 */
export function loadBibliography(files: readonly string[], root: string = BIBLIOGRAPHY_DIR): Map<string, BibEntry> {
  const map = new Map<string, BibEntry>();
  for (const file of files) {
    for (const entry of loadBibFile(file, root)) if (!map.has(entry.key)) map.set(entry.key, entry);
  }
  return map;
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

export interface ReferenceLink {
  href: string;
  label: 'DOI' | 'arXiv' | 'Link';
}

export interface FormattedReference {
  /** "F. P. Bernardo and N. M. C. Oliveira" */
  authors: string;
  year?: string;
  title: string;
  /** "Biological Cybernetics" or "In 27th European Symposium ..." */
  container?: string;
  /** Volume/issue/pages/publisher details, already punctuated. */
  details?: string;
  /** Preferred link first: DOI, then arXiv, then URL. */
  links: ReferenceLink[];
  /** The whole reference as one plain-text line. */
  text: string;
}

function initials(given: string): string {
  return given
    .split(/\s+/)
    .filter(Boolean)
    .map((token) =>
      token
        .split('-')
        .map((part) =>
          part
            .split('.')
            .filter(Boolean)
            .map((seg) => `${seg.charAt(0).toUpperCase()}.`)
            .join(' '),
        )
        .join('-'),
    )
    .join(' ');
}

/** "F. P. Bernardo" (corporate names verbatim). */
export function formatName(name: BibName): string {
  if (name.literal) return name.family === 'others' ? 'others' : name.family;
  const given = name.given ? `${initials(name.given)} ` : '';
  return `${given}${name.family}${name.suffix ? `, ${name.suffix}` : ''}`;
}

/** Joins names as "A", "A and B", "A, B, and C"; more than `max` become "A, B, C, et al.". */
export function formatNameList(names: readonly BibName[], max = 6): string {
  const hasOthers = names.some((n) => n.literal && n.family === 'others');
  const real = names.filter((n) => !(n.literal && n.family === 'others'));
  if (real.length === 0) return '';
  if (real.length > max || hasOthers) {
    const shown = real.slice(0, Math.min(real.length, 3));
    return `${shown.map(formatName).join(', ')}, et al.`;
  }
  const formatted = real.map(formatName);
  if (formatted.length === 1) return formatted[0];
  if (formatted.length === 2) return `${formatted[0]} and ${formatted[1]}`;
  return `${formatted.slice(0, -1).join(', ')}, and ${formatted[formatted.length - 1]}`;
}

function isArxiv(entry: BibEntry): boolean {
  if (!entry.eprint) return false;
  if (entry.archivePrefix) return /arxiv/i.test(entry.archivePrefix);
  return /^(\d{4}\.\d{4,5}|[a-z-]+(\.[A-Z]{2})?\/\d{7})(v\d+)?$/i.test(entry.eprint);
}

/** Links for an entry, preferred first: DOI, arXiv, URL (deduplicated). */
export function referenceLinks(entry: BibEntry): ReferenceLink[] {
  const links: ReferenceLink[] = [];
  if (entry.doi) links.push({ label: 'DOI', href: `https://doi.org/${encodeURI(entry.doi).replace(/#/g, '%23')}` });
  if (isArxiv(entry)) links.push({ label: 'arXiv', href: `https://arxiv.org/abs/${entry.eprint}` });
  if (entry.url && /^https?:\/\//i.test(entry.url) && !links.some((l) => l.href === entry.url)) {
    const isDoiUrl = /doi\.org\//i.test(entry.url) && entry.doi;
    const isArxivUrl = /arxiv\.org\/abs\//i.test(entry.url) && isArxiv(entry);
    if (!isDoiUrl && !isArxivUrl) links.push({ label: 'Link', href: entry.url });
  }
  return links;
}

/** Formats an entry for a numbered bibliography. */
export function formatReference(entry: BibEntry): FormattedReference {
  const authors = formatNameList(entry.authors.length > 0 ? entry.authors : entry.editors) || 'Anonymous';
  const editorsSuffix = entry.authors.length === 0 && entry.editors.length > 0 ? (entry.editors.length > 1 ? ', eds.' : ', ed.') : '';
  const title = entry.title.replace(/[.\s]+$/, '');
  let container: string | undefined;
  const details: string[] = [];

  switch (entry.type) {
    case 'article':
      container = entry.venue;
      if (entry.volume) details.push(entry.number ? `${entry.volume}(${entry.number})` : entry.volume);
      if (entry.pages) details.push(entry.pages);
      break;
    case 'inproceedings':
    case 'conference':
    case 'incollection':
    case 'inbook': {
      const book = entry.fields.booktitle || entry.venue;
      if (book) container = `In ${book}`;
      const editorsDiffer = formatNameList(entry.editors, 3) !== formatNameList(entry.authors, 3);
      if (entry.authors.length > 0 && entry.editors.length > 0 && editorsDiffer && entry.type !== 'inproceedings') {
        details.push(`edited by ${formatNameList(entry.editors, 3)}`);
      }
      if (entry.pages) details.push(`pp. ${entry.pages}`);
      if (entry.publisher) details.push(entry.publisher);
      break;
    }
    case 'book':
    case 'booklet':
      if (entry.publisher) details.push(entry.publisher);
      break;
    case 'phdthesis':
      container = entry.venue ? `PhD thesis, ${entry.venue}` : 'PhD thesis';
      break;
    case 'mastersthesis':
      container = entry.venue ? `Master’s thesis, ${entry.venue}` : 'Master’s thesis';
      break;
    case 'techreport':
      container = entry.venue ? `Technical report, ${entry.venue}` : 'Technical report';
      if (entry.number) details.push(`no. ${entry.number}`);
      break;
    default:
      container = entry.venue;
      if (!container && isArxiv(entry)) container = `arXiv:${entry.eprint}${entry.primaryClass ? ` [${entry.primaryClass}]` : ''}`;
      if (entry.publisher) details.push(entry.publisher);
      break;
  }

  const detailText = details.length > 0 ? details.join(', ') : undefined;
  const pieces = [`${authors}${editorsSuffix}${entry.year ? ` (${entry.year})` : ''}.`, `${title}.`];
  if (container) pieces.push(`${container}${detailText ? `, ${detailText}` : ''}.`);
  else if (detailText) pieces.push(`${detailText}.`);
  return {
    authors: `${authors}${editorsSuffix}`,
    year: entry.year,
    title,
    container,
    details: detailText,
    links: referenceLinks(entry),
    text: pieces.join(' ').replace(/\.\./g, '.'),
  };
}
