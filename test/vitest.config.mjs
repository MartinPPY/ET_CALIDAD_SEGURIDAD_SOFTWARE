import { defineConfig } from 'vitest/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const frontendModules = path.resolve(here, '../FRONTEND/node_modules');

// Los paquetes de React deben resolverse a UNA sola copia (la de FRONTEND)
// para evitar "Invalid hook call" por doble instancia de React.
const shared = ['react', 'react-dom', 'react-router-dom', 'axios', 'sonner', 'jwt-decode'];
const alias = shared.map((name) => ({
  find: new RegExp(`^${name}(/.*)?$`),
  replacement: `${frontendModules.replace(/\\/g, '/')}/${name}$1`,
}));

// REPORT_TAG separa los reportes de cada ejecucion (unit | integration)
const tag = process.env.REPORT_TAG || 'vitest';

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  resolve: { alias, dedupe: ['react', 'react-dom'] },
  test: {
    globals: true,
    reporters: ['default', 'junit', 'json', 'html'],
    outputFile: {
      junit: `./reports/${tag}-junit.xml`,
      json: `./reports/${tag}-results.json`,
      html: `./reports/html-${tag}/index.html`,
    },
    coverage: {
      provider: 'v8',
      reportOnFailure: true,
      allowExternal: true,
      // projectRoot '..' deja rutas BACKEND/... y FRONTEND/..., que SonarCloud reconoce
      reporter: ['text-summary', 'html', ['lcov', { projectRoot: '..' }]],
      reportsDirectory: './coverage',
      include: ['**/BACKEND/src/**/*.js', '**/FRONTEND/src/**/*.{js,jsx}'],
      exclude: ['**/node_modules/**', '**/test/**'],
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'unit-backend',
          include: ['unit/backend/**/*.test.js'],
          environment: 'node',
          testTimeout: 30000,
        },
      },
      {
        extends: true,
        test: {
          name: 'unit-frontend',
          include: ['unit/frontend/**/*.test.jsx'],
          environment: 'jsdom',
          setupFiles: ['./setup/react-dedupe.js', './setup/dom-setup.js'],
          testTimeout: 30000,
          server: { deps: { inline: [/material-react-table/, /@testing-library/] } },
        },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          include: ['integration/**/*.test.js'],
          environment: 'node',
          globalSetup: ['./integration/global-setup.js'],
          // Cada login del backend tarda ~4 s (latencia simulada).
          testTimeout: 90000,
          hookTimeout: 120000,
        },
      },
    ],
  },
});
