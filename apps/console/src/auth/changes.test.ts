import type { TFunction } from 'i18next';
import { expect, test } from 'vitest';

import { i18n } from '../i18n';
import { changed, changedList, changedValues, sameEntries } from './changes';

const t = i18n.t as TFunction;
const said = (lines: { label: string; value: string }[]) =>
  lines.map(({ label, value }) => `${label}: ${value}`);

test('a field: only where it differs, also when it is emptied; of a new thing always', () => {
  expect(changed('Name', 'a', 'a')).toEqual([]);
  expect(said(changed('Name', 'a', ''))).toEqual(['Name: ']);
  expect(said(changed('Name', undefined, 'a'))).toEqual(['Name: a']);
});

test('a list names what goes away; another order is no change', () => {
  expect(said(changedList(t, 'Scopes', ['a', 'b'], ['c', 'a']))).toEqual([
    'Scopes, added: c',
    'Scopes, removed: b',
  ]);
  expect(said(changedList(t, 'Scopes', ['a'], []))).toEqual(['Scopes, removed: a']);
  expect(changedList(t, 'Scopes', ['a', 'b'], ['b', 'a'])).toEqual([]);
  expect(sameEntries(['a', 'b'], ['b', 'a'])).toBe(true);
  expect(sameEntries(['a', 'b'], ['a'])).toBe(false);
  expect(sameEntries(['a'], ['a', 'b'])).toBe(false);
  expect(said(changedList(t, 'Scopes', undefined, []))).toEqual(['Scopes: ']);
});

test('values with names: added, changed and removed, each on its own line', () => {
  const before = { team: 'red', limited: true, same: 1, gone: null };
  const after = { team: 'blue', same: 1, empty: '', limited: 'true' };
  expect(said(changedValues(t, 'Attributes', before, after))).toEqual([
    'Attributes: team: blue',
    'Attributes, added: empty: None',
    'Attributes: limited: true',
    'Attributes, removed: gone',
  ]);
});
