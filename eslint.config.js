// @ts-check
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**', '.changeset/**'] },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      // Type-only imports stay type-only; matches verbatimModuleSyntax.
      '@typescript-eslint/consistent-type-imports': 'error',
      // Default exports make renames and auto-imports unreliable.
      'no-restricted-exports': ['error', { restrictDefaultExports: { direct: true } }],
      eqeqeq: ['error', 'smart'],
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },
  {
    // Command-line tools and generators print to stdout by design.
    files: ['tools/**/*.ts', 'packages/*/scripts/**/*.ts'],
    rules: { 'no-console': 'off' },
  },
  {
    // Centralization (ADR-0005): raw colors live only in @markaz/tokens.
    files: ['packages/**/*.{ts,tsx}'],
    ignores: ['packages/tokens/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/#[0-9a-fA-F]{3,8}\\b|\\b(?:rgb|hsl|oklch)a?\\(/]',
          message: 'Use a color role from @markaz/tokens instead of a raw color.',
        },
        {
          selector: 'TemplateElement[value.raw=/#[0-9a-fA-F]{3,8}\\b|\\b(?:rgb|hsl|oklch)a?\\(/]',
          message: 'Use a color role from @markaz/tokens instead of a raw color.',
        },
      ],
    },
  },
  {
    // Config files are required by their tools to use default exports.
    files: ['*.config.{js,ts}'],
    rules: { 'no-restricted-exports': 'off' },
  },
  { files: ['**/*.js'], ...tseslint.configs.disableTypeChecked },
  prettier,
);
