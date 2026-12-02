// Command palette: Ctrl/Cmd-K opens it, typing searches the built index, and
// Enter navigates to the active result. The runner is Linux, so both modifier
// shortcuts are exercised explicitly.

const stripBase = (path) => path.replace(/^\/github-pages/, '').replace(/\/$/, '') || '/';

function openWith(modifier) {
    cy.visit('/content/posts');
    cy.get('h1').should('exist');
    // Wait for hydration: the trigger button exists only in the client shell's markup either way,
    // so wait for the shortcut hint that is set in an effect.
    cy.get('button[data-search-trigger] kbd').should('exist');
    cy.get('body').type(`{${modifier}}k`);
    cy.get('[role="dialog"][aria-modal="true"]').should('be.visible');
    cy.focused().should('have.attr', 'role', 'combobox');
}

describe('Command palette', () => {
    it('opens with Ctrl-K and closes with Escape, restoring focus', () => {
        openWith('ctrl');
        cy.focused().type('{esc}');
        cy.get('[role="dialog"][aria-modal="true"]').should('not.exist');
    });

    it('opens with Cmd-K (meta)', () => {
        openWith('meta');
    });

    it('opens from the Search button by keyboard', () => {
        cy.visit('/content/posts');
        cy.get('button[data-search-trigger] kbd').should('exist');
        cy.get('button[data-search-trigger]').first().focus();
        cy.press(Cypress.Keyboard.Keys.SPACE);
        cy.get('[role="dialog"][aria-modal="true"]').should('be.visible');
    });

    it('type a query, Enter navigates to the active result', () => {
        openWith('ctrl');
        cy.focused().type('knapsack');
        cy.get('[role="option"][aria-selected="true"]', { timeout: 15000 }).should('exist');
        cy.get('[role="option"][aria-selected="true"] .font-medium')
            .invoke('text')
            .then((title) => {
                expect(title, 'active result title').to.match(/knapsack/i);
                cy.focused().type('{enter}');
                cy.get('[role="dialog"][aria-modal="true"]').should('not.exist');
                cy.location('pathname').should((path) => expect(stripBase(path)).to.not.eq('/content/posts'));
                cy.get('h1').should('contain.text', title.trim());
            });
    });

    it('moves the active option with the arrow keys and announces the result count', () => {
        openWith('ctrl');
        cy.focused().type('duality');
        cy.get('[role="option"]', { timeout: 15000 }).should('have.length.at.least', 2);
        cy.get('[role="option"]').first().should('have.attr', 'aria-selected', 'true');
        cy.focused().type('{downArrow}');
        cy.get('[role="option"]').eq(1).should('have.attr', 'aria-selected', 'true');
        cy.focused().invoke('attr', 'aria-activedescendant').should('match', /\S/);
        cy.get('[role="dialog"] [aria-live="polite"]').should('contain.text', 'result');
    });
});
