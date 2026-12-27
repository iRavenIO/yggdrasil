// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, expect, test, vi } from 'vitest';

import { say } from '../../../packages/ui/src/say';
import { i18n } from './i18n';
import { choose, chosen, LANGUAGE_KEY, languages, show } from './language';
import { locale } from './locale';
import { parts } from './words-of-parts';

const library = join(import.meta.dirname, '../../../packages/ui/src');
const said = readdirSync(library, { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file) && !/\.(test|stories)\./.test(file))
  .flatMap((file) => [
    ...readFileSync(join(library, file), 'utf8').matchAll(/\bsay\(\s*'([^']+)'/g),
  ])
  .map((match) => match[1]!);

const browser = (...tags: string[]) =>
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(tags);

afterEach(async () => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  await show('en');
});

test('English, Dutch, German and French can be chosen', () => {
  expect(Object.keys(languages)).toEqual(['en', 'nl', 'de', 'fr']);
});

test('without a choice the first language of the browser that the console has is taken', () => {
  browser('fa-IR', 'de-AT', 'nl');
  expect(chosen()).toBe('de');
  browser('fa-IR');
  expect(chosen()).toBe('en');
});

test('a choice is kept, and a word that is no language is not taken', async () => {
  browser('de');
  await choose('fr');
  expect(window.localStorage.getItem(LANGUAGE_KEY)).toBe('fr');
  expect(chosen()).toBe('fr');
  expect(document.documentElement.lang).toBe('fr');
  window.localStorage.setItem(LANGUAGE_KEY, 'constructor');
  expect(chosen()).toBe('de');
});

test.each([
  ['nl', 'Meldingen'],
  ['de', 'Meldungen'],
  ['fr', 'Alertes'],
])('%s has its own words', async (code, word) => {
  await show(code);
  expect(i18n.t('nav.alerts')).toBe(word);
});

test('the components of the library speak the language, and each of their words is known', async () => {
  expect(said.length).toBeGreaterThan(100);
  expect(said.filter((text) => !parts.has(text))).toEqual([]);
  expect(say('Loading')).toBe('Loading');
  await show('de');
  expect(say('Loading')).not.toBe('Loading');
});

test('dates and numbers follow the language, in the way of the browser', async () => {
  browser('en-US', 'de-CH');
  expect(locale()).toBe('en-US');
  await show('de');
  expect(locale()).toBe('de-CH');
  await show('nl');
  expect(locale()).toBe('nl');
  browser('fr');
  await show('en');
  expect(locale()).toBe('en-GB');
});
