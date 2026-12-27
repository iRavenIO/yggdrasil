import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/', '**/storybook-static/', '**/generated/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{js,mjs}'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly', URL: 'readonly' } },
  },
  {
    // A body of the API has its generated type, never one that is asserted.
    files: ['apps/console/src/{pages,api/hooks}/**/*.{ts,tsx}'],
    ignores: ['**/*.test.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'TSAsExpression:not([typeAnnotation.typeName.name="const"])',
          message: 'Do not assert the type of an answer. Use the generated types.',
        },
      ],
    },
  },
  {
    // Every word is in locales/en.json.
    files: ['apps/console/src/{pages,shell}/**/*.tsx'],
    ignores: ['**/*.test.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'TSAsExpression:not([typeAnnotation.typeName.name="const"])',
          message: 'Do not assert the type of an answer. Use the generated types.',
        },
        ...[
          'JSXElement > JSXText[value=/\\S/]',
          'JSXFragment > JSXText[value=/\\S/]',
          ':matches(JSXElement, JSXFragment) > JSXExpressionContainer > Literal[value=/\\S/]',
          ':matches(JSXElement, JSXFragment) > JSXExpressionContainer > TemplateLiteral',
        ].map((selector) => ({ selector, message: 'Put the word in locales/en.json.' })),
      ],
    },
  },
);
