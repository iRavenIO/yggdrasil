// @vitest-environment jsdom
// The lists of traces and sessions against a fake Saga.
import { onlineManager } from '@tanstack/react-query';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import type { Session, Trace, View } from '../../api/hooks/saga';
import { i18n } from '../../i18n';
import { navigation } from '../../shell/nav';
import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, json, show } from '../../test/render';
import { daysOf, instantsOf, readFilter, writeFilter } from './filter';

const { server, log } = heimdall();
let sent: { method: string; path: string; query: string; body: string }[] = [];
server.events.on('request:start', ({ request }) => {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/saga/')) return;
  const entry = { method: request.method, path: url.pathname, query: url.search, body: '' };
  sent.push(entry);
  void request
    .clone()
    .text()
    .then((body) => (entry.body = body));
});
const asked = (path: string) =>
  sent.filter((one) => one.path === path).map((one) => new URLSearchParams(one.query));

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  server.use(...around());
  sent = [];
});
afterEach(() => {
  vi.useRealTimers();
  server.resetHandlers();
  window.sessionStorage.clear();
  window.localStorage.clear();
});
afterAll(() => server.close());

const bad = '<img src=x onerror=alert(1)>';
const trace = (id: string, over: Partial<Trace> = {}): Trace => ({
  trace: id,
  first_at: '2026-12-01T10:00:00Z',
  last_at: '2026-12-01T10:00:01Z',
  root_name: `name of ${id}`,
  root_kind: 'agent',
  user: 'usr_1',
  session: 'ses_1',
  spans: 2,
  calls: 1,
  errors: 0,
  ms: 12,
  input_token: 1,
  output_token: 2,
  credits: 100,
  names: [],
  models: ['demo-1'],
  tags: {},
  scores: [{ name: 'quality', value: 1 }],
  call: null,
  ...over,
});
const call = (over: Partial<NonNullable<Trace['call']>> = {}): NonNullable<Trace['call']> => ({
  source: 'huginn',
  code: '',
  rule: '',
  cached: false,
  tries: 1,
  guards: [],
  held_credits: 0,
  stands_for: 0,
  ...over,
});
const session: Session = {
  session: 'ses_1',
  user: 'usr_1',
  first_at: '2026-12-01T10:00:00Z',
  last_at: '2026-12-01T11:00:00Z',
  traces: 2,
  credits: 200,
};
const view = (id: string, over: Partial<View> = {}): View => ({
  id,
  name: `view ${id}`,
  page: 'traces',
  filter: {},
  shared: false,
  owner: 'usr_1',
  ...over,
});

const routes = (views: View[] = [], traces: Trace[] = [trace('tr1')]) => [
  http.get(at('/saga/v1/traces'), () => json({ traces, next_cursor: null })),
  http.get(at('/saga/v1/views'), () => json({ views, next_cursor: null })),
  http.get(at('/saga/v1/trace-counts'), () =>
    json({ all: 642, failed: 3, refused: 41, slow: 118 }),
  ),
];

async function open(path: string, role = 'admin') {
  const shown = await show(log, path, role);
  await screen.findByRole('heading', { level: 1 });
  // The fields of the filters are behind their button.
  const filter = screen.queryByRole('button', { name: 'Filters' });
  if (filter) await shown.user.click(filter);
  return shown;
}
/** The days are behind a chip of their own; what else is open closes. */
const openDays = async (user: Awaited<ReturnType<typeof open>>['user']) => {
  const chip = document.querySelector('[data-range]')!;
  await user.click(chip);
  // The first press may only have closed the other fields.
  if (chip.getAttribute('aria-expanded') !== 'true') await user.click(chip);
};

const full =
  'from=2026-12-01T00%3A00%3A00Z&to=2026-12-02T00%3A00%3A00Z&user=usr_1&session=ses_1&name=a&name=b' +
  '&model=m&provider=p&status=error&kind=tool&min_credits=1&max_credits=9&min_ms=2&max_ms=8' +
  '&tag.env=prod&score.quality.below=0.5';

