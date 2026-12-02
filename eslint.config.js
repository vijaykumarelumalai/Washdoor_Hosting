import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['build/**', 'dist/**', 'coverage/**', 'node_modules/**', 'scripts/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: {
        ...globals.browser,
        ...globals.node,
      },
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
    },
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      'no-undef': 'off',
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-useless-assignment': 'warn',
      'no-prototype-builtins': 'warn',
      'no-cond-assign': 'warn',
      'prefer-const': 'warn',

      // Zero debugger statements in application code.
      'no-debugger': 'error',

      // Enforce strict equality operators.
      eqeqeq: ['warn', 'always'],

      // Route logging through services/logging; warn on stray console.log.
      'no-console': ['warn', { allow: ['warn', 'error', 'info'] }],

      // Zero explicit `any` tolerance.
      '@typescript-eslint/no-explicit-any': 'error',

      // Flag unused variables unless intentionally prefixed with underscore.
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],

      // React Hooks rules (kept as warnings while legacy debt is migrated).
      'react-hooks/rules-of-hooks': 'warn',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  {
    // The centralized logging engine is permitted to dispatch to the console.
    files: ['src/services/logging/**/*.ts'],
    rules: {
      'no-console': 'off',
    },
  },
  {
    // Clean Architecture boundary for the new enterprise feature/page layers.
    files: ['src/features/**/*.{ts,tsx}', 'src/pages/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@supabase/**', '**/lib/supabase*', '**/services/supabase/**'],
              message:
                'Clean Architecture: do not import Supabase directly into features/pages. Route data access through a feature service.',
            },
            {
              group: ['../../features/*/**', '../../../features/*/**'],
              message:
                'Feature encapsulation: import other features only through their public index.ts barrel.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/__tests__/**/*.ts'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
      'no-console': 'off',
    },
  }
);
