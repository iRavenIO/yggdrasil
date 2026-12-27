import { expect, test } from 'vitest';

import { i18n } from '../i18n';
import { duration, seconds } from './duration';

test.each([
  [0, '0.0 s'],
  [12, '<0.1 s'],
  [100, '0.1 s'],
  [4000, '4.0 s'],
  [5_432_100, '5,432.1 s'],
])('in a column %i ms is %s', (ms, words) => expect(seconds(i18n.t, ms)).toBe(words));

test.each([
  [240, '240 ms'],
  [4000, '4 s'],
  [5_432_100, '5,432.1 s'],
])('in a sentence %i ms is %s', (ms, words) => expect(duration(i18n.t, ms)).toBe(words));
