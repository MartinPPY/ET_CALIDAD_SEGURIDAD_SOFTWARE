// Analisis estatico ampliado. Se ejecuta desde la raiz del repositorio:
//   node test/node_modules/eslint/bin/eslint.js -c test/static/eslint.config.mjs BACKEND/src FRONTEND/src test
// El frontend conserva ademas su propia configuracion (FRONTEND/eslint.config.js); aqui solo se le
// suman las reglas de accesibilidad y XSS para no duplicar hallazgos.
import js from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import nounsanitized from 'eslint-plugin-no-unsanitized';
import security from 'eslint-plugin-security';
import globals from 'globals';

const jsx = { ecmaVersion: 'latest', sourceType: 'module', parserOptions: { ecmaFeatures: { jsx: true } } };

export default [
  { ignores: ['**/node_modules/**', '**/dist/**', 'test/reports/**', 'test/coverage/**'] },
  // Los "eslint-disable" existentes pertenecen a la configuracion propia del frontend
  { linterOptions: { reportUnusedDisableDirectives: 'off' } },
  {
    files: ['BACKEND/src/**/*.js'],
    plugins: { security },
    languageOptions: { ecmaVersion: 'latest', sourceType: 'commonjs', globals: globals.node },
    rules: { ...js.configs.recommended.rules, ...security.configs.recommended.rules },
  },
  {
    files: ['FRONTEND/src/**/*.{js,jsx}'],
    plugins: { 'jsx-a11y': jsxA11y, 'no-unsanitized': nounsanitized },
    languageOptions: { ...jsx, globals: globals.browser },
    rules: { ...jsxA11y.flatConfigs.recommended.rules, ...nounsanitized.configs.recommended.rules },
  },
  {
    files: ['test/**/*.{js,mjs,jsx}'],
    languageOptions: {
      ...jsx,
      globals: { ...globals.node, ...globals.browser, ...globals.mocha, ...globals.vitest, cy: 'readonly', Cypress: 'readonly' },
    },
    // ESLint 9 no registra el uso de identificadores en JSX: los componentes se ignoran por mayuscula
    rules: { ...js.configs.recommended.rules, 'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }] },
  },
];
