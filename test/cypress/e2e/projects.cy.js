describe('Projects Section', () => {
    it('should load the Projects page', () => {
        cy.visit('/content/projects');
        cy.get('main').should('exist');
        cy.url().should('include', '/content/projects');
    });

    it('filters projects from the search box and the table view', () => {
        cy.visit('/content/projects');
        cy.contains('h1', 'Projects');
        cy.get('#project-search').should('exist');
        cy.contains('Contrastive Learning Transformer (CLT)');
        cy.contains('button', 'Web Development').click();
        cy.contains('EBEC 2020 Website');
        cy.contains('Contrastive Learning Transformer (CLT)').should('not.exist');
        cy.url().should('include', 'category=Web');
        cy.contains('button', 'Table').click();
        cy.get('table').should('exist');
        cy.contains('button', 'Clear filters').click();
        cy.contains('Project Fishes');
    });
});
