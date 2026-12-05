import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    // Code historique compact (index.html, exports.js) et bibliothèque vendorisée : hors lint pour l'instant
    ignores: ['node_modules/', 'archive/', 'public/jszip.min.js', 'public/exports.js', '.vercel/'],
  },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: globals.node },
    rules: { 'no-unused-vars': ['error', { argsIgnorePattern: '^_' }] },
  },
  {
    files: ['public/**/*.js'],
    languageOptions: { globals: globals.browser },
  },
];
