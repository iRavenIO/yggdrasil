// The components of the library speak English when a page gives them no word. Here they get the words of the console.
import { setWords } from '@iraven/odin-ui';

import { i18n } from './i18n';
import en from './locales/en.json';

export const parts: ReadonlyMap<string, string> = new Map(
  Object.entries(en.ui).map(([key, text]) => [text, `ui.${key}`]),
);

setWords((english, values) => {
  const key = parts.get(english);
  return i18n.t(key ?? english, values);
});
