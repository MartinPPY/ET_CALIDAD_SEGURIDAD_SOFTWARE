import { defineConfig } from 'cypress';

export default defineConfig({
  video: true,
  videoCompression: false,
  screenshotsFolder: 'e2e/screenshots',
  videosFolder: 'e2e/videos',
  retries: { runMode: 0, openMode: 0 },
  reporter: 'mochawesome',
  reporterOptions: {
    reportDir: 'reports/cypress',
    reportFilename: 'cypress-[name]',
    overwrite: false,
    html: false,
    json: true,
  },
  env: {
    apiUrl: process.env.API_URL || 'http://localhost:4450',
  },
  e2e: {
    baseUrl: process.env.WEB_URL || 'http://localhost:3350',
    specPattern: 'e2e/specs/**/*.cy.js',
    supportFile: 'e2e/support/e2e.js',
    fixturesFolder: 'e2e/fixtures',
    // El backend simula 4 s de latencia en login y listados
    defaultCommandTimeout: 15000,
    requestTimeout: 30000,
    responseTimeout: 30000,
    pageLoadTimeout: 60000,
    viewportWidth: 1366,
    viewportHeight: 800,
  },
});
