// Route-list-driven smoke: every page in the static export answers 200 and has
// an <h1>, without uncaught exceptions (Cypress fails a test on those by
// default). The list is generated from out/ by `npm run quality:routes`
// (test/cypress/fixtures/routes.json), so new pages are covered automatically.

const { routes, static: staticDocuments } = require('../fixtures/routes.json');

describe('Smoke: every exported Next route renders', () => {
    it('has a non-empty route list', () => {
        expect(routes.length, 'routes in fixtures/routes.json').to.be.greaterThan(0);
    });

    routes.forEach(({ path }) => {
        it(`${path} returns 200 and has an h1`, () => {
            cy.request(path).its('status').should('eq', 200);
            cy.visit(path);
            cy.get('h1').should('have.length.at.least', 1).first().invoke('text').should('match', /\S/);
        });
    });
});

describe('Smoke: raw static documents are served', () => {
    staticDocuments.forEach(({ path }) => {
        it(`${path} returns 200`, () => {
            cy.request(path).its('status').should('eq', 200);
        });
    });
});

describe('Smoke: unknown routes', () => {
    it('answers 404 with the not-found page', () => {
        cy.request({ url: '/this-route-does-not-exist', failOnStatusCode: false }).then((response) => {
            expect(response.status).to.eq(404);
            expect(response.body).to.include('could not be found');
        });
    });
});
