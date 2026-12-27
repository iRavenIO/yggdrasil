// @vitest-environment jsdom
// One ceiling and the list of ceilings against a fake Huginn.
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import type { Ceiling, Cell } from '../../api/hooks/huginn';
import { at, heimdall } from '../../test/fake';
import { accessible, around, json, show } from '../../test/render';
import { paceOf } from './pace';

const { server, log } = heimdall();
let sent: { method: string; path: string; body: string }[] = [];
server.events.on('request:start', ({ request }) => {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/huginn/')) return;
  const entry = { method: request.method, path: url.pathname, body: '' };
  sent.push(entry);
  void request
    .clone()
    .text()
    .then((body) => (entry.body = body));
});

const HOUR = 3_600_000;
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();
const ceiling = (id: string, over: Partial<Ceiling> = {}): Ceiling => ({
  id,
  subject_kind: 'group',
  subject_id: 'grp_1',
  window: 'day',
  limit_credits: 40_000_000,
  warn_percent: 80,
  enabled: true,
  version: 4,
  raised_credits: null,
  raised_until: null,
  ...over,
});
const cell = (id: string, settled: number, over: Partial<Cell> = {}): Cell => ({
  ceiling: id,
  window: 'day',
  start: '2026-12-23',
  starts_at: iso(-12 * HOUR),
  resets_at: iso(12 * HOUR),
  raised_until: null,
  settled,
  held: 0,
  limit_credits: 40_000_000,
  ...over,
});

const spending = (one: Ceiling, over: object = {}) => ({
  ceiling: one,
  starts_at: iso(-12 * HOUR),
  resets_at: iso(12 * HOUR),
  spending: {
    credits: 39_700_000,
    refused: 39,
    by_user: { top: [{ id: 'usr_2', credits: 8_000_000 }], other_credits: 500_000 },
    by_key: { top: [{ id: 'key_1', credits: 31_000_000 }], other_credits: 0 },
    by_name: { top: [{ id: 'support-reply', credits: 39_000_000 }], other_credits: 700_000 },
  },
  ...over,
});

function serve(
  ceilings: Ceiling[],
  cells: Cell[],
  { answer, calls = 100 }: { answer?: object; calls?: number } = {},
) {
  server.use(
    ...around(),
    http.get(at('/huginn/v1/ceilings'), () => json({ ceilings })),
    http.get(at('/huginn/v1/ceilings/state'), () => json({ cells })),
    http.get(at('/huginn/v1/ceilings/:id/spending'), () => json(answer ?? spending(ceilings[0]!))),
    http.get(at('/huginn/v1/usage'), () =>
      json({ rows: [], totals: { calls }, behind_seconds: 0 }),
    ),
    http.get(at('/huginn/v1/limits'), () => json({ limits: [] })),
    http.get(at('/heimdall/v1/groups'), () => json({ groups: [{ id: 'grp_1', name: 'Support' }] })),
    http.post(at('/huginn/v1/ceilings/:id/raise'), () => json({ ...ceilings[0], version: 5 })),
    http.delete(at('/huginn/v1/ceilings/:id/raise'), () => json({ ...ceilings[0], version: 6 })),
  );
}

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => (sent = []));
afterEach(() => {
  server.resetHandlers();
  sessionStorage.clear();
});
afterAll(() => server.close());

describe('the pace of a ceiling', () => {
  const now = Date.parse('2026-12-23T12:00:00Z');
  const base = {
    starts_at: '2026-12-23T00:00:00Z',
    resets_at: '2026-12-24T00:00:00Z',
    settled: 30_000_000,
    held: 0,
    limit_credits: 40_000_000,
  };
  test('at this rate it is full at a time of this window', () => {
    expect(paceOf(base, 100, now)).toBe(Date.parse('2026-12-23T16:00:00Z'));
  });
  test.each([
    ['too little of the window has passed', base, 100, Date.parse('2026-12-23T02:00:00Z')],
    ['too few calls', base, 19, now],
    ['nothing is spent', { ...base, settled: 0 }, 100, now],
    ['it is full', { ...base, settled: 40_000_000 }, 100, now],
    ['it would last the window', { ...base, settled: 10_000_000 }, 100, now],
  ])('nothing is said when %s', (_, of, calls, when) => {
    expect(paceOf(of, calls, when)).toBeUndefined();
  });
});

describe('the list of ceilings', () => {
  test('the full one comes first, then the near one, with names and a raise that holds', async () => {
    serve(
      [
        ceiling('cei_1', { subject_kind: 'installation', subject_id: '' }),
        ceiling('cei_2', { window: 'week' }),
        ceiling('cei_3', { raised_credits: 60_000_000, raised_until: iso(HOUR) }),
      ],
      [
        cell('cei_1', 1_000_000),
        cell('cei_2', 40_000_000),
        cell('cei_3', 50_000_000, { limit_credits: 60_000_000 }),
      ],
    );
    await show(log, '/ceilings', 'admin');
    const table = await screen.findByRole('table', { name: 'Ceilings' });
    await within(table).findByText(/\$60\.00 until .*, then \$40\.00/);
    await waitFor(() => {
      const rows = within(table).getAllByRole('row').slice(1);
      expect(rows[0]!.textContent).toContain('Week');
      expect(rows[1]!.textContent).toContain('$60.00');
      expect(rows[2]!.textContent).toContain('Installation');
    });
  });
});

