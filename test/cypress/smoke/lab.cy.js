// /lab and /lab/<id>: the static fallback is in the prerendered HTML for every
// catalog demo (what crawlers and no-JS visitors get), and the hydrated page
// keeps the demo figure, its title and a way back to the index. Written to hold
// both before integration (no demo registered: fallback only) and after it
// (demos mount client-side inside the same figure).

const { labDemos, routes } = require('../fixtures/routes.json');

const routePaths = routes.map((route) => route.path);

/** Titles come from the built search index, so this spec needs no copy of the catalog. */
function demoTitles() {
    return cy.request('/search-index.json').then(({ body }) => {
        const titles = {};
        body.docs.filter((doc) => doc.type === 'demo').forEach((doc) => {
            titles[doc.url.replace('/lab/', '')] = doc.title;
        });
        return titles;
    });
}

describe('Smoke: /lab index', () => {
    it('renders the heading and either demo links or the empty state', () => {
        cy.visit('/lab');
        cy.get('h1').should('contain.text', 'Lab');
        cy.get('main').then(($main) => {
            const links = $main.find('a[href*="/lab/"]').toArray();
            if (links.length === 0) {
                cy.contains('No interactive demos are available yet.').should('exist');
                return;
            }
            const demoLinks = links.filter((link) => labDemos.includes(link.getAttribute('href').split('/lab/')[1].replace(/\/$/, '')));
            expect(demoLinks.length, 'links to demo pages').to.be.greaterThan(0);
            links.forEach((link) => {
                // Demo pages and other /lab pages (e.g. /lab/notebooks) must all be exported.
                const path = `/lab/${link.getAttribute('href').split('/lab/')[1].replace(/[/#?].*$/, '')}`;
                expect(routePaths, `${link.getAttribute('href')} points at an exported page`).to.include(path);
            });
        });
    });
});

describe('Smoke: /lab/<id> static fallback', () => {
    it('has a page for every catalog demo', () => {
        expect(labDemos.length, 'lab demos in fixtures/routes.json').to.be.greaterThan(0);
        demoTitles().then((titles) => {
            expect(Object.keys(titles).sort(), 'search-index demo docs match exported /lab pages').to.deep.equal([...labDemos].sort());
        });
    });

    labDemos.forEach((id) => {
        it(`${id}: prerendered HTML carries the fallback`, () => {
            cy.request(`/lab/${id}`).then(({ status, body }) => {
                expect(status).to.eq(200);
                const doc = new DOMParser().parseFromString(body, 'text/html');
                const figure = doc.querySelector(`figure.demo-embed[data-demo-id="${id}"]`);
                // Plain null checks: Cypress's chai-jQuery `exist` retries live-DOM queries
                // and cannot inspect nodes from a detached DOMParser document.
                expect(figure !== null, 'demo figure in static HTML').to.eq(true);
                expect(figure.getAttribute('aria-label'), 'figure label').to.match(/\S/);
                expect(figure.querySelector('.demo-embed__fallback') !== null, 'static fallback').to.eq(true);
                expect(doc.querySelectorAll('h1').length, 'single h1').to.eq(1);
            });
        });
    });

    it('hydrates a demo page without losing the title, figure or back link', () => {
        const id = labDemos[0];
        demoTitles().then((titles) => {
            cy.visit(`/lab/${id}`);
            cy.get('h1').should('have.text', titles[id]);
            cy.get(`figure.demo-embed[data-demo-id="${id}"]`).should('have.attr', 'aria-label', titles[id]);
            cy.get('a[href$="/lab"]').should('exist');
        });
    });

    it('answers 404 for an id outside the catalog', () => {
        cy.request({ url: '/lab/not-a-demo', failOnStatusCode: false }).its('status').should('eq', 404);
    });
});
