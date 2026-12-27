# Words

Every word the console shows, one file for each language: `en.json`, `nl.json`, `de.json`, `fr.json`. `../i18n.ts` loads English with i18next. `../language.ts` chooses the language (the choice of this browser, then the languages of the browser, then English) and loads its words. The menu of the account shows the languages that have a file.

The top keys of `en.json` are `common`, `errors`, `page`, `nav`, `alerts`, `products` and `scopes`. `alerts` also holds the sentence of each alert key (`alerts.huginn.route.unhealthy`). `nav` holds the names of the pages, `page` the words of each page.

## Add a word

Add it to `en.json` and to every other language, and read it with a key:

```tsx
import { useTranslation } from 'react-i18next';

export function Retry() {
  const { t } = useTranslation();
  return <button>{t('common.retry')}</button>;
}
```

Values go in double braces in the text, such as `{{name}}`.

## Rules

- No page writes its own text. Components of `@iraven/odin-ui` have English defaults in their `labels`; a page passes its words there.
- A test fails when the code asks for a key that `en.json` lacks (`../test/words.ts`). `../shell/keys.test.ts` also checks the keys, including those built from parts.

## Test

`npx vitest run apps/console/src/shell`

`npm run check:locales` compares every language with English: the same keys and the same values in the text. French has one form more for a number (`_many`).
