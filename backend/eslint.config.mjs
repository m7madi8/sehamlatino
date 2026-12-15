import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

export default [
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      '@typescript-eslint/ban-ts-comment': 'warn',
      '@typescript-eslint/no-empty-object-type': 'warn',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          vars: 'all',
          args: 'after-used',
          ignoreRestSiblings: false,
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^(_|ignore)',
        },
      ],
    },
  },
  {
    ignores: [
      '.next/',
      'playwright-report/',
      'test-results/',
      'playwright/.cache/',
      'src/payload-types.ts',
      'src/payload-generated-schema.ts',
      'src/migrations/**/*.json',
      'src/migrations/sql/**',
      /** Third-party minified bundles (not lintable source; synced from seham-studio). */
      'public/vendor/**/*.min.js',
    ],
  },
  {
    files: ['scripts/_bunny-*.cjs'],
    rules: {
      /** Node diagnostic scripts intentionally use CommonJS require(). */
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
]