// Loaded before every spec (see cypress.config.js `supportFile`).
// cypress-axe adds cy.injectAxe() / cy.checkA11y() for the a11y suite.
import 'cypress-axe';

// The theme script follows prefers-color-scheme when the visitor has not
// chosen. Electron on the CI runner reports light, so "default theme" would
// be light and the smoke toggle plus the default-theme axe pass would measure
// the wrong scheme. Report a dark OS preference; an explicit localStorage
// choice (the light-theme axe pass) still wins.
// `__empty__` is a static-export placeholder that renders Next's own error
// document (no theme script). Leave the runner's scheme alone there.
Cypress.on('window:before:load', (win) => {
    if (win.location.pathname.includes('/__empty__')) return;
    const original = win.matchMedia.bind(win);
    win.matchMedia = (query) => {
        if (typeof query === 'string' && query.includes('prefers-color-scheme')) {
            return {
                matches: query.includes('dark'),
                media: query,
                onchange: null,
                addListener() {},
                removeListener() {},
                addEventListener() {},
                removeEventListener() {},
                dispatchEvent() {
                    return false;
                },
            };
        }
        return original(query);
    };
});

// Narrow allowlist for pre-existing uncaught application errors
// (fixtures/known-runtime-errors.json). An error is ignored only when the
// route AND the message both match an entry; anything else fails the test as
// Cypress does by default, so new runtime errors are still caught.
const { entries: KNOWN_ERRORS } = require('../fixtures/known-runtime-errors.json');

/** Pathname of the application under test (the AUT iframe), basePath stripped. */
function currentRoute() {
    const basePath = '/github-pages';
    const appWindow = cy.state('window');
    let path = appWindow ? appWindow.location.pathname : '';
    if (path.startsWith(basePath)) path = path.slice(basePath.length);
    path = path.replace(/\/+$/, '').replace(/\.html$/, '');
    return path || '/';
}

Cypress.on('uncaught:exception', (error) => {
    const route = currentRoute();
    const known = KNOWN_ERRORS.find((entry) => entry.path === route && new RegExp(entry.message).test(error.message));
    if (known) {
        // eslint-disable-next-line no-console
        console.warn(`[known-runtime-errors] ignored on ${route}: ${error.message}`);
        return false;
    }
    return undefined;
});
