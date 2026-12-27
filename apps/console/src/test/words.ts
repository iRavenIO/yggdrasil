// Runs before every test file: a word that a page asks for and en.json lacks fails the test.
import { afterEach, expect } from 'vitest';

import { i18n } from '../i18n';

const missing: string[] = [];
i18n.options.saveMissing = true;
i18n.options.missingKeyHandler = (_languages, _namespace, key) => {
  missing.push(key);
};

afterEach(() => {
  expect(missing.splice(0), 'words that en.json lacks').toEqual([]);
});
