import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

// Flat config used by `npm run lint` (the `next lint` command was removed in Next 16).
// Errors fail CI. Rules that flag long-standing patterns in the codebase are warnings,
// so they stay visible without blocking contributors.
export default defineConfig([
  globalIgnores([
    'dist',
    '.next',
    'coverage',
    'public',
    'tools',
    'agentic-ai-for-good-mcp/dist',
    '**/node_modules/**',
  ]),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
      // React Compiler rules from the react-hooks v7 preset: report, do not block.
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/purity': 'warn',
    },
  },
])
