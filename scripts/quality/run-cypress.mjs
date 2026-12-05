#!/usr/bin/env node
// Run a Cypress suite headlessly (Electron) against the static export.
//
//   npm run build && npm run quality:smoke     # = node scripts/quality/run-cypress.mjs --suite smoke
//   npm run quality:a11y                       # --suite a11y
//   npm run quality:features                   # --suite features (lab demos, posts, palette, drafts, feeds)
//   node scripts/quality/run-cypress.mjs --suite e2e [--port 4309]
//
// Regenerates test/cypress/fixtures/routes.json from out/, starts the
// GitHub-Pages-like static server (scripts/quality/lib/static-server.mjs) on
// QUALITY_PORT/--port (default 4309) unless CYPRESS_BASE_URL is already set,
// runs `cypress run --browser electron` for the suite, and exits with its code.

import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { startStaticServer } from './lib/static-server.mjs';
import { writeRoutesFixture } from './routes.mjs';

const SUITES = {
  smoke: 'smoke/**/*.cy.js',
  a11y: 'a11y/**/*.cy.js',
  e2e: 'e2e/**/*.cy.js',
  features: 'features/**/*.cy.js',
  all: 'e2e/**/*.cy.js,smoke/**/*.cy.js,features/**/*.cy.js,a11y/**/*.cy.js',
};

const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback;
};

const root = process.cwd();
const suite = option('suite', 'smoke');
const spec = option('spec', SUITES[suite]);
const port = Number(option('port', process.env.QUALITY_PORT ?? 4309));
const browser = option('browser', 'electron');

async function main() {
  if (!spec) throw new Error(`Unknown suite "${suite}". Use one of: ${Object.keys(SUITES).join(', ')}`);
  const routes = await writeRoutesFixture(root);
  console.log(`Route list: ${routes.routes.length} Next routes, ${routes.static.length} static documents.`);

  let server;
  let baseUrl = process.env.CYPRESS_BASE_URL;
  if (!baseUrl) {
    server = await startStaticServer({ outDir: join(root, 'out'), port });
    baseUrl = server.baseUrl;
    console.log(`Serving out/ at ${baseUrl}/`);
  }

  try {
    const code = await new Promise((resolve, reject) => {
      const child = spawn(join(root, 'node_modules', '.bin', 'cypress'), ['run', '--browser', browser, '--spec', spec], {
        cwd: join(root, 'test', 'cypress'),
        stdio: 'inherit',
        env: { ...process.env, CYPRESS_BASE_URL: baseUrl },
      });
      child.on('error', reject);
      child.on('exit', (exitCode) => resolve(exitCode ?? 1));
    });
    process.exitCode = code;
  } finally {
    await server?.close();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
