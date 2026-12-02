// Drafts stay drafts: every draft page (status "draft" in search-index.json)
// shows the draft banner and is noindex, and no draft URL appears in the
// RSS/Atom feeds or the sitemap.

describe('Draft pages', () => {
    it('show a draft banner and are noindex', () => {
        cy.request('/search-index.json').then(({ body }) => {
            const drafts = body.docs.filter((doc) => doc.status === 'draft');
            expect(drafts.length, 'drafts in the search index').to.be.greaterThan(0);
            drafts.forEach((doc) => {
                cy.visit(doc.url);
                cy.get('meta[name="robots"]').should('have.attr', 'content').and('match', /noindex/);
                cy.get('article[data-status="draft"]').should('exist');
                cy.get('.draft-banner[role="note"]').should('be.visible').and('contain.text', 'Draft');
            });
        });
    });

    it('are absent from feed.xml, atom.xml and sitemap.xml', () => {
        cy.request('/search-index.json').then(({ body }) => {
            const drafts = body.docs.filter((doc) => doc.status === 'draft').map((doc) => doc.url);
            ['/feed.xml', '/atom.xml', '/sitemap.xml'].forEach((file) => {
                cy.request(file).then(({ body: xml }) => {
                    drafts.forEach((url) => {
                        const escaped = url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                        expect(new RegExp(`/github-pages${escaped}(?=[<"/#?\\s])`).test(xml), `${url} not in ${file}`).to.eq(false);
                    });
                });
            });
        });
    });
});

describe('Published pages', () => {
    it('are indexable and have no draft banner', () => {
        cy.visit('/content/posts/resnet-paper-notes');
        cy.get('meta[name="robots"]').should('have.attr', 'content').and('match', /^index/);
        cy.get('.draft-banner').should('not.exist');
    });
});
