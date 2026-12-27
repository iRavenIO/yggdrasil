import { describe, expect, test } from 'vitest';

import type { components } from '../../api/generated/odin';
import { figuresOf, hoursOf } from './figures';
import { itemsOf } from './items';

type Alert = components['schemas']['Alert'];
const alert = (key: string, data: object = {}, over: Partial<Alert> = {}) =>
  ({
    id: key,
    key,
    severity: 'warning',
    state: 'open',
    first_at: '2026-12-23T08:00:00Z',
    data,
    ...over,
  }) as Alert;

describe('what needs attention', () => {
  test('a model that is not there brings its failing routes, and is said once', () => {
    const items = itemsOf([
      alert(
        'huginn.route.unhealthy.rte_1',
        { model: 'mdl_1' },
        { first_at: '2026-12-23T07:00:00Z' },
      ),
      alert('huginn.model.unavailable.mdl_1', { model: 'mdl_1' }, { severity: 'critical' }),
      alert('huginn.route.unhealthy.rte_9', { model: 'mdl_2' }),
    ]);
    expect(items.map((one) => [one.alert.key, one.joined.length, one.since])).toEqual([
      ['huginn.model.unavailable.mdl_1', 1, '2026-12-23T07:00:00Z'],
      ['huginn.route.unhealthy.rte_9', 0, '2026-12-23T08:00:00Z'],
    ]);
  });

  test('a full ceiling takes its warning with it', () => {
    const items = itemsOf([
      alert('huginn.ceiling.warn.grp_1'),
      alert('huginn.ceiling.reached.grp_1'),
    ]);
    expect(items.map((one) => one.alert.key)).toEqual(['huginn.ceiling.reached.grp_1']);
  });

  test('an alert nobody has words for is still there, and the worst comes first', () => {
    const items = itemsOf([
      alert('x.new', {}, { severity: 'info' }),
      alert('huginn.price.missing', {}, { severity: 'critical' }),
      alert('x.closed', {}, { state: 'closed' }),
    ]);
    expect(items.map((one) => one.alert.key)).toEqual(['huginn.price.missing', 'x.new']);
  });
});

describe('the figures of the last 24 hours against a week before', () => {
  const now = new Date('2026-12-23T09:30:00Z');
  const row = (hour: string, status: string, calls: number, credits = 0) => ({
    hour,
    status,
    calls,
    refused: status === 'refused' ? calls : 0,
    credits,
  });

  test('counts each window, and says nothing of last week when it has no row', () => {
    const rows = [
      row('2026-12-23T09:00', 'ok', 5, 100),
      row('2026-12-22T10:00', 'refused', 2),
      row('2026-12-22T09:00', 'ok', 100),
      row('2026-12-16T09:00', 'error', 4, 40),
    ];
    expect(figuresOf(rows, 'UTC', now)).toEqual({
      calls: [7, 4],
      cost: [100, 40],
      refused: [2, 0],
      failed: [0, 4],
    });
    expect(figuresOf(rows.slice(0, 3), 'UTC', now).calls).toEqual([7, undefined]);
  });

  test('the chart has one place for each of the 24 hours, also the quiet ones', () => {
    const hours = hoursOf([row('2026-12-23T09:00', 'refused', 3)], 'UTC', now);
    expect(hours).toHaveLength(24);
    expect(hours[0]!.hour).toBe('2026-12-22T10:00');
    expect(hours[23]).toEqual({ hour: '2026-12-23T09:00', calls: 0, refused: 3, twice: false });
  });

  test('the hour that comes twice in autumn is one place, counted once', () => {
    // Berlin goes back from 03:00 to 02:00 at 01:00 UTC.
    const after = new Date('2026-10-25T10:20:00Z');
    const hours = hoursOf([row('2026-10-25T02:00', 'ok', 8)], 'Europe/Berlin', after);
    expect(hours).toHaveLength(23);
    expect(hours.filter((one) => one.calls > 0)).toEqual([
      { hour: '2026-10-25T02:00', calls: 8, refused: 0, twice: true },
    ]);
  });

  test('the hour that is left out in spring has no place', () => {
    const after = new Date('2026-03-29T10:20:00Z');
    const hours = hoursOf([], 'Europe/Berlin', after).map((one) => one.hour);
    expect(new Set(hours).size).toBe(24);
    expect(hours).not.toContain('2026-03-29T02:00');
    // So the clock shows one time twice, today and yesterday.
    expect(hours[0]).toBe('2026-03-28T12:00');
    expect(hours.at(-1)).toBe('2026-03-29T12:00');
  });

  test('the hour that came twice says so also when only its second half is in the 24 hours', () => {
    const after = new Date('2026-10-26T00:20:00Z');
    const hours = hoursOf([row('2026-10-25T02:00', 'ok', 8)], 'Europe/Berlin', after);
    expect(hours).toHaveLength(24);
    expect(hours[0]).toEqual({ hour: '2026-10-25T02:00', calls: 8, refused: 0, twice: true });
    expect(hours.filter((one) => one.twice)).toHaveLength(1);
  });

  test('and not before the second has begun', () => {
    const first = hoursOf([], 'Europe/Berlin', new Date('2026-10-25T00:50:00Z')).at(-1);
    expect(first).toMatchObject({ hour: '2026-10-25T02:00', twice: false });
    const second = hoursOf([], 'Europe/Berlin', new Date('2026-10-25T01:05:00Z')).at(-1);
    expect(second).toMatchObject({ hour: '2026-10-25T02:00', twice: true });
  });
});
