import { describe, expect, test } from 'vitest';

import { dollarsShort } from './amounts';
import { courseOf } from './course';
import type { Group } from './course';

type Rows = Parameters<typeof courseOf>[0];

const range = {
  from: '2026-03-27',
  to: '2026-03-30',
  tz: 'Europe/Berlin',
  now: new Date('2026-04-20T10:00:00Z'),
};
const names = { whole: 'Cost', none: '(none)', twice: (hour: string) => `${hour}, two hours` };
const course = (rows: Rows, groups: Group[], over: Partial<typeof range> = {}) => {
  const found = courseOf(rows, groups, { ...range, ...over }, names);
  if (typeof found !== 'object') throw new Error('no course');
  return found;
};

describe('the cost over time', () => {
  test('a day without a call has its place, with 0', () => {
    const { data, series, unit } = course([{ day: '2026-03-28', credits: 5 }], ['day']);
    expect(unit).toBe('day');
    expect(series).toEqual([{ key: 's0', name: 'Cost' }]);
    expect(data.map((one) => [one.label, one.values['s0']])).toEqual([
      ['2026-03-27', 0],
      ['2026-03-28', 5],
      ['2026-03-29', 0],
      ['2026-03-30', 0],
    ]);
  });

  test('a group without spending on a day spent 0, which is known', () => {
    const rows = [
      { day: '2026-03-28', model: 'a', credits: 5 },
      { day: '2026-03-29', model: '', credits: 7 },
    ];
    const { data, series } = course(rows, ['day', 'model']);
    expect(series.map((one) => one.name)).toEqual(['a', '(none)']);
    expect(data[1]!.values).toEqual({ s0: 5, s1: 0 });
    expect(data[2]!.values).toEqual({ s0: 0, s1: 7 });
  });

  test('days and hours that have not come are not said to be 0', () => {
    const now = new Date('2026-03-28T09:30:00Z');
    expect(course([{ day: '2026-03-27', credits: 1 }], ['day'], { now }).data).toHaveLength(2);
    const hours = course([{ hour: '2026-03-28T08:00', credits: 1 }], ['hour'], { now }).data;
    expect(hours.at(-1)!.label).toBe('2026-03-28T10:00');
    expect(hours).toHaveLength(24 + 11);
  });

  test('a day of 23 hours has 23 places, and one of 25 has 24, since the clock says one twice', () => {
    const day = (on: string) =>
      course([{ hour: `${on}T05:00`, credits: 1 }], ['hour'], {
        from: on,
        to: on,
        now: new Date('2026-12-01T00:00:00Z'),
      }).data;
    const spring = day('2026-03-29');
    expect(spring).toHaveLength(23);
    expect(spring.map((one) => one.label)).not.toContain('2026-03-29T02:00');
    expect(day('2026-10-25')).toHaveLength(24);
    expect(new Set(day('2026-10-25').map((one) => one.label)).size).toBe(24);
  });

  test.each([
    ['Europe/Berlin', '2026-03-28T04:45:00Z', '2026-03-28T05:00'],
    ['Asia/Kolkata', '2026-03-28T04:45:00Z', '2026-03-28T10:00'],
    ['Asia/Tehran', '2026-03-28T04:45:00Z', '2026-03-28T08:00'],
    ['Asia/Kathmandu', '2026-03-28T04:20:00Z', '2026-03-28T10:00'],
  ])('%s: the present hour has its place', (tz, at, present) => {
    const now = new Date(at);
    const row = { hour: '2026-03-28T00:00', credits: 1 };
    const { data } = course([row], ['hour'], { from: '2026-03-28', to: '2026-03-28', tz, now });
    expect(data[0]!.label).toBe('2026-03-28T00:00');
    expect(data.at(-1)!.label).toBe(present);
    expect(data).toHaveLength(Number(present.slice(11, 13)) + 1);
  });

  test('the hour that comes twice says so, once the second has begun', () => {
    const at = (now: string) =>
      course([{ hour: '2026-10-25T02:00', credits: 8 }], ['hour'], {
        from: '2026-10-25',
        to: '2026-10-25',
        now: new Date(now),
      }).data.at(-1)!;
    expect(at('2026-10-25T00:50:00Z').label).toBe('2026-10-25T02:00');
    expect(at('2026-10-25T01:05:00Z').label).toBe('2026-10-25T02:00, two hours');
    expect(at('2026-10-25T01:05:00Z').values).toEqual({ s0: 8 });
  });

  test('hours of more than 31 days are added up by day', () => {
    const rows = [
      { hour: '2026-03-01T01:00', credits: 2 },
      { hour: '2026-03-01T02:00', credits: 3 },
    ];
    const { data, unit } = course(rows, ['hour'], { from: '2026-02-01', to: '2026-03-30' });
    expect(unit).toBe('day');
    expect(data).toHaveLength(58);
    expect(data.find((one) => one.label === '2026-03-01')!.values).toEqual({ s0: 5 });
  });

  test('a row outside of what was asked is not lost', () => {
    const { data } = course([{ day: '2026-01-01', credits: 4 }], ['day']);
    expect(data[0]).toEqual({ label: '2026-01-01', values: { s0: 4 } });
    expect(data).toHaveLength(5);
  });

  test('nothing without a time, and no drawing of what cannot be exact', () => {
    expect(courseOf([{ model: 'a', credits: 4 }], ['model'], range, names)).toBe('no time');
    const large = [{ day: '2026-03-28', credits: 2 ** 53 }];
    expect(courseOf(large, ['day'], range, names)).toBe('too large');
  });
});

test('amounts on an axis are short, with as many figures as the step needs', () => {
  expect(dollarsShort(0, 5_000)).toBe('$0.000');
  expect(dollarsShort(15_000, 5_000)).toBe('$0.015');
  expect(dollarsShort(20_000, 5_000)).toBe('$0.020');
  expect(dollarsShort(3, 1)).toBe('$0.000003');
  expect(dollarsShort(1_500_000, 500_000)).toBe('$1.50');
  expect(dollarsShort(40_000_000, 20_000_000)).toBe('$40');
  expect(dollarsShort(12_500_000_000, 500_000_000)).toBe('$12.5K');
  expect(dollarsShort(-3_000_000_000_000, 1_000_000_000_000)).toBe('-$3M');
});
