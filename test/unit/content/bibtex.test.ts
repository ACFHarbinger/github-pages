// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { formatReference, latexToUnicode, loadBibliography, parseBibtex, parseBibtexWithErrors, parseNames, referenceLinks } from '@/lib/content/bibtex';

const SAMPLE = String.raw`
@string{jmlr = "Journal of Machine Learning Research"}
@comment{ ignored @article{nope, title={x}} }
@article{williams1992,
  author = {Williams, Ronald J.},
  title = {Simple Statistical Gradient-Following Algorithms for Connectionist {R}einforcement Learning},
  journal = {Machine Learning},
  volume = 8, number = {3}, pages = {229--256},
  year = {1992},
  doi = {https://doi.org/10.1007/BF00992696}
}
@inproceedings{schulman2015,
  author = {John Schulman and Sergey Levine and Philipp Moritz and Michael I. Jordan and Pieter Abbeel},
  title = "Trust Region Policy Optimization",
  booktitle = {Proceedings of ICML},
  year = 2015,
  eprint = {1502.05477}, archivePrefix = {arXiv}
}
@misc{gödel,
  author = {G{\"o}del, Kurt and {OpenAI}},
  title = {On {\'E}tudes},
  journal = jmlr # " (test)",
  year = {2020}, url = {https://example.org/x}
}
`;

describe('BibTeX parser', () => {
  it('parses entries, macros, concatenation and skips comments', () => {
    const entries = parseBibtex(SAMPLE);
    expect(entries.map((e) => e.key)).toEqual(['williams1992', 'schulman2015', 'gödel']);
    const [w, s, g] = entries;
    expect(w).toMatchObject({ type: 'article', year: '1992', venue: 'Machine Learning', volume: '8', number: '3', pages: '229–256', doi: '10.1007/BF00992696' });
    expect(w.title).toContain('Reinforcement Learning');
    expect(w.authors[0]).toMatchObject({ family: 'Williams', given: 'Ronald J.' });
    expect(s.authors).toHaveLength(5);
    expect(s.eprint).toBe('1502.05477');
    expect(g.venue).toBe('Journal of Machine Learning Research (test)');
    expect(g.authors[0].family).toBe('Gödel');
    expect(g.authors[1]).toMatchObject({ family: 'OpenAI', literal: true });
    expect(g.title).toBe('On Études');
  });

  it('reports malformed entries without losing the rest', () => {
    const { entries, errors } = parseBibtexWithErrors('@article{bad, title = }\n@book{ok, title={Fine}}');
    expect(entries.map((e) => e.key)).toContain('ok');
    expect(errors.length).toBeGreaterThan(0);
  });

  it('converts LaTeX accents and names', () => {
    expect(latexToUnicode('Stra{\\ss}e caf\\\'{e} -- x')).toContain('é');
    expect(parseNames('van der Waals, J. D. and Smith, Jr., John')[0].family).toBe('van der Waals');
  });

  it('formats references with links', () => {
    const [w, s] = parseBibtex(SAMPLE);
    const ref = formatReference(w);
    expect(ref.text).toContain('R. J. Williams (1992).');
    expect(ref.text).toContain('Machine Learning, 8(3), 229–256.');
    expect(referenceLinks(w)[0]).toEqual({ href: 'https://doi.org/10.1007/BF00992696', label: 'DOI' });
    expect(referenceLinks(s)[0]).toMatchObject({ href: 'https://arxiv.org/abs/1502.05477', label: 'arXiv' });
    expect(formatReference(s).authors).toMatch(/et al\.|and P\. Abbeel/);
  });

  it('loads repository bibliography files', () => {
    const map = loadBibliography(['co_refs.bib']);
    expect(map.get('HOOS200513')?.type).toBe('incollection');
  });
});
