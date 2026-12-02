// Loaded before every spec (see cypress.config.js `supportFile`).
// cypress-axe adds cy.injectAxe() / cy.checkA11y() for the a11y suite.
import 'cypress-axe';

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
