import js from '@eslint/js'
import prettier from 'eslint-config-prettier'
import pluginReact from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import { defineConfig } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig([
  // =================================================
  // BASE JAVASCRIPT (ALL FILES)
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
  // NODE ENV (backend / scripts)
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
  // TYPESCRIPT (CORE RULES)
  // =================================================
  ...tseslint.configs.recommended,

  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
      },
    },
    rules: {
      // good production defaults
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'warn',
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

      // production-friendly React rules
      'react/react-in-jsx-scope': 'off', // React 17+
      'react/prop-types': 'off', // TS handles this
    },
  },

  // =================================================
  // PRETTIER (MUST BE LAST)
  // =================================================
  prettier,
])
