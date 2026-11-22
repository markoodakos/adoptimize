import js from '@eslint/js'
import prettier from 'eslint-config-prettier'
import pluginReact from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

import importPlugin from 'eslint-plugin-import'
import unusedImports from 'eslint-plugin-unused-imports'

export default defineConfig([
  // =================================================
  // GLOBAL IGNORES (build output and test reports)
  // =================================================
  globalIgnores(['dist/', 'coverage/', 'playwright-report/', 'test-results/']),

  // =================================================
  // BASE JAVASCRIPT
  // =================================================
  js.configs.recommended,

  {
    files: ['**/*.{js,jsx,ts,tsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
  },

  // =================================================
  // TYPESCRIPT (CORE SAFETY)
  // =================================================
  ...tseslint.configs.recommended,

  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      // TypeScript safety (frontend-focused)
      '@typescript-eslint/no-explicit-any': 'warn',

      // TS handles unused vars (avoid conflict with ESLint)
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
    },
  },

  // =================================================
  // REACT (FRONTEND ONLY)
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

      // React 17+ JSX transform
      'react/react-in-jsx-scope': 'off',

      // TS handles props
      'react/prop-types': 'off',
    },
  },

  // Vendored shadcn/ui code is kept as generated; these hooks rules flag
  // upstream patterns (setState in effects, Math.random skeleton widths).
  {
    files: ['src/components/ui/**/*.tsx', 'src/hooks/use-mobile.tsx'],
    rules: {
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/purity': 'off',
    },
  },

  // Fast Refresh: component files should only export components.
  {
    files: ['src/**/*.tsx'],
    // shadcn/ui files export variant helpers (buttonVariants etc.) next to components.
    ignores: ['src/components/ui/**'],
    ...reactRefresh.configs.vite,
  },

  // =================================================
  // IMPORT + CLEAN CODE
  // =================================================
  {
    plugins: {
      import: importPlugin,
      'unused-imports': unusedImports,
    },

    rules: {
      // Prevent bad imports
      'import/no-cycle': 'error',
      'import/no-self-import': 'error',
      'import/no-duplicates': 'error',

      // Auto-clean unused imports (VERY useful with Supabase)
      'unused-imports/no-unused-imports': 'error',

      // Allow underscore for intentionally unused vars
      'unused-imports/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
    },
  },

  // =================================================
  // PRETTIER (MUST BE LAST)
  // =================================================
  prettier,
])