describe('the filter in the address', () => {
  test('every filter of a list is sent, and a reload gives the same list', async () => {
    server.use(...routes());
    await open(`/traces?${full}`);
    await screen.findByText('name of tr1');
    const query = asked('/saga/v1/traces')[0]!;
    query.delete('limit');
    expect([...query].sort()).toEqual([...new URLSearchParams(full)].sort());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByLabelText('Session id')).toHaveProperty('value', 'ses_1');
    await accessible();
    // One main button in a view at most.
    expect(document.querySelectorAll('main .bg-primary').length).toBeLessThanOrEqual(1);
  });

  test('a change of the bar is written to the address', async () => {
    server.use(...routes());
    const { user } = await open('/traces');
    await user.type(screen.getByLabelText('User id'), 'usr_9{Enter}');
    await waitFor(() => expect(window.location.search).toBe('?user=usr_9'));
    await waitFor(() => expect(asked('/saga/v1/traces').at(-1)!.get('user')).toBe('usr_9'));
    await user.type(screen.getByLabelText('Score name'), 'quality{Enter}');
    await waitFor(() => expect(window.location.search).toContain('score.quality.='));
    // Half a score is told, and not sent.
    expect(screen.getByRole('alert').textContent).toContain('score.quality.');
  });

  test('what is wrong in the address is shown as wrong and not sent', async () => {
    server.use(...routes());
    await open(
      '/traces?status=maybe&from=yesterday&min_ms=-1&tag.BAD=1&score.x.below=&q=secret&typo=1&user=usr_1',
    );
    await screen.findByText('name of tr1');
    const query = asked('/saga/v1/traces')[0]!;
    expect([...query.keys()].sort()).toEqual(['limit', 'user']);
    const words = screen.getByRole('alert').textContent!;
    for (const name of ['status', 'from', 'min_ms', 'tag.BAD', 'score.x.below', 'q', 'typo']) {
      expect(words).toContain(name);
    }
  });

  test('the bounds of each field', () => {
    const wrong = (text: string) => readFilter(new URLSearchParams(text)).wrong;
    for (const text of [
      `user=${'x'.repeat(257)}`,
      'user=a&user=b',
      `${'name=a&'.repeat(101)}`,
      'max_credits=1.5',
      'max_ms=99999999999999999999',
      'from=2026-01-02T00:00:00Z&to=2026-01-01T00:00:00Z',
      'from=1969-01-01T00:00:00Z',
      Array.from({ length: 17 }, (_, i) => `tag.t${i}=1`).join('&'),
      'score.a.above=1&score.b.above=1',
      'score.a.near=1',
      'score.a.above=NaN',
    ]) {
      expect(wrong(text), text).not.toEqual([]);
    }
    expect(readFilter(new URLSearchParams('from=2026-01-01T00:00:00Z'), true).wrong).toEqual([
      'from',
    ]);
  });

  test('days of the picker are instants of this time zone and back', () => {
    const days = { from: '2026-03-28', to: '2026-03-30' };
    const { from, to } = instantsOf(days);
    expect(new Date(from).getDate()).toBe(28);
    expect(new Date(to).getDate()).toBe(31);
    expect(daysOf(from, to)).toEqual(days);
    expect(daysOf('nonsense', to)).toBeNull();
  });

  test('typed days are sent as the instants of this zone, and the instants stay if only passed', async () => {
    server.use(...routes());
    const { user } = await open('/traces?from=2026-12-01T10:00:00Z&to=2026-12-02T11:00:00Z');
    const box = (name: string) => screen.getByRole('textbox', { name: `Days ${name}` });
    await openDays(user);
    await user.click(box('End'));
    await user.click(screen.getByRole('button', { name: 'Filters' }));
    await openDays(user);
    expect(window.location.search).toContain('from=2026-12-01T10:00:00Z');
    await user.clear(box('Start'));
    await user.type(box('Start'), '2026-03-28');
    await user.clear(box('End'));
    await user.type(box('End'), '2026-03-30{Enter}');
    const { from, to } = instantsOf({ from: '2026-03-28', to: '2026-03-30' });
    await waitFor(() => {
      const last = asked('/saga/v1/traces').at(-1)!;
      expect([last.get('from'), last.get('to')]).toEqual([from, to]);
    });
  });

  test('a page left open past midnight takes the new day', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 23, 59, 50) });
    server.use(...routes());
    const { user } = await open('/traces');
    await openDays(user);
    vi.setSystemTime(new Date(2026, 11, 23, 0, 0, 5));
    await user.type(screen.getByRole('textbox', { name: 'Days Start' }), '2026-12-23');
    await user.type(screen.getByRole('textbox', { name: 'Days End' }), '2026-12-23{Enter}');
    const { from } = instantsOf({ from: '2026-12-23', to: '2026-12-23' });
    await waitFor(() => expect(asked('/saga/v1/traces').at(-1)!.get('from')).toBe(from));
  });

  test('a day of the year 26 or of the last century is not asked for', async () => {
    server.use(...routes());
    const { user } = await open('/traces');
    await openDays(user);
    const from = screen.getByRole('textbox', { name: 'Days Start' });
    await user.type(from, '0026-03-01{Enter}');
    await screen.findByText(/^There is no such day/);
    await user.clear(from);
    await user.type(from, '1999-12-31{Enter}');
    await screen.findByText(/^The first possible day is /);
    expect(window.location.search).toBe('');
  });

  test.each(['/traces', '/sessions'])('%s: days too many for the service', async (path) => {
    server.use(
      http.get(at(`/saga/v1${path}`), () => failure(400, 'invalid_request', { field: 'from' })),
      ...routes(),
    );
    await open(`${path}?from=2020-01-01T00:00:00Z&to=2026-12-02T00:00:00Z`);
    await screen.findByText('More days than are kept. Choose fewer days.');
  });

  test('a saved filter of another person gives only fields that exist', () => {
    const out = writeFilter({
      user: 'u',
      q: 'words',
      evil: '1',
      name: ['a', { x: 1 }],
      status: { toString: 'x' },
      tags: { env: 'prod' },
      score: { name: 'n', op: 'above', value: 2 },
    });
    expect(out.toString()).toBe('user=u&name=a&tag.env=prod&score.n.above=2');
    expect(writeFilter(null).toString()).toBe('');
  });
});