describe('one ceiling', () => {
  test('a full one says so, who filled it, and offers to raise it first', async () => {
    serve([ceiling('cei_1')], [cell('cei_1', 39_700_000, { held: 300_000 })]);
    const { user } = await show(log, '/ceilings/cei_1', 'admin');
    expect(await screen.findByText(/^Group Support is full until /)).toBeTruthy();
    expect(await screen.findByText('39 calls were refused.')).toBeTruthy();
    const filled = await screen.findByRole('region', { name: 'Who filled it' });
    expect(
      within(filled).getByRole('link', { name: 'support-reply' }).getAttribute('href'),
    ).toContain('/console/traces?name=support-reply&from=');
    expect(within(filled).getByRole('link', { name: /usr_2/ }).getAttribute('href')).toContain(
      '/console/traces?user=usr_2&from=',
    );
    expect(within(filled).getByRole('link', { name: /key_1/ }).getAttribute('href')).toContain(
      '/console/usage?tab=calls&key=key_1&from=',
    );
    expect(within(filled).getByText('$0.70')).toBeTruthy();
    await accessible();

    await user.type(screen.getByLabelText('New limit'), '60');
    expect(screen.getByRole('radio', { name: /^Until / })).toBeTruthy();
    expect(screen.getByText('$20.00 would be left.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Review and save' }));
    await user.click(await screen.findByRole('button', { name: /^Raise to \$60\.00/ }));
    await waitFor(() => expect(sent.some((one) => one.method === 'POST')).toBe(true));
    const post = sent.find((one) => one.method === 'POST')!;
    await waitFor(() => expect(post.body).not.toBe(''));
    expect(JSON.parse(post.body)).toMatchObject({ version: 4, raised_credits: 60_000_000 });
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(sent.some((one) => one.method === 'DELETE')).toBe(true));
  });

  test('a raise that holds is said and can be ended early', async () => {
    const raised = ceiling('cei_1', { raised_credits: 60_000_000, raised_until: iso(HOUR) });
    serve([raised], [cell('cei_1', 1_000_000, { limit_credits: 60_000_000 })]);
    const { user } = await show(log, '/ceilings/cei_1', 'admin');
    await user.click(await screen.findByRole('button', { name: 'End the raise now' }));
    await waitFor(() => expect(sent.some((one) => one.method === 'DELETE')).toBe(true));
  });

  test('near its limit it says at about when it is full', async () => {
    serve([ceiling('cei_1')], [cell('cei_1', 34_000_000)], {
      answer: spending(ceiling('cei_1'), {
        spending: { credits: 34_000_000, refused: 0, by_name: { top: [], other_credits: 0 } },
      }),
    });
    await show(log, '/ceilings/cei_1', 'admin');
    expect(await screen.findByText(/^Group Support is near its limit/)).toBeTruthy();
    expect(await screen.findByText(/^At the present rate it is full at about /)).toBeTruthy();
  });

  test('spending that cannot be had is said, and the rest of the page stands', async () => {
    serve([ceiling('cei_1')], [cell('cei_1', 1_000_000)], {
      answer: spending(ceiling('cei_1'), { spending: null, unavailable: 'trace_store' }),
      calls: 0,
    });
    await show(log, '/ceilings/cei_1', 'admin');
    expect(await screen.findByText(/cannot be shown: the trace store/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Raise for a time' })).toBeTruthy();
    expect(screen.getByLabelText('Limit')).toBeTruthy();
  });

  test('a reader sees the ceiling and no way to change it', async () => {
    serve([ceiling('cei_1')], [cell('cei_1', 40_000_000)]);
    await show(log, '/ceilings/cei_1', 'reader');
    expect(await screen.findByText(/is full until /)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /[Rr]aise|Change the limit|Review/ })).toBeNull();
    expect(screen.queryByLabelText('Limit')).toBeNull();
  });

  const limit = async (value: string) => {
    const field = await screen.findByLabelText('Limit');
    fireEvent.change(field, { target: { value } });
    fireEvent.blur(field);
  };

  test('switched off it holds no call, and nothing is said to be refused', async () => {
    serve([ceiling('cei_1', { enabled: false })], [cell('cei_1', 30_000_000)]);
    await show(log, '/ceilings/cei_1', 'admin');
    await limit('10');
    expect(screen.getAllByText(/^Switched off, so no call/)).not.toEqual([]);
    expect(screen.queryByText(/New calls will be refused/)).toBeNull();
  });

  test('a raise below what is used says that calls stay refused', async () => {
    serve([ceiling('cei_1')], [cell('cei_1', 70_000_000)]);
    const { user } = await show(log, '/ceilings/cei_1', 'admin');
    await user.type(await screen.findByLabelText('New limit'), '60');
    screen.getByText(
      'This is not more than what is already used. New calls would still be refused.',
    );
    expect(screen.queryByText(/would be left/)).toBeNull();
  });

  test('a new limit while a raise holds says when it applies', async () => {
    const raised = ceiling('cei_1', { raised_credits: 60_000_000, raised_until: iso(HOUR) });
    serve([raised], [cell('cei_1', 1_000_000, { limit_credits: 60_000_000 })]);
    await show(log, '/ceilings/cei_1', 'admin');
    await limit('50');
    screen.getByText(/^A raise holds until .*\. The limit you set here applies after it\.$/);
    await limit('60');
    screen.getByText(/Saving ends the raise at once, and Undo does not bring it back\./);
  });
});
