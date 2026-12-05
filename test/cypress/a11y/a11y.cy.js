// Accessibility gate: axe-core (via cypress-axe) on every exported Next route,
// failing on serious or critical violations that are not in the justified
// allowlist (fixtures/a11y-allowlist.json). Pages run in the default theme;
// a few key pages run again in the light theme because contrast differs.
//
//   npm run build && npm run quality:a11y
//
// Allowlist entries match { route, rule, target?, theme? } exactly; `route`
// may end in `*` for a prefix. Entries that match nothing are reported as stale.

const { routes } = require('../fixtures/routes.json');
const { entries: allowlist } = require('../fixtures/a11y-allowlist.json');

const IMPACTS = ['serious', 'critical'];
/** Theme persistence key (src/libraries/redux/services/persistence.ts). */
const THEME_STORAGE_KEY = 'theme';

const paths = routes.map((route) => route.path);
const firstWith = (prefix) => paths.find((path) => path.startsWith(prefix));
const LIGHT_ROUTES = ['/', '/content/posts', '/lab', firstWith('/content/posts/'), firstWith('/lab/')].filter((path) => paths.includes(path));

const routeMatches = (pattern, path) => (pattern.endsWith('*') ? path.startsWith(pattern.slice(0, -1)) : pattern === path);
const usedEntries = new Set();

function allowed(path, theme, rule, target) {
    const index = allowlist.findIndex(
        (entry) =>
            routeMatches(entry.route, path) &&
            entry.rule === rule &&
            (!entry.theme || entry.theme === theme) &&
            (!entry.target || entry.target === target),
    );
    if (index >= 0) usedEntries.add(index);
    return index >= 0;
}

function audit(path, theme) {
    cy.visit(path, {
        onBeforeLoad(win) {
            if (theme === 'light') win.localStorage.setItem(THEME_STORAGE_KEY, 'light');
        },
    });
    cy.get('h1').should('exist');
    if (theme === 'light') {
        // If this fails, the theme key changed: update THEME_STORAGE_KEY.
        cy.get('html').should('not.have.class', 'dark');
    }
    // Let entrance transitions finish so contrast is measured on final colours.
    cy.wait(800);
    cy.injectAxe();

    let found = [];
    cy.checkA11y(
        null,
        { includedImpacts: IMPACTS },
        (violations) => {
            found = violations;
        },
        true,
    );
    cy.then(() => {
        const unexpected = [];
        found.forEach((violation) => {
            violation.nodes.forEach((node) => {
                const target = node.target.join(' ');
                if (!allowed(path, theme, violation.id, target)) {
                    unexpected.push(`[${violation.impact}] ${violation.id} @ ${target} :: ${violation.help}`);
                }
            });
        });
        if (unexpected.length) cy.task('log', `a11y ${path} (${theme}):\n  ${unexpected.join('\n  ')}`);
        expect(unexpected, `${unexpected.length} serious/critical axe violation(s) on ${path} (${theme})`).to.deep.equal([]);
    });
}

describe('Accessibility: serious and critical axe violations', () => {
    it('has routes to audit', () => {
        expect(paths.length).to.be.greaterThan(0);
    });

    paths.forEach((path) => {
        // Large legacy pages (KaTeX-heavy posts) need more than the default 4 s for axe.
        it(`${path} (default theme)`, { defaultCommandTimeout: 30000 }, () => audit(path, 'default'));
    });

    LIGHT_ROUTES.forEach((path) => {
        it(`${path} (light theme)`, { defaultCommandTimeout: 30000 }, () => audit(path, 'light'));
    });

    after(() => {
        const stale = allowlist.filter((_, index) => !usedEntries.has(index));
        if (stale.length) {
            cy.task('log', `a11y allowlist entries that matched nothing (fixed? remove them):\n  ${stale.map((entry) => `${entry.route} ${entry.rule} ${entry.target ?? ''}`).join('\n  ')}`);
        }
    });
});