describe('the list', () => {
  test('pages by cursor', async () => {
    server.use(
      http.get(at('/saga/v1/views'), () => json({ views: [], next_cursor: null })),
      http.get(at('/saga/v1/traces'), ({ request }) =>
        new URL(request.url).searchParams.get('cursor')
          ? json({ traces: [trace('tr2')], next_cursor: null })
          : json({ traces: [trace('tr1')], next_cursor: 'c1' }),
      ),
    );
    const { user } = await open('/traces?status=ok');
    await screen.findByText('name of tr1');
    const more = screen.queryByRole('button', { name: 'Load more' });
    // Reaching the end may have asked already.
    if (more) await user.click(more);
    await screen.findByText('name of tr2');
    const last = asked('/saga/v1/traces').at(-1)!;
    expect([last.get('cursor'), last.get('status')]).toEqual(['c1', 'ok']);
  });

  test('a row opens its trace, and an id that names another route is no link', async () => {
    server.use(
      ...routes([], [trace('tr1', { root_name: bad }), trace('..', { root_name: 'odd' })]),
      http.get(at('/saga/v1/traces/tr1'), () => failure(404, 'trace_not_found')),
    );
    const { user } = await open('/traces');
    await screen.findByText(bad);
    expect(document.querySelector('img')).toBeNull();
    expect(screen.queryByRole('link', { name: 'odd' })).toBeNull();
    await user.click(screen.getByText('odd'));
    expect(window.location.pathname).toBe('/console/traces');
    await user.click(screen.getByRole('link', { name: bad }));
    await screen.findByText('trace_not_found');
    expect(window.location.pathname).toBe('/console/traces/tr1');
  });

  test('a list with nothing says why, and has the one way on', async () => {
    server.use(...routes([], []));
    const { user } = await open('/traces?name=nobody');
    await screen.findByText('No call matches these filters');
    await user.click(screen.getByRole('button', { name: 'Show every call' }));
    await screen.findByText('No call in the last 24 hours');
    await user.click(screen.getByRole('button', { name: 'Show the last 7 days' }));
    await screen.findByText('No call in these days');
    expect(screen.getByRole('link', { name: 'Make a call' })).toBeTruthy();
  });

  test('loading, empty and an error with its code', async () => {
    server.use(...routes([], []));
    await open('/traces');
    expect(await screen.findByText('No call in the last 24 hours')).toBeTruthy();
    server.use(http.get(at('/saga/v1/traces'), () => failure(500, 'internal')));
    fireEvent.change(screen.getByLabelText('User id'), { target: { value: 'u' } });
    fireEvent.blur(screen.getByLabelText('User id'));
    expect(await screen.findByText('rqs_9')).toBeTruthy();
    await accessible();
    // One main button in a view at most.
    expect(document.querySelectorAll('main .bg-primary').length).toBeLessThanOrEqual(1);
  });

  test.each(['owner', 'developer', 'reader'])('is shown to the role %s', async (role) => {
    server.use(...routes());
    await open('/traces', role);
    expect(await screen.findByText('name of tr1')).toBeTruthy();
    for (const entry of ['Live', 'Calls', 'Sessions']) {
      expect(screen.getByRole('link', { name: entry })).toBeTruthy();
    }
    for (const entry of ['Scores', 'Review']) {
      expect(screen.queryByRole('link', { name: entry })).toBeNull();
    }
  });

  test('the entries are not shown without saga.traces.read', () => {
    const paths = navigation((permission) => permission !== 'saga.traces.read').flatMap((section) =>
      section.places.flatMap((place) => place.tabs.map((tab) => tab.path)),
    );
    expect(paths).not.toContain('/live');
    expect(paths).not.toContain('/traces');
    expect(paths).not.toContain('/sessions');
  });
});

