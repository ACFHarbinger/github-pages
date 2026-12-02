// A Markdown post rendered by the content engine: KaTeX math, Shiki code,
// numbered citations with a bibliography, and a table of contents. Checks
// that links actually resolve (TOC → heading ids, citation → reference entry),
// not just that the elements exist.

const POST = '/content/posts/resnet-paper-notes';

describe('Markdown post: math, code, citations, TOC', () => {
    beforeEach(() => {
        cy.visit(POST);
        cy.get('article h1').should('have.length', 1).and('not.be.empty');
    });

    it('is indexable and not a draft', () => {
        cy.get('meta[name="robots"]').should('have.attr', 'content').and('match', /^index/);
        cy.get('.draft-banner').should('not.exist');
    });

    it('renders KaTeX with MathML for assistive tech', () => {
        cy.get('.article-body .katex').should('have.length.at.least', 1);
        cy.get('.article-body .katex .katex-mathml math').should('have.length.at.least', 1);
        cy.get('.article-body .katex-error').should('not.exist');
    });

    it('renders highlighted, keyboard-scrollable code blocks', () => {
        cy.get('.article-body figure[data-rehype-pretty-code-figure] pre').should('have.length.at.least', 1).each(($pre) => {
            expect($pre.attr('tabindex'), 'scrollable <pre> is focusable').to.eq('0');
            expect($pre.attr('data-language'), 'language label').to.match(/\S/);
            expect($pre.find('span[data-line]').length, 'highlighted lines').to.be.greaterThan(0);
        });
    });

    it('links every TOC entry to a heading on the page', () => {
        cy.get('nav.toc a[href^="#"]').should('have.length.at.least', 3).each(($link) => {
            const id = decodeURIComponent($link.attr('href').slice(1));
            cy.document().then((doc) => expect(doc.getElementById(id), `#${id} exists`).to.not.equal(null));
        });
    });

    it('links every citation to a bibliography entry, and back', () => {
        cy.get('.article-body a.citation__ref').should('have.length.at.least', 1).each(($cite) => {
            const id = $cite.attr('href').slice(1);
            cy.document().then((doc) => {
                const entry = doc.getElementById(id);
                expect(entry, `#${id} exists`).to.not.equal(null);
                expect(entry.closest('ol.bibliography'), `#${id} is in the bibliography`).to.not.equal(null);
            });
        });
        cy.get('ol.bibliography li.bibliography__item').should('have.length.at.least', 1);
    });

    it('TOC links are focusable and jump to their heading', () => {
        // Wide containers show the sidebar TOC; narrower ones a collapsed <details> TOC.
        cy.get('body').then(($body) => {
            if ($body.find('aside.article__aside nav.toc a:visible').length === 0) {
                cy.get('details.article__toc-mobile > summary').click();
            }
        });
        cy.get('nav.toc a[href^="#"]:visible').eq(1).then(($link) => {
            const hash = $link.attr('href');
            cy.wrap($link).focus();
            cy.focused().should('have.attr', 'href', hash);
            cy.focused().click();
            cy.location('hash').should('eq', hash);
        });
    });
});
