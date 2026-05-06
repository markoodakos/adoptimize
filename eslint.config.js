import js from '@eslint/js'
import prettier from 'eslint-config-prettier'
import pluginReact from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import { defineConfig } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

import boundaries from 'eslint-plugin-boundaries'
import importPlugin from 'eslint-plugin-import'
import unusedImports from 'eslint-plugin-unused-imports'

export default defineConfig([
  // =================================================
  // BASE JAVASCRIPT
  // =================================================
  js.configs.recommended,

  {
    files: ['**/*.{js,mjs,cjs,jsx,ts,tsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
  },

  // =================================================
  // NODE ENV
  // =================================================
  {
    files: ['**/*.{js,mjs,cjs,ts}'],
    ignores: ['**/*.{jsx,tsx}'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },

  // =================================================
  // TYPESCRIPT (CLEAN + NO CONFLICT WITH TS)
  // =================================================
  ...tseslint.configs.recommended,

  {
    files: ['**/*.{ts,tsx}'],

    rules: {
      // =========================
      // TYPESCRIPT RESPONSIBLE RULES
      // =========================
      '@typescript-eslint/no-explicit-any': 'warn',

      // ❌ AVOID CONFLICT WITH TS
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
    },
  },

  // =================================================
  // 🔥 ARCHITECTURE + IMPORT RULES
  // =================================================
  {
    plugins: {
      import: importPlugin,
      boundaries,
      'unused-imports': unusedImports,
    },

    settings: {
      'boundaries/elements': [
        { type: 'app', pattern: 'src/app/**' },
        { type: 'features', pattern: 'src/features/**' },
        { type: 'entities', pattern: 'src/entities/**' },
        { type: 'shared', pattern: 'src/shared/**' },
      ],
    },

    rules: {
      // =========================
      // ARCHITECTURE RULES
      // =========================
      'boundaries/element-types': [
        'error',
        {
          default: 'allow',
          rules: [
            { from: 'app', allow: ['features', 'shared'] },
            { from: 'features', allow: ['entities', 'shared'] },
            { from: 'entities', allow: ['shared'] },
            { from: 'shared', allow: ['shared'] },
          ],
        },
      ],

      // =========================
      // IMPORT SAFETY
      // =========================
      'import/no-cycle': 'error',
      'import/no-self-import': 'error',
      'import/no-duplicates': 'error',

      // =========================
      // UNUSED CODE CLEANUP (IMPORT LEVEL ONLY)
      // =========================
      'unused-imports/no-unused-imports': 'error',
      'unused-imports/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
    },
  },

  // =================================================
  // REACT (FRONTEND)
  // =================================================
  {
    files: ['**/*.{jsx,tsx}'],

    plugins: {
      react: pluginReact,
      'react-hooks': reactHooks,
    },

    settings: {
      react: {
        version: 'detect',
      },
    },

    languageOptions: {
      globals: {
        ...globals.browser,
      },
    },

    rules: {
      ...pluginReact.configs.flat.recommended.rules,
      ...reactHooks.configs.recommended.rules,

      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
    },
  },

  // =================================================
  // PRETTIER (MUST BE LAST)
  // =================================================
  prettier,
])
