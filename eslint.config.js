import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['**/dist', '**/coverage', '**/node_modules']),
  {
    files: ['**/*.{js,jsx,mjs}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  // Scripts de utilidad (Node) y el propio eslint.config: entorno Node.
  {
    files: ['scripts/**/*.mjs', 'eslint.config.js'],
    languageOptions: { globals: globals.node },
  },
  // TypeScript del backend (api): entorno node, globals node, type-aware.
  {
    files: ['api/**/*.ts'],
    extends: [tseslint.configs.recommended],
    languageOptions: {
      globals: globals.node,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      // Atrapa promesas a la deriva (rechazo silencioso, shutdowns rotos).
      // `node:test` devuelve promesas que el runner espera: las permitimos.
      '@typescript-eslint/no-floating-promises': [
        'error',
        {
          allowForKnownSafeCalls: [
            { from: 'package', name: 'test', package: 'node:test' },
            { from: 'package', name: 'describe', package: 'node:test' },
            { from: 'package', name: 'it', package: 'node:test' },
            { from: 'package', name: 'before', package: 'node:test' },
            { from: 'package', name: 'after', package: 'node:test' },
            { from: 'package', name: 'beforeEach', package: 'node:test' },
            { from: 'package', name: 'afterEach', package: 'node:test' },
          ],
        },
      ],
      // Variables sin usar: permitir el prefijo _ para "a propósito sin usar".
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
  // TypeScript del frontend (web): entorno browser + JSX, type-aware.
  {
    files: ['web/**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommended, reactHooks.configs.flat.recommended],
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        ecmaFeatures: { jsx: true },
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      // Vitest envuelve test/describe/it: no son floating promises.
      '@typescript-eslint/no-floating-promises': [
        'error',
        {
          allowForKnownSafeCalls: [
            { from: 'package', name: 'test', package: 'vitest' },
            { from: 'package', name: 'describe', package: 'vitest' },
            { from: 'package', name: 'it', package: 'vitest' },
            { from: 'package', name: 'beforeAll', package: 'vitest' },
            { from: 'package', name: 'afterAll', package: 'vitest' },
            { from: 'package', name: 'beforeEach', package: 'vitest' },
            { from: 'package', name: 'afterEach', package: 'vitest' },
          ],
        },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      // Regla de React 19 todavía nueva y ruidosa; la dejamos como aviso para
      // no bloquear PRs mientras el equipo decide refactor de efectos.
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
])
