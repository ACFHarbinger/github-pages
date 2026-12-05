describe('Navigation', () => {
    it('should navigate to valid pages from the Sidebar/Header', () => {
        cy.visit('/');

        // "Other" lives in the "More" nav group. Narrow layouts put the nav
        // behind the header menu button (aria-expanded), so open it if needed.
        // Hrefs carry the basePath (/github-pages/content/other).
        cy.get('body').then(($body) => {
            if ($body.find('a[href$="/content/other"]:visible').length > 0) {
                cy.get('a[href$="/content/other"]:visible').first().click();
                return;
            }
            cy.get('header button[aria-controls="mobile-menu"]').click();
            // The menu panel scrolls; bring the "More" group into view first.
            cy.get('#mobile-menu a[href$="/content/other"]').scrollIntoView().click();
        });

        // Verify we are on the correct page
        cy.url().should('include', '/content/other');
        cy.get('h1').should('contain.text', 'Other');
    });

    it('should display the Math Curriculum card on the Other page', () => {
        cy.visit('/content/other');
        cy.contains('Mathematics Curriculum').should('be.visible');
    });
});