describe('saved views', () => {
  const theirs = view('viw_2', {
    name: bad,
    shared: true,
    owner: 'usr_2',
    filter: { user: 'usr_7', status: 'error' },
    q_left_out: true,
  });

  test('a view restores its filter, and a search that was left out is told', async () => {
    server.use(...routes([theirs, view('viw_3', { page: 'other', name: 'elsewhere' })]));
    const { user } = await open('/traces?kind=tool', 'reader');
    await user.click(screen.getByRole('button', { name: 'Saved views' }));
    expect(screen.queryByText('elsewhere')).toBeNull();
    expect(document.querySelector('img')).toBeNull();
    // Only the owner deletes.
    expect(screen.queryByRole('button', { name: /Delete the view/ })).toBeNull();
    await user.click(await screen.findByRole('button', { name: bad }));
    await waitFor(() => expect(window.location.search).toBe('?user=usr_7&status=error'));
    await waitFor(() => expect(asked('/saga/v1/traces').at(-1)!.get('user')).toBe('usr_7'));
    expect(screen.getByText(/You may not see them/)).toBeTruthy();
  });

  test('saves the filter that is sent, and deletes a view of the member', async () => {
    server.use(
      ...routes([view('viw_1')]),
      http.post(at('/saga/v1/views'), () => HttpResponse.json(view('viw_4'), { status: 201 })),
      http.delete(at('/saga/v1/views/viw_1'), () => new HttpResponse(null, { status: 204 })),
    );
    const { user } = await open('/traces?status=ok&min_ms=5&name=a&q=words');
    await user.click(screen.getByRole('button', { name: 'Saved views' }));
    await user.type(screen.getByLabelText('Name of this view'), 'mine');
    await user.click(screen.getByRole('checkbox', { name: /Share with everyone/ }));
    await user.click(screen.getByRole('button', { name: 'Save view' }));
    await waitFor(() => expect(sent.some((one) => one.method === 'POST' && one.body)).toBe(true));
    expect(JSON.parse(sent.find((one) => one.method === 'POST')!.body)).toEqual({
      name: 'mine',
      shared: true,
      page: 'traces',
      filter: { status: 'ok', min_ms: 5, name: ['a'] },
    });
    await user.click(screen.getByRole('button', { name: 'Delete the view view viw_1' }));
    await user.type(screen.getByRole('textbox'), 'view viw_1');
    await user.click(screen.getByRole('button', { name: 'Delete view' }));
    await waitFor(() =>
      expect(sent.map((one) => `${one.method} ${one.path}`)).toContain(
        'DELETE /saga/v1/views/viw_1',
      ),
    );
  });
});

