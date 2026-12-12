import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localModules = path.resolve(__dirname, 'node_modules');
const anchorImporter = path.join(__dirname, 'package.json');

const resolveFromTestsNodeModules = {
  name: 'resolve-from-tests-node-modules',
  async resolveId(source, importer, options) {
    if (
      importer &&
      !source.startsWith('.') &&
      !source.startsWith('/') &&
      !path.isAbsolute(source) &&
      !source.startsWith('node:') &&
      !source.startsWith('\0')
    ) {
      return this.resolve(source, anchorImporter, { ...options, skipSelf: true });
    }
    return null;
  },
};

export default defineConfig({
  plugins: [resolveFromTestsNodeModules, react()],
  resolve: {
    modules: [localModules, 'node_modules'],
    dedupe: ['react', 'react-dom', 'react-router-dom'],
  },
  test: {
    globals: true,
    testTimeout: 20000,
    hookTimeout: 20000,
    fileParallelism: false,
    reporters: ['verbose', 'json', 'junit'],
    outputFile: {
      json: './reports/vitest-results.json',
      junit: './reports/vitest-junit.xml',
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'unit-backend',
          include: ['unit/backend.*.test.{js,mjs}'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'unit-frontend',
          include: ['unit/frontend.*.test.{jsx,js}'],
          environment: 'jsdom',
          setupFiles: ['./setup/dom-setup.js'],
        },
      },
      {
        extends: true,
        test: {
          name: 'integration-backend',
          include: ['integration/backend.*.test.{js,mjs}'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'integration-frontend',
          include: ['integration/frontend.*.test.{jsx,js}'],
          environment: 'jsdom',
          setupFiles: ['./setup/dom-setup.js'],
        },
      },
      {
        extends: true,
        test: {
          name: 'security-owasp',
          include: ['security/*.test.{js,mjs}'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'nonfunctional',
          include: ['nonfunctional/*.test.{jsx,js}'],
          environment: 'jsdom',
          setupFiles: ['./setup/dom-setup.js'],
        },
      },
    ],
  },
});
