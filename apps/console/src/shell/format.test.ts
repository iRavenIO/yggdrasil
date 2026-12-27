import { describe, expect, test, vi } from 'vitest';

import { dollars } from '../pages/meter/amounts';
import { duration } from './duration';
import { stamp } from './stamp';

const t = ((key: string, values: Record<string, unknown>) =>
  `${String(values['value'])} ${key === 'common.ms' ? 'ms' : 's'}`) as never;

describe('how long', () => {
  test.each([
    [0, '0 ms'],
    [180, '180 ms'],
    [999.4, '999 ms'],
    [999.6, '1 s'],
    [3400, '3.4 s'],
    [12849, '12.8 s'],
  ])('%s ms reads %s', (ms, words) => {
    expect(duration(t, ms)).toBe(words);
  });
});

describe('what it costs', () => {
  test.each([
    [0, '$0.00'],
    [42, '<$0.0001'],
    [100, '$0.0001'],
    [4235, '$0.0042'],
    [9999, '$0.0100'],
    [10_000, '$0.01'],
    [20_900, '$0.02'],
    [213_500, '$0.21'],
    [60_000_000, '$60.00'],
    [-4200, '-$0.0042'],
  ])('%s credits read %s', (credits, words) => {
    expect(dollars(credits, 'too large')).toBe(words);
  });
});

describe('when', () => {
  const words = ((key: string, values: Record<string, unknown>) =>
    `${key === 'common.today' ? 'Today' : key}, ${String(values['time'])}`) as never;
  const now = new Date(2026, 11, 23, 12);

  test('a time of today says today, another day its date, in the order of the language', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de-DE']);
    expect(stamp(words, new Date(2026, 11, 23, 9, 12).toISOString(), now)).toBe('Today, 09:12:00');
    expect(stamp(words, new Date(2026, 11, 2, 9, 12).toISOString(), now)).toContain('2 Dec 2026');
    expect(stamp(words, 'soon', now)).toBe('soon');
  });
});
