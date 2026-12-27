// Whole days of the viewer's zone as exact instants, where midnight moves, is missing or comes late.
import { afterEach, expect, test } from 'vitest';

import { daysOf, instantsOf } from '../traces/filter';
import { lastSecondOf } from './days';

const zone = process.env.TZ;
afterEach(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

test.each([
  ['Asia/Kolkata', '2026-12-22', '2026-12-22', '2026-12-21T18:30', '2026-12-22T18:30'],
  ['Asia/Kathmandu', '2026-12-22', '2026-12-22', '2026-12-21T18:15', '2026-12-22T18:15'],
  ['America/Los_Angeles', '2026-12-22', '2026-12-22', '2026-12-22T08:00', '2026-12-23T08:00'],
  // The clock goes forward: 23 hours. It goes back: 25 hours.
  ['Europe/Berlin', '2026-03-29', '2026-03-29', '2026-03-28T23:00', '2026-03-29T22:00'],
  ['Europe/Berlin', '2026-10-25', '2026-10-25', '2026-10-24T22:00', '2026-10-25T23:00'],
  ['Europe/Berlin', '2026-03-28', '2026-10-26', '2026-03-27T23:00', '2026-10-26T23:00'],
  // 6 September begins at one o'clock there: a day that ends then, and the day itself.
  ['America/Santiago', '2026-09-05', '2026-09-05', '2026-09-05T04:00', '2026-09-06T04:00'],
  ['America/Santiago', '2026-09-06', '2026-09-06', '2026-09-06T04:00', '2026-09-07T03:00'],
])('%s: %s to %s', (tz, from, to, first, last) => {
  process.env.TZ = tz;
  const sent = instantsOf({ from, to });
  expect(sent).toEqual({ from: `${first}:00.000Z`, to: `${last}:00.000Z` });
  expect(daysOf(sent.from, sent.to)).toEqual({ from, to });
});

test.each([
  ['Asia/Kolkata', '2026-12-22', '2026-12-22T18:29:59.000Z'],
  ['Asia/Kathmandu', '2026-12-22', '2026-12-22T18:14:59.000Z'],
  ['America/Los_Angeles', '2026-12-22', '2026-12-23T07:59:59.000Z'],
  ['Europe/Berlin', '2026-03-29', '2026-03-29T21:59:59.000Z'],
  ['Europe/Berlin', '2026-10-25', '2026-10-25T22:59:59.000Z'],
  // The hour before midnight comes twice there; the day ends with the second.
  ['America/Santiago', '2026-04-04', '2026-04-05T03:59:59.000Z'],
])('%s: the last second of %s', (tz, day, at) => {
  process.env.TZ = tz;
  expect(lastSecondOf(day)).toBe(at);
});