describe('sessions', () => {
  test('the list takes the filter and links to a session', async () => {
    server.use(
      http.get(at('/saga/v1/sessions'), () => json({ sessions: [session], next_cursor: null })),
    );
    await open('/sessions?user=usr_1&status=bad');
    const link = await screen.findByRole('link', { name: 'ses_1' });
    expect(link.getAttribute('href')).toBe('/console/sessions/ses_1');
    expect(asked('/saga/v1/sessions')[0]!.get('user')).toBe('usr_1');
    expect(screen.getByRole('alert').textContent).toContain('status');
    await accessible();
    // One main button in a view at most.
    expect(document.querySelectorAll('main .bg-primary').length).toBeLessThanOrEqual(1);
  });

  test('one session lists its traces oldest first and says when it is cut', async () => {
    server.use(
      http.get(at('/saga/v1/sessions/ses_1'), () =>
        json({
          session,
          traces: [trace('later', { first_at: '2026-12-01T11:00:00Z' }), trace('earlier')],
          truncated: true,
        }),
      ),
    );
    await open('/sessions/ses_1');
    await screen.findByText('name of later');
    const names = within(screen.getByRole('table'))
      .getAllByRole('link')
      .map((link) => link.textContent);
    expect(names).toEqual(['name of earlier', 'name of later']);
    expect(screen.getByRole('note').textContent).toContain('more traces than are shown');
    await accessible();
    // One main button in a view at most.
    expect(document.querySelectorAll('main .bg-primary').length).toBeLessThanOrEqual(1);
  });

  test('an id that would name another route asks nothing', async () => {
    await open('/sessions/a%2Fb');
    await screen.findByText('There is no such page');
    expect(sent).toEqual([]);
  });
});

