// /lab index and one interactive demo per demo lane (3D, ML, OR, dataviz).
// For each demo: the static fallback is in the prerendered HTML, the
// interactive component replaces it after hydration, and it can be operated
// from the keyboard with the result announced in its aria-live summary.
//
// Keys go through cy.press (native CDP key events). Buttons are activated with
// Space, which the browser turns into a real click on keyup; Cypress's Enter
// carries no character, so it does not activate buttons or links natively.

const { labDemos, routes } = require('../fixtures/routes.json');

const routePaths = routes.map((route) => route.path);
const { Keys } = Cypress.Keyboard;

/** Prerendered HTML of /lab/<id> must carry the figure and its static fallback. */
function expectStaticFallback(id) {
    cy.request(`/lab/${id}`).then(({ status, body }) => {
        expect(status).to.eq(200);
        const doc = new DOMParser().parseFromString(body, 'text/html');
        const figure = doc.querySelector(`figure.demo-embed[data-demo-id="${id}"]`);
        expect(figure !== null, 'demo figure in static HTML').to.eq(true);
        const fallback = figure.querySelector('.demo-embed__fallback');
        expect(fallback !== null, 'static fallback in static HTML').to.eq(true);
        expect(fallback.textContent.trim().length, 'fallback summary text length').to.be.greaterThan(10);
    });
}

/** After hydration the interactive demo replaces the fallback inside the same figure. */
function mountDemo(id) {
    cy.visit(`/lab/${id}`);
    cy.get(`figure.demo-embed[data-demo-id="${id}"]`, { timeout: 20000 }).as('demo');
    cy.get('@demo').find('section', { timeout: 20000 }).should('exist');
    cy.get('@demo').find('.demo-embed__fallback').should('not.exist');
}

const liveText = () => cy.get('@demo').find('[aria-live="polite"]');

describe('Lab index', () => {
    it('lists every catalog demo with a link to an exported page', () => {
        cy.visit('/lab');
        cy.get('h1').should('contain.text', 'Lab');
        expect(labDemos.length, 'catalog demos').to.be.greaterThan(0);
        labDemos.forEach((id) => {
            cy.get(`main a[href$="/lab/${id}"]`).should('have.length.at.least', 1);
        });
        cy.get('main a[href*="/lab/"]').each(($link) => {
            const path = `/lab/${$link.attr('href').split('/lab/')[1].replace(/[/#?].*$/, '')}`;
            expect(routePaths, `${$link.attr('href')} is exported`).to.include(path);
        });
    });

    it('opens a demo page from a focusable index link', () => {
        cy.visit('/lab');
        cy.get(`main a[href$="/lab/${labDemos[0]}"]`).first().focus();
        cy.focused().should('have.attr', 'href').and('match', new RegExp(`/lab/${labDemos[0]}$`));
        cy.focused().click();
        cy.location('pathname').should('match', new RegExp(`/lab/${labDemos[0]}/?$`));
        cy.get(`figure.demo-embed[data-demo-id="${labDemos[0]}"]`).should('exist');
    });
});

describe('Lab demo, ML lane: bandit-rl', () => {
    const id = 'bandit-rl';
    it('ships the static fallback', () => expectStaticFallback(id));

    it('mounts and runs 10 pulls from the keyboard', () => {
        mountDemo(id);
        cy.get('@demo').find('svg[aria-label*="posterior"]').should('have.attr', 'aria-label').and('match', /after 0 pulls/);
        cy.get('@demo').contains('button', '10 pulls').focus();
        cy.press(Keys.SPACE);
        cy.get('@demo').find('svg[aria-label*="posterior"]').should('have.attr', 'aria-label').and('match', /after 10 pulls/);
        liveText().should(($regions) => expect($regions.text()).to.match(/10 pulls\. Average regret/));
    });
});

describe('Lab demo, OR lane: knapsack-dp', () => {
    const id = 'knapsack-dp';
    it('ships the static fallback', () => expectStaticFallback(id));

    it('mounts and steps the DP table from the keyboard', () => {
        mountDemo(id);
        liveText().should('contain.text', 'Cell V[1][0]');
        cy.get('@demo').contains('button', /^Next$/).focus();
        cy.press(Keys.SPACE);
        liveText().should('contain.text', 'Cell V[1][1]');
    });
});

describe('Lab demo, dataviz lane: benchmark-table', () => {
    const id = 'benchmark-table';
    it('ships the static fallback', () => expectStaticFallback(id));

    it('mounts and filters rows from the keyboard', () => {
        mountDemo(id);
        liveText().invoke('text').should('match', /Showing (\d+) of \1 rows/);
        cy.get('@demo').find('input[type="search"]').focus().type('zzzz-no-such-row');
        liveText().invoke('text').should('match', /Showing 0 of \d+ rows/);
    });
});

describe('Lab demo, 3D lane: point-cloud-3d', () => {
    const id = 'point-cloud-3d';
    it('ships the static fallback', () => expectStaticFallback(id));

    it('mounts (WebGL canvas or its 2D fallback) and changes shape from the keyboard', () => {
        mountDemo(id);
        // Headless browsers may lack WebGL; the 2D projection view is the accepted fallback.
        cy.get('@demo').find('canvas, svg').should('have.length.at.least', 1);
        liveText().should('contain.text', 'Sphere');
        cy.get('@demo').find('select').first().focus();
        cy.press(Keys.DOWN);
        liveText().should('contain.text', 'Torus');
    });

    it('switches to the 2D projections view from the keyboard', () => {
        mountDemo(id);
        cy.get('@demo').then(($demo) => {
            const toggle = $demo.find('button').filter((_, b) => /2D projections/.test(b.textContent));
            if (toggle.length === 0) {
                // Already in 2D (no WebGL): the 3D toggle is offered instead.
                cy.get('@demo').contains('button', 'Show 3D view').should('exist');
                return;
            }
            cy.wrap(toggle.first()).focus();
            cy.press(Keys.SPACE);
            cy.get('@demo').contains('button', 'Show 3D view').should('have.attr', 'aria-pressed', 'true');
            cy.get('@demo').find('canvas').should('not.exist');
            cy.get('@demo').find('svg').should('have.length.at.least', 1);
        });
    });
});
