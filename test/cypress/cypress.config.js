const { defineConfig } = require('cypress');

// Serve a build first (or let `npm run quality:smoke` / `quality:a11y` do it):
//   npm run build && node scripts/quality/lib/static-server.mjs --port 4309
//   CYPRESS_BASE_URL=http://localhost:4309/github-pages npm run cypress:smoke
// Without CYPRESS_BASE_URL the default matches `npm run dev`.
module.exports = defineConfig({
    e2e: {
        baseUrl: process.env.CYPRESS_BASE_URL || 'http://localhost:3000/github-pages',
        specPattern: ['e2e/**/*.cy.js', 'smoke/**/*.cy.js', 'features/**/*.cy.js', 'a11y/**/*.cy.js'],
        fixturesFolder: 'fixtures',
        supportFile: 'support/e2e.js',
        screenshotsFolder: 'screenshots',
        videosFolder: 'videos',
        video: false,
        setupNodeEvents(on) {
            // `cy.task('log', ...)` prints to the terminal running `cypress run`.
            on('task', {
                log(message) {
                    console.log(message);
                    return null;
                },
            });
        },
    },
});