describe('found by looking again', () => {
  test('the note of a saved view goes when the filter is no longer that of the view', async () => {
    const theirs = view('viw_2', { shared: true, filter: { user: 'u' }, q_left_out: true });
    server.use(...routes([theirs]));
    const { user } = await open('/traces', 'reader');
    await user.click(screen.getByRole('button', { name: 'Saved views' }));
    await user.click(await screen.findByRole('button', { name: 'view viw_2' }));
    expect(await screen.findByText(/You may not see them/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Filters' }));
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.queryByText(/You may not see them/)).toBeNull();
  });

  test('a tag without "=" is shown as it was typed, and a name given twice once', async () => {
    server.use(...routes());
    const { user } = await open('/traces?name=a&name=a&model=m');
    await user.type(screen.getByLabelText('Tags (name=value)'), 'env{Enter}');
    expect(await screen.findByRole('button', { name: 'Remove env' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Remove a' })).toHaveLength(1);
  });

  test('an address with very many values does not draw them all', async () => {
    server.use(...routes());
    await open(`/traces?${Array.from({ length: 2000 }, (_, i) => `name=n${i}`).join('&')}`);
    expect(screen.getAllByRole('button', { name: /^Remove n/ })).toHaveLength(101);
  });

  test('the words of the filters come from the translations, each list its own', async () => {
    // A copy: what is added is written into the bundle itself.
    const before = structuredClone(i18n.getResourceBundle('en', 'translation') as object);
    const marked = {
      common: { controls: { remove: 'Weg', startDay: 'Tage' } },
      page: { traces: { none: { model: 'Kein Modell' } } },
    };
    i18n.addResourceBundle('en', 'translation', marked, true, true);
    try {
      server.use(...routes());
      const { user } = await open('/traces?user=u&name=a');
      expect(screen.getByText('Kein Modell')).toBeTruthy();
      expect(screen.getByText('No providers')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Weg a' })).toBeTruthy();
      await openDays(user);
      expect(screen.getByRole('textbox', { name: /Tage/ })).toBeTruthy();
    } finally {
      i18n.removeResourceBundle('en', 'translation');
      i18n.addResourceBundle('en', 'translation', before);
    }
  });

  test('the cost and the time of a row are isolated, and the page turns its tabs', async () => {
    server.use(...routes());
    await open('/traces');
    await screen.findByText('name of tr1');
    for (const text of ['<0.1 s', '$0.0001']) {
      // Under the name on a phone and in its own column.
      for (const found of screen.getAllByText(text)) expect(found.closest('bdi')).not.toBeNull();
    }
  });
});

test('a refused save is no longer told after a delete that worked', async () => {
  const mine = view('viw_1');
  server.use(
    http.post(at('/saga/v1/views'), () =>
      HttpResponse.json(
        { error: { code: 'conflict', message: 'no', request_id: 'r' } },
        { status: 409 },
      ),
    ),
    http.delete(at('/saga/v1/views/viw_1'), () => new HttpResponse(null, { status: 204 })),
    ...routes([mine]),
  );
  const { user } = await open('/traces');
  await user.click(screen.getByRole('button', { name: 'Saved views' }));
  await user.type(await screen.findByLabelText('Name of this view'), 'x');
  await user.click(screen.getByRole('button', { name: 'Save view' }));
  expect(await screen.findByRole('alert')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Delete the view view viw_1' }));
  const name = 'Delete the view view viw_1';
  const dialog = within(await screen.findByRole('dialog', { name }));
  await user.type(dialog.getByRole('textbox'), 'view viw_1');
  await user.click(dialog.getByRole('button', { name: /Delete/ }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name })).toBeNull());
  await user.click(screen.getByRole('button', { name: 'Saved views' }));
  expect(screen.queryByRole('alert')).toBeNull();
});

describe('the line of tools', () => {
  test('ready views are addresses, a filter is a mark that removes it, one field takes an id', async () => {
    const { user } = await open('/traces');
    const ready = screen.getByRole('navigation', { name: 'Ready views' });
    await user.click(within(ready).getByRole('link', { name: /^Failed/ }));
    await waitFor(() => expect(window.location.search).toBe('?status=failed'));
    await user.type(
      screen.getByLabelText('Name of a call, or a user or session id'),
      'usr_9{Enter}',
    );
    await waitFor(() => expect(asked('/saga/v1/traces').at(-1)!.get('user')).toBe('usr_9'));
    await user.click(screen.getByRole('button', { name: 'Remove the filter Status: Failed' }));
    await waitFor(() => expect(window.location.search).toBe('?user=usr_9'));
  });
});

describe('what the trace store gives of a call', () => {
  test('a row shows the path of its call, and a refused one how many calls it stands for', async () => {
    server.use(
      ...routes(
        [],
        [
          trace('tr1', {
            call: call({ guards: [{ stage: 'input', action: 'mask', verdict: '' }] }),
          }),
          trace('tr2', {
            errors: 1,
            call: call({ code: 'ceiling_reached', tries: 0, stands_for: 240 }),
          }),
          trace('tr3'),
        ],
      ),
    );
    // The path is one of the columns that are chosen.
    window.localStorage.setItem('odin.traces.columns', '[]');
    await open('/traces');
    await screen.findByText('name of tr1');
    const paths = screen.getAllByRole('img', { name: /^Path of the call\./ });
    const said = paths.map((one) => one.getAttribute('aria-label'));
    expect(said.some((one) => one!.includes('Guard on the question: Changed something.'))).toBe(
      true,
    );
    expect(said.some((one) => one!.includes('Ceiling: Stopped here.'))).toBe(true);
    expect(screen.getAllByText('240 calls').length).toBeGreaterThan(0);
  });

  test('the ready views say how many there are of the filter, and keep it', async () => {
    server.use(...routes());
    const { user } = await open('/traces?user=usr_1&status=refused');
    const ready = screen.getByRole('navigation', { name: 'Ready views' });
    await within(ready).findByRole('link', { name: 'All 642' });
    expect(
      within(ready).getByRole('link', { name: 'Refused 41' }).getAttribute('aria-current'),
    ).toBe('page');
    within(ready).getByRole('link', { name: '10 s and longer 118' });
    const counted = asked('/saga/v1/trace-counts')[0]!;
    expect([...counted.keys()]).toEqual(['user']);
    await user.click(within(ready).getByRole('link', { name: 'Failed 3' }));
    await waitFor(() => expect(window.location.search).toBe('?user=usr_1&status=failed'));
    await waitFor(() => expect(asked('/saga/v1/traces').at(-1)!.get('status')).toBe('failed'));
  });

  test('words are searched in the content, and are never in an address', async () => {
    server.use(
      ...routes(),
      http.post(at('/saga/v1/search'), () =>
        json({
          traces: [{ trace: 'tr9', hits: [{ span: 's1', side: 'output', snippet: bad }] }],
          next_cursor: null,
        }),
      ),
    );
    const { user } = await open('/traces?user=usr_1');
    await user.type(screen.getByLabelText('Words in questions and answers'), 'blue invoice{Enter}');
    const found = await screen.findByRole('list', { name: 'Calls with these words' });
    expect(within(found).getByRole('link', { name: 'tr9' })).toBeTruthy();
    expect(within(found).getByText(bad)).toBeTruthy();
    expect(within(found).getByText('Answer')).toBeTruthy();
    expect(document.querySelector('img')).toBeNull();
    const post = sent.find((one) => one.path === '/saga/v1/search')!;
    await waitFor(() => expect(post.body).not.toBe(''));
    expect(JSON.parse(post.body)).toMatchObject({ q: 'blue invoice', user: 'usr_1' });
    expect(window.location.href).not.toContain('invoice');
    expect(sent.every((one) => !one.query.includes('invoice'))).toBe(true);
    await accessible();
    // One main button in a view at most.
    expect(document.querySelectorAll('main .bg-primary').length).toBeLessThanOrEqual(1);
    await user.click(screen.getByRole('button', { name: 'Back to the list' }));
    await screen.findByText('name of tr1');
  });

  test('the words are not offered to who cannot read content', async () => {
    server.use(...routes());
    await open('/traces', 'reader');
    await screen.findByText('name of tr1');
    expect(screen.queryByLabelText('Words in questions and answers')).toBeNull();
  });
});

describe('the new frame of the list', () => {
  const visit = async (path: string, traces: Trace[] = [trace('tr1')], role = 'admin') => {
    server.use(...routes([], traces));
    const { user } = await show(log, path, role);
    await screen.findByRole('heading', { level: 1 });
    return user;
  };

  test('without a network it says so, and not that no trace matches', async () => {
    const user = await visit('/overview');
    onlineManager.setOnline(false);
    try {
      const places = within(screen.getByRole('navigation', { name: 'Main' }));
      await user.click(places.getByRole('link', { name: 'Traces' }));
      expect(await screen.findByText(/^This computer is offline/)).toBeTruthy();
      expect(screen.queryByText(/^No call/)).toBeNull();
    } finally {
      onlineManager.setOnline(true);
    }
  });

  test('one line says how many there are, of all calls and of a filter', async () => {
    await visit('/traces');
    expect(
      await screen.findByText('Every call, newest first. 642 in the last 24 hours.'),
    ).toBeTruthy();
    cleanup();
    await visit('/traces?status=refused&from=2026-12-01T00:00:00Z');
    expect(
      await screen.findByText('The calls that match, newest first. 41 in the chosen time.'),
    ).toBeTruthy();
    cleanup();
    // The service counts no such list, so no number is said.
    await visit('/traces?status=ok');
    expect(await screen.findByText('The calls that match, newest first.')).toBeTruthy();
  });

  test('"Refused only" is on or off in the address, and the rest of the filter stays', async () => {
    const user = await visit('/traces?user=usr_1');
    const chip = screen.getByRole('button', { name: 'Refused only' });
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    await user.click(chip);
    await waitFor(() => expect(window.location.search).toBe('?user=usr_1&status=refused'));
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    await user.click(chip);
    await waitFor(() => expect(window.location.search).toBe('?user=usr_1'));
  });

  test('the days stand behind one chip, which says them', async () => {
    const user = await visit('/traces');
    await user.click(screen.getByRole('button', { name: 'Last 24 hours' }));
    await user.type(screen.getByRole('textbox', { name: 'Days Start' }), '2026-12-01');
    await user.type(screen.getByRole('textbox', { name: 'Days End' }), '2026-12-02{Enter}');
    await waitFor(() => expect(window.location.search).toContain('from='));
    expect(screen.queryByRole('button', { name: 'Last 24 hours' })).toBeNull();
    expect(document.querySelector('[data-range]')!.textContent).toMatch(/1.*2.*2026/);
  });

  test('says how each call went with a sign and a word', async () => {
    await visit('/traces', [
      trace('a'),
      trace('b', { errors: 2 }),
      trace('c', { call: call({ code: 'ceiling_reached' }) }),
      trace('d', { call: call({ tries: 2 }) }),
    ]);
    await screen.findByText('name of a');
    expect(
      [...document.querySelectorAll('[data-tone]')].map((one) => [
        one.getAttribute('data-tone'),
        one.textContent,
        one.querySelectorAll('svg').length,
      ]),
    ).toEqual([
      ['success', 'Answered', 1],
      ['danger', 'Failed', 1],
      ['danger', 'Refused', 1],
      ['warning', 'Second model', 1],
    ]);
  });

  test('has the seven columns, and the others when they are chosen', async () => {
    const user = await visit('/traces');
    await screen.findByText('name of tr1');
    const heads = () => screen.getAllByRole('columnheader').map((one) => one.textContent);
    expect(heads()).toEqual(['Time', 'What for', 'Who', 'Model', 'Took', 'Cost', 'Outcome']);
    await user.click(screen.getByRole('button', { name: 'Columns' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Session' }));
    expect(heads()).toContain('Session');
    expect(window.localStorage.getItem('odin.traces.columns')).not.toContain('session');
  });
});
