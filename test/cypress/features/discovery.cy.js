// Tags and series discovery pages: index → detail → post, every link exported.

const { routes } = require('../fixtures/routes.json');

const routePaths = new Set(routes.map((route) => route.path));
const sitePath = (href) => href.replace(/^\/github-pages/, '').replace(/[#?].*$/, '').replace(/\/$/, '') || '/';

function expectLinksExported(selector) {
    cy.get(selector).should('have.length.at.least', 1).each(($a) => {
        const path = sitePath($a.attr('href'));
        expect(routePaths.has(path), `${path} is an exported route`).to.eq(true);
    });
}

describe('Tags', () => {
    it('lists tags that link to exported tag pages', () => {
        cy.visit('/tags');
        cy.get('h1').should('have.text', 'Tags');
        expectLinksExported('main a[href*="/tags/"]');
    });

    it('a tag page lists content that resolves', () => {
        cy.visit('/tags');
        cy.get('main a[href*="/tags/"]').first().invoke('attr', 'href').then((href) => {
            cy.visit(sitePath(href));
            cy.get('h1').should('not.be.empty');
            expectLinksExported('main a[href*="/content/"], main a[href*="/lab/"]');
        });
    });
});

describe('Series', () => {
    it('lists series that link to exported series pages', () => {
        cy.visit('/series');
        cy.get('h1').should('have.text', 'Series');
        expectLinksExported('main a[href*="/series/"]');
    });

    it('a series page lists its parts in order and starts with part 1', () => {
        cy.visit('/series');
        cy.get('main a[href*="/series/"]').first().invoke('attr', 'href').then((href) => {
            cy.visit(sitePath(href));
            cy.get('h1').should('not.be.empty');
            cy.contains('p', /-part series, in reading order/).should('exist');
            expectLinksExported('main a[href*="/content/"]');
            cy.contains('a', 'Start with part 1').invoke('attr', 'href').then((first) => {
                cy.visit(sitePath(first));
                cy.get('article h1').should('exist');
            });
        });
    });
});
