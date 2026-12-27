import { describe, expect, test } from 'vitest';

import type { PastCalls } from '../../api/hooks/huginn';
import { MOST, proves, retryAt } from './pastCalls';
import { ApiError } from '../../api/client';

const answer = (more: object = {}): PastCalls => ({
  from: '2026-12-22T10:00:00Z',
  to: '2026-12-24T10:00:00Z',
  in_range: 40,
  not_reached: 0,
  looked: 30,
  tried: 60,
  stopped: null,
  would: { refuse: 0, mask: 0, flag: 0, change: 0 },
  already_masked: 0,
  not_applied: 0,
  not_tried: {},
  traces_not_read: {},
  calls: [],
  touched: { users: 0, ids: [], without_user: 0 },
  ...more,
});

describe('what an answer proves', () => {
  test('all is tried: other traces of the range hold no call of the gateway', () => {
    expect(proves(answer())).toEqual({ says: 'none', whole: true, more: 0, hits: 0 });
    // As many as may be looked at, and the server came to the end of the range.
    expect(proves(answer({ in_range: MOST, looked: MOST })).whole).toBe(true);
    expect(proves(answer({ in_range: 2400, looked: MOST })).whole).toBe(true);
    // A reason that is named with 0 took nothing away.
    expect(proves(answer({ not_tried: { cut: 0 } })).whole).toBe(true);
  });

  test.each<[string, object]>([
    ['the time ended', { stopped: 'time' }],
    ['the requests ended', { stopped: 'rate' }],
    ['a newer reason to stop', { stopped: 'moon' }],
    ['a call was not tried', { not_tried: { cut: 1 } }],
    ['a newer reason', { not_tried: { eclipse: 1 } }],
    ['a trace was not read', { traces_not_read: { too_large: 1 } }],
    ['text was masked before it was kept', { already_masked: 1 }],
    ['a trace was not reached', { in_range: 40, not_reached: 1 }],
  ])('"none" is not proved when %s', (_, more) => {
    expect(proves(answer(more))).toMatchObject({ says: 'none', whole: false });
  });

  test('nothing tried is never "none"', () => {
    expect(proves(answer({ tried: 0, not_tried: { model_guard: 9 } })).says).toBe('nothing');
    expect(proves(answer({ tried: 0, stopped: 'time' })).says).toBe('nothing');
    expect(proves(answer({ tried: 0, traces_not_read: { not_kept: 2 } })).says).toBe('nothing');
    expect(proves(answer({ tried: 0, not_reached: 3 })).says).toBe('nothing');
    expect(proves(answer({ tried: 0, looked: 0, in_range: 0 })).says).toBe('empty');
    expect(proves(answer({ tried: 0, not_applied: 9 })).says).toBe('empty');
  });

  test('what would happen is counted, also in a way that is not known here', () => {
    expect(proves(answer({ would: { refuse: 2, mask: 3, flag: 0, change: 0 } }))).toMatchObject({
      says: 'some',
      hits: 5,
    });
    const newer = { refuse: 0, mask: 0, flag: 0, change: 0, delay: 4 };
    expect(proves(answer({ would: newer }))).toMatchObject({ says: 'some', hits: 4 });
  });
});

describe('when to try again', () => {
  const now = Date.parse('2026-12-24T10:00:00.400Z');
  const limited = (details?: unknown) => new ApiError(429, 'rate_limited', '', 'rqs_1', details);

  test('is the whole second after the wait', () => {
    expect(retryAt(limited({ retry_after: 20 }), now)?.toISOString()).toBe(
      '2026-12-24T10:00:21.000Z',
    );
  });
  test.each([undefined, {}, { retry_after: 'soon' }, { retry_after: -1 }, { retry_after: null }])(
    'is not made up from %j',
    (details) => {
      expect(retryAt(limited(details), now)).toBeUndefined();
    },
  );
});
