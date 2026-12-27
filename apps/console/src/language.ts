// The language of the console. English is always there; the words of another language are loaded when it is chosen.
import { i18n } from './i18n';

export const LANGUAGE_KEY = 'odin.console.language';

type Words = { default: Record<string, unknown> };
const files = import.meta.glob<Words>(['./locales/*.json', '!./locales/en.json']);

/** The languages that have words, each by its own name. */
export const languages: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries({ en: 'English', nl: 'Nederlands', de: 'Deutsch', fr: 'Français' }).filter(
    ([code]) => code === 'en' || files[`./locales/${code}.json`],
  ),
);

const known = (tag: string | null) => {
  const code = tag?.split('-')[0]?.toLowerCase() ?? '';
  return Object.hasOwn(languages, code) ? code : undefined;
};

const kept = () => {
  try {
    return window.localStorage.getItem(LANGUAGE_KEY);
  } catch {
    // A browser that keeps nothing.
    return null;
  }
};

/** The choice of this browser, else the first of its languages that the console has, else English. */
export const chosen = () =>
  known(kept()) ?? window.navigator.languages.map(known).find(Boolean) ?? 'en';

/** Shows the console in the language. When its words cannot be loaded, the language stays as it was. */
export async function show(code: string): Promise<void> {
  const load = files[`./locales/${code}.json`];
  if (load && !i18n.hasResourceBundle(code, 'translation'))
    i18n.addResourceBundle(code, 'translation', (await load()).default);
  await i18n.changeLanguage(code);
  document.documentElement.lang = code;
}

export async function choose(code: string): Promise<void> {
  await show(code);
  try {
    window.localStorage.setItem(LANGUAGE_KEY, code);
  } catch {
    // The choice holds until the page is loaded again.
  }
}
