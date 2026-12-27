// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import type { Ceiling, Cell, Limit, UsageCall, UsageTotals } from '../../api/hooks/huginn';
import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, json, show } from '../../test/render';
import { csv, csvCell } from './csv';
import { addDays, readDay, today, zone } from './days';

const { server, log } = heimdall();
let sent: { method: string; path: string; query: URLSearchParams; body: string }[] = [];
server.events.on('request:start', ({ request }) => {
  const url = new URL(request.url);
  const entry = { method: request.method, path: url.pathname, query: url.searchParams, body: '' };
  if (entry.path.startsWith('/huginn/')) sent.push(entry);
  void request
    .clone()
    .text()
    .then((body) => (entry.body = body));
});
const asked = (path: string) => sent.filter((one) => one.path === path);
const writes = () => sent.filter((one) => one.method !== 'GET');
const body = (index = 0): unknown => JSON.parse(writes()[index]!.body);

const totals = (over: Partial<UsageTotals> = {}): UsageTotals => ({
  calls: 0,
  credits: 0,
  guard_credits: 0,
  saved_credits: 0,
  input_token: 0,
  cached_input_token: 0,
  cache_write_token: 0,
  output_token: 0,
  reasoning_token: 0,
  image: 0,
  character: 0,
  request: 0,
  audio_second: 0,
  video_second: 0,
  refused: 0,
  ...over,
});
// The described row cannot be written as a value: beside its numbers it says that every other field
// is text. So the fixture is typed by its parts.
const row = (over: Record<string, string | number>): Record<string, string | number> => ({
  ...totals(),
  ...over,
});

const rows = [
  row({ day: '2026-03-28', model: 'fast', calls: 2, input_token: 11, credits: 1_500_000 }),
  row({ day: '2026-03-29', model: '=1+1', calls: 3, output_token: 7, credits: 250_001 }),
  row({ day: '2026-03-30', model: 'a,"b"\n<img src=x>', calls: 5, audio_second: 1.5 }),
];
// Not the sum of the rows: the page must show what the service says, and add nothing up.
const sum = totals({ calls: 999, credits: 77_000_000 });
const sums = (over: object = {}) =>
  http.get(at('/huginn/v1/usage'), () => json({ rows, totals: sum, behind_seconds: 0, ...over }));

const call: UsageCall = {
  ...totals(),
  call: 'cal_1',
  stands_for: 0,
  at: '2026-03-29T10:00:00Z',
  user: 'usr_1',
  groups: [],
  key: 'key_1',
  client: '',
  caller: '',
  name: 'chat',
  model: 'fast',
  provider: 'prv_1',
  route: 'rte_1',
  door: 'openai_chat',
  rule: '',
  policy: 'priority',
  tries: 1,
  cached: 0,
  estimated: 0,
  status: 'error',
  error_code: 'ceiling_reached',
  duration_ms: 10,
  first_byte_ms: 1,
  credits: 2_000_000,
  tags: null,
  job: '',
};

const ceiling = (id: string, over: Partial<Ceiling> = {}): Ceiling => ({
  id,
  subject_kind: 'installation',
  subject_id: '',
  window: 'month',
  limit_credits: 10_000_000,
  warn_percent: 80,
  enabled: true,
  version: 4,
  raised_credits: null,
  raised_until: null,
  ...over,
});
const ceilings = [
  ceiling('cei_1'),
  ceiling('cei_2', { subject_kind: 'user_default', window: 'day' }),
  ceiling('cei_3', { subject_kind: 'group', subject_id: 'grp_<img src=x>', enabled: false }),
];
const cell: Cell = {
  ceiling: 'cei_1',
  window: 'month',
  start: '2026-03-01',
  starts_at: new Date(Date.now() - 10 * 86_400_000).toISOString(),
  resets_at: new Date(Date.now() + 10 * 86_400_000).toISOString(),
  raised_until: null,
  settled: 6_000_000,
  held: 3_000_000,
  limit_credits: 10_000_000,
};
const limit: Limit = {
  id: 'lim_1',
  subject_kind: 'user',
  subject_id: 'usr_2',
  rpm: 60,
  tpm: null,
  concurrent: null,
  version: 2,
};

const meter = () => [
  sums(),
  http.get(at('/huginn/v1/usage/calls'), () => json({ rows: [call], next_cursor: null })),
  http.get(at('/huginn/v1/ceilings'), () => json({ ceilings })),
  http.get(at('/huginn/v1/ceilings/state'), () => json({ cells: [cell] })),
  http.get(at('/huginn/v1/limits'), () => json({ limits: [limit] })),
];

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  sent = [];
  server.use(...around(), ...meter());
});
afterEach(() => {
  server.resetHandlers();
  sessionStorage.clear();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
afterAll(() => server.close());

const open = (path: string, role = 'admin') => show(log, path, role);
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(within(screen.getByRole('dialog')).getByLabelText(label), {
    target: { value },
  });
const save = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Save' });
/** On the page of a ceiling. */
const set = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
/** The review, and its button, which names the result. */
const reviewed = async (user: Awaited<ReturnType<typeof open>>['user'], result: string) => {
  await user.click(screen.getByRole('button', { name: 'Review and save' }));
  await user.click(await screen.findByRole('button', { name: result }));
};

const RANGE = '/usage?from=2026-03-28&to=2026-03-30&group_by=day,model';
/** Opens one of the chips of the row: Days, Who, What, By. */
const openChip = (user: Awaited<ReturnType<typeof open>>['user'], name: RegExp) =>
  user.click(within(screen.getByRole('group', { name: 'Filters' })).getByRole('button', { name }));
const table = () => screen.findByRole('table', { name: 'Usage' });
const cells = (found: HTMLElement) =>
  within(found)
    .getAllByRole('row')
    .map((one) => [...one.querySelectorAll('th,td')].map((c) => c.textContent ?? ''))
    .filter((one) => one.length > 1);
const total = (name: string) => {
  const section = screen.getByRole('region', { name: 'Totals' });
  return within(section).getByText(name).nextElementSibling?.textContent;
};

/** What the Export button hands to the browser. */
async function exported(press: () => Promise<void>) {
  const files: Blob[] = [];
  URL.createObjectURL = vi.fn((blob: Blob) => {
    files.push(blob);
    return 'blob:made';
  });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  await press();
  return files[0]!.text();
}

describe('usage', () => {
  test('the sums equal the fixture rows, and the totals are those of the service', async () => {
    await open(RANGE);
    const found = cells(await table());
    expect(found[0]!.slice(0, 3)).toEqual(['Day', 'Model', 'Cost']);
    const column = (name: string) => found.slice(1).map((one) => one[found[0]!.indexOf(name)]);
    expect(column('Day')).toEqual(['Mar 28, 2026', 'Mar 29, 2026', 'Mar 30, 2026']);
    expect(column('Model')).toEqual(rows.map((one) => one.model));
    expect(column('Calls')).toEqual(['2', '3', '5']);
    expect(column('Input tokens')).toEqual(['11', '0', '0']);
    expect(column('Output tokens')).toEqual(['0', '7', '0']);
    expect(column('Audio seconds')).toEqual(['0', '0', '1.5']);
    expect(column('Cost')).toEqual(['$1.50', '$0.25', '$0.00']);
    expect(total('Calls')).toBe('999');
    expect(total('Cost')).toBe('$77.00');
    expect(document.querySelector('main img')).toBeNull();
    // The chart has its table for a screen reader.
    screen.getByRole('table', { name: 'Cost over time' });
    await accessible();
  });

  test('the numbers stand before the chart and the table, and no field before them', async () => {
    const { user } = await open(`${RANGE}&user=usr_1`);
    const main = within(screen.getByRole('main'));
    const last = await table();
    expect(main.queryByRole('textbox')).toBeNull();
    expect(main.queryByRole('checkbox')).toBeNull();
    const first = main.getByRole('region', { name: 'Totals' });
    expect(first.compareDocumentPosition(last)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    // A chip says what it holds, opens its own fields, and one button clears all of them.
    await openChip(user, /^Who: usr_1$/);
    expect(screen.getAllByRole('textbox').map((one) => (one as HTMLInputElement).value)).toEqual([
      'usr_1',
      '',
      '',
    ]);
    await user.keyboard('{Escape}');
    await user.click(main.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(window.location.search).not.toContain('user='));
    main.getByRole('button', { name: 'Who' });
    expect(document.activeElement?.getAttribute('aria-haspopup')).toBe('dialog');
  });

  test('the CSV has the values of the table, with no cell that a spreadsheet would run', async () => {
    const { user } = await open(`${RANGE}&user=usr_1`);
    const shown = cells(await table());
    const text = await exported(() =>
      user.click(screen.getByRole('button', { name: 'Export CSV' })),
    );
    // The file keeps the columns it always had, with the plain day, also where the table shows none.
    const head = [
      ...['Day', 'Model', 'Calls', 'Input tokens', 'Cached input tokens', 'Cache write tokens'],
      ...['Output tokens', 'Reasoning tokens', 'Images', 'Audio seconds', 'Video seconds'],
      ...['Characters', 'Requests', 'Cost', 'Guard cost', 'Saved'],
    ];
    const expected = shown.slice(1).map((one, index) =>
      head.map((name) => {
        const place = shown[0]!.indexOf(name);
        if (name === 'Day') return String(rows[index]!['day']);
        if (place < 0) return ['Guard cost', 'Saved'].includes(name) ? '$0.00' : '0';
        return one[place] === '=1+1' ? "'=1+1" : one[place]!;
      }),
    );
    expect(text).toBe(csv([head, ...expected]));
    expect(text).toContain("'=1+1");
    expect(text).toContain('"a,""b""\n<img src=x>"');
    expect(asked('/huginn/v1/usage').at(-1)!.query.get('user')).toBe('usr_1');
  });

  test.each(['=', '+', '-', '@', '\t', '\r', '\n'])(
    'a CSV cell that begins with %j is made harmless',
    (start) => {
      expect(csvCell(`${start}x`).replace(/^"/, '').startsWith(`'${start}x`)).toBe(true);
    },
  );

  test('quotes, commas and line ends are escaped', () => {
    expect(csv([['a,b', 'say "x"', 'two\nlines', 'plain']])).toBe(
      '"a,b","say ""x""","two\nlines",plain\r\n',
    );
  });

  test('a number above 2^53 is never shown rounded, in table, totals, CSV and chart', async () => {
    const huge = JSON.stringify({
      rows: [row({ day: '2026-03-28', model: 'fast', calls: 1, credits: 111 })],
      totals: totals({ calls: 1, credits: 111 }),
      behind_seconds: 0,
    }).replaceAll('111', '9007199254740993');
    server.use(
      http.get(at('/huginn/v1/usage'), () =>
        HttpResponse.text(huge, { headers: { 'content-type': 'application/json' } }),
      ),
    );
    const { user } = await open(RANGE);
    const shown = cells(await table());
    expect(shown[1]![shown[0]!.indexOf('Cost')]).toBe('Too large to show exactly');
    expect(total('Cost')).toBe('Too large to show exactly');
    screen.getByText('The amounts are too large to draw exactly.');
    const text = await exported(() =>
      user.click(screen.getByRole('button', { name: 'Export CSV' })),
    );
    expect(text).toContain('Too large to show exactly');
    expect(text + document.body.innerHTML).not.toMatch(/9007199254|9,007,199|\$9007/);
  });

  test.each([
    [1, 'The numbers are 1 seconds behind.', 'text-text-muted'],
    [60, 'The numbers are 60 seconds behind.', 'text-text-muted'],
    [61, 'These numbers are not complete. They are 61 seconds behind.', 'text-warning'],
    [null, 'It is not known whether these numbers are complete.', 'text-warning'],
  ])('behind by %j seconds is said', async (behind, words, style) => {
    server.use(sums({ behind_seconds: behind }));
    await open(RANGE);
    expect((await screen.findByText(words)).className).toContain(style);
  });

  test('nothing is said about being behind when it is not', async () => {
    await open(RANGE);
    await table();
    expect(screen.queryByText(/behind|complete/)).toBeNull();
  });

  test('loading, then empty; an empty answer that is behind is not said to be empty', async () => {
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    server.use(
      http.get(at('/huginn/v1/usage'), async () => {
        await held;
        return json({ rows: [], totals: totals(), behind_seconds: 0 });
      }),
    );
    const view = await open(RANGE);
    expect(screen.getAllByRole('status').length).toBeGreaterThan(0);
    release();
    await screen.findByText('No usage for these days and filters.');
    view.unmount();
    sessionStorage.clear();
    server.use(sums({ rows: [], totals: totals(), behind_seconds: null }));
    await open(RANGE);
    await screen.findByText('It is not known whether these numbers are complete.');
  });

  test('an error shows its code and request id', async () => {
    server.use(http.get(at('/huginn/v1/usage'), () => failure(503, 'store_unavailable')));
    await open(RANGE);
    await screen.findByText('store_unavailable');
    screen.getByText('rqs_9');
  });

  test.each([
    ['group_by', /Too many rows\. Choose fewer days/],
    ['from', /Choose at most 400 days/],
  ])('a question too wide in %s says what to narrow', async (field, words) => {
    server.use(http.get(at('/huginn/v1/usage'), () => failure(400, 'invalid_request', { field })));
    await open(RANGE);
    await screen.findByText(words);
  });

  test('the filters are read from the address, and what is not known is left out', async () => {
    const { user } = await open(
      '/usage?from=2026-02-30&to=2026-03-30&group_by=model,nonsense,model,user,key,door' +
        `&model=fast&nope=1&tz=Mars&user=&provider=${'x'.repeat(257)}`,
    );
    await table();
    const query = asked('/huginn/v1/usage')[0]!.query;
    expect(Object.fromEntries(query)).toEqual({
      from: '2026-03-01',
      to: '2026-03-30',
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
      group_by: 'model,user,key',
      model: 'fast',
    });
    screen.getByText(`Days and times are in the time zone ${query.get('tz')}.`);
    await openChip(user, /^By /);
    expect(screen.getByRole<HTMLButtonElement>('checkbox', { name: 'Day' }).disabled).toBe(true);
  });

  test('a choice goes into the address, and back and forward take it along', async () => {
    const { user } = await open(RANGE);
    await table();
    await openChip(user, /^By /);
    const box = () => screen.getByRole('checkbox', { name: 'Provider' });
    await user.click(box());
    await waitFor(() => expect(window.location.search).toContain('provider'));
    await waitFor(() =>
      expect(asked('/huginn/v1/usage').at(-1)!.query.get('group_by')).toBe('day,model,provider'),
    );
    window.history.back();
    await waitFor(() => expect(box().getAttribute('aria-checked')).toBe('false'));
    window.history.forward();
    await waitFor(() => expect(box().getAttribute('aria-checked')).toBe('true'));
  });

  test('a choice that changes only the question keeps the focus where it is', async () => {
    const { user } = await open(RANGE);
    await table();
    await openChip(user, /^By /);
    const box = screen.getByRole('checkbox', { name: 'Provider' });
    await user.click(box);
    await waitFor(() =>
      expect(asked('/huginn/v1/usage').at(-1)!.query.get('group_by')).toBe('day,model,provider'),
    );
    // What the navigation left for the next turn has run after this one.
    await act(() => new Promise((done) => setTimeout(done)));
    expect(document.activeElement).toBe(box);
  });

  test('days are typed: none that has not come, and no more than the service takes', async () => {
    const { user } = await open(RANGE);
    await table();
    await openChip(user, /^Days/);
    const box = (name: string) => screen.getByRole('textbox', { name: `Days ${name}` });
    const type = async (from: string, to: string) => {
      await user.clear(box('Start'));
      await user.type(box('Start'), from);
      await user.clear(box('End'));
      await user.type(box('End'), `${to}{Enter}`);
    };
    const before = window.location.search;
    const now = today(zone());
    await type('2026-03-01', addDays(now, 1));
    await screen.findByText(/^The last possible day is /);
    await type(addDays(now, -400), now);
    await screen.findByText('Choose at most 400 days.');
    await type('2026-02-30', '2026-03-05');
    await screen.findByText(/^There is no such day\. Write it like /);
    expect(window.location.search).toBe(before);
    await type(addDays(now, -399), now);
    await waitFor(() =>
      expect(new URLSearchParams(window.location.search).get('from')).toBe(addDays(now, -399)),
    );
    await waitFor(() => expect(asked('/huginn/v1/usage').at(-1)!.query.get('to')).toBe(now));
  });

  test('a page left open past midnight takes the new day', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 23, 59, 50) });
    const { user } = await open('/usage?from=2026-12-01&to=2026-12-22');
    await table();
    vi.setSystemTime(new Date(2026, 11, 23, 0, 0, 5));
    await openChip(user, /^Days/);
    const end = screen.getByRole('textbox', { name: 'Days End' });
    await user.clear(end);
    await user.type(end, '2026-12-23{Enter}');
    await waitFor(() => expect(window.location.search).toContain('to=2026-12-23'));
  });

  test('a day before the first year that the page reads is refused', async () => {
    const { user } = await open(RANGE);
    await table();
    await openChip(user, /^Days/);
    const start = screen.getByRole('textbox', { name: 'Days Start' });
    await user.clear(start);
    await user.type(start, '1999-12-31{Enter}');
    await screen.findByText(/^The first possible day is /);
  });

  test('a range around the change of the clock is sent and shown as its days', async () => {
    const real = Intl.DateTimeFormat.prototype.resolvedOptions;
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(function (
      this: Intl.DateTimeFormat,
    ) {
      return { ...real.call(this), timeZone: 'Europe/Berlin' };
    });
    await open(RANGE);
    const shown = cells(await table());
    const query = asked('/huginn/v1/usage')[0]!.query;
    expect([query.get('from'), query.get('to'), query.get('tz')]).toEqual([
      '2026-03-28',
      '2026-03-30',
      'Europe/Berlin',
    ]);
    expect(shown.slice(1).map((one) => one[0])).toEqual([
      'Mar 28, 2026',
      'Mar 29, 2026',
      'Mar 30, 2026',
    ]);
    screen.getByText('Days and times are in the time zone Europe/Berlin.');
  });

  test('days are counted on the calendar of the zone', () => {
    // 29 March 2026 has 23 hours in Berlin; 25 October has 25.
    expect(today('Europe/Berlin', new Date('2026-03-28T23:30:00Z'))).toBe('2026-03-29');
    expect(today('Europe/Berlin', new Date('2026-10-25T23:30:00Z'))).toBe('2026-10-26');
    expect(today('America/New_York', new Date('2026-03-29T02:00:00Z'))).toBe('2026-03-28');
    expect(addDays('2026-03-30', -29)).toBe('2026-03-01');
    expect(addDays('2026-10-26', -1)).toBe('2026-10-25');
    expect(readDay('2026-02-29')).toBeUndefined();
    expect(readDay('2028-02-29')).toBe('2028-02-29');
  });

  test('the calls: rows, the call id without a link, and no word of completeness', async () => {
    await open('/usage?tab=calls&from=2026-03-28&to=2026-03-30&key=key_1&group_by=model');
    const found = await screen.findByRole('table', { name: 'Calls' });
    await within(found).findByText('cal_1');
    within(found).getByText('error (ceiling_reached)');
    within(found).getByText('$2.00');
    expect(within(found).queryByRole('link')).toBeNull();
    expect(screen.queryByText(/behind|complete/)).toBeNull();
    const query = asked('/huginn/v1/usage/calls')[0]!.query;
    expect(query.get('key')).toBe('key_1');
    expect(query.get('limit')).toBe('100');
    expect(query.has('group_by')).toBe(false);
  });

  test('the calls: empty, and an error with its code', async () => {
    server.use(http.get(at('/huginn/v1/usage/calls'), () => json({ rows: [], next_cursor: null })));
    const view = await open('/usage?tab=calls');
    await screen.findByText('No calls for these days and filters.');
    view.unmount();
    sessionStorage.clear();
    server.use(http.get(at('/huginn/v1/usage/calls'), () => failure(503, 'store_unavailable')));
    await open('/usage?tab=calls');
    await screen.findByText('store_unavailable');
  });
});

describe('ceilings', () => {
  const found = () => screen.findByRole('table', { name: 'Ceilings' });
  const editFirst = async (user: Awaited<ReturnType<typeof open>>['user']) =>
    user.click(await screen.findByRole('button', { name: 'Edit Installation, Month' }));

  test('the bar has settled and held as two parts, with their numbers as text', async () => {
    await open('/ceilings');
    await found();
    const bar = await screen.findByRole('img', {
      name: 'Installation, Month: Settled $6.00, held $3.00, of $10.00',
    });
    const width = (part: string) =>
      bar.querySelector<HTMLElement>(`[data-part="${part}"]`)!.style.inlineSize;
    expect([width('settled'), width('held')]).toEqual(['60%', '30%']);
    screen.getByText('Settled $6.00, held $3.00, of $10.00');
    screen.getByText('Above the warning level');
    // A default and a ceiling that is off have no bar, and say why.
    expect(screen.getAllByRole('img')).toHaveLength(1);
    screen.getByText('Each subject has its own amount, so there is no single bar.');
    screen.getByText(
      'Switched off, so no call is held to it. When it is on again, what was spent in this window counts.',
    );
    expect(document.querySelector('main img')).toBeNull();
    await accessible();
  });

  test.each([
    [7_000_000, 3_000_000, 'Full'],
    [1_000_000, 1_000_000, null],
  ])('settled %i and held %i', async (settled, held, words) => {
    server.use(
      http.get(at('/huginn/v1/ceilings/state'), () =>
        json({ cells: [{ ...cell, settled, held }] }),
      ),
    );
    await open('/ceilings');
    await screen.findByRole('img', { name: /^Installation/ });
    expect(screen.queryByText(/^(Full|Above the warning level)$/)?.textContent ?? null).toBe(words);
  });

  test('loading, empty, and an error with its code', async () => {
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    server.use(
      http.get(at('/huginn/v1/ceilings'), async () => {
        await held;
        return json({ ceilings: [] });
      }),
    );
    const view = await open('/ceilings');
    expect(screen.getAllByRole('status').length).toBeGreaterThan(0);
    release();
    await screen.findByText('No ceiling yet.');
    view.unmount();
    sessionStorage.clear();
    server.use(http.get(at('/huginn/v1/ceilings'), () => failure(403, 'forbidden')));
    await open('/ceilings');
    await screen.findByText('forbidden');
    screen.getByText('rqs_9');
  });

  test('amounts that cannot be had are said, and the ceilings are still listed', async () => {
    server.use(http.get(at('/huginn/v1/ceilings/state'), () => failure(503, 'meter_unavailable')));
    await open('/ceilings');
    await found();
    await screen.findByText(/meter_unavailable/);
    screen.getByText('Not known');
    expect(screen.queryByRole('img')).toBeNull();
  });

  test.each(['reader', 'developer'])('a %s has no control that writes', async (role) => {
    await open('/ceilings', role);
    await found();
    await screen.findByRole('img', { name: /^Installation/ });
    expect(screen.queryAllByRole('button', { name: /^(Add|Edit|Delete)/ })).toHaveLength(0);
  });

  test.each(['/ceilings', '/usage'])('who holds no permission sees nothing of %s', async (path) => {
    await open(path, 'stranger');
    await screen.findByText('You may not open this page');
    expect(sent).toHaveLength(0);
  });

  test('a new ceiling: the limit is typed as money and sent as credits', async () => {
    server.use(http.post(at('/huginn/v1/ceilings'), () => json(ceiling('cei_9'), 201)));
    const { user } = await open('/ceilings');
    await user.click(await screen.findByRole('button', { name: 'Add ceiling' }));
    await user.click(await screen.findByRole('combobox', { name: 'Subject' }));
    await user.click(screen.getByRole('option', { name: 'User' }));
    set('Limit', '12.50');
    await user.click(screen.getByRole('button', { name: 'Review and save' }));
    screen.getByText('Give the id of the subject.');
    expect(screen.queryByRole('dialog')).toBeNull();
    set('Id of the subject', 'usr_2');
    await reviewed(user, 'Add a ceiling of $12.50');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(body()).toEqual({
      subject_kind: 'user',
      subject_id: 'usr_2',
      window: 'month',
      limit_credits: 12_500_000,
      warn_percent: 80,
      enabled: true,
    });
  });

  test('a limit below what is used says so before it is saved', async () => {
    const { user } = await open('/ceilings');
    await screen.findByRole('img', { name: /^Installation/ });
    await editFirst(user);
    const words = 'This is below what is already used. New calls will be refused.';
    await screen.findByLabelText('Limit');
    set('Limit', '9');
    expect(screen.queryByText(words)).toBeNull();
    set('Limit', '8.999999');
    screen.getByText(words);
    expect(writes()).toHaveLength(0);
  });

  test('a limit that was not touched is not sent', async () => {
    server.use(http.patch(at('/huginn/v1/ceilings/cei_1'), () => json(ceiling('cei_1'))));
    const { user } = await open('/ceilings');
    await found();
    await editFirst(user);
    await screen.findByLabelText('Limit');
    set('Warning level (percent)', '90');
    await reviewed(user, 'Warn at 90%');
    await waitFor(() => expect(writes()).toHaveLength(1));
    await waitFor(() => expect(writes()[0]!.body).not.toBe(''));
    expect(body()).toEqual({ version: 4, warn_percent: 90, enabled: true });
  });

  test('a conflict of versions is shown and overwrites nothing', async () => {
    let version = 4;
    server.use(
      http.get(at('/huginn/v1/ceilings'), () =>
        json({ ceilings: [ceiling('cei_1', { version })] }),
      ),
      http.patch(at('/huginn/v1/ceilings/cei_1'), () => {
        version = 5;
        return failure(409, 'version_conflict');
      }),
    );
    const { user } = await open('/ceilings');
    await found();
    await editFirst(user);
    await screen.findByLabelText('Limit');
    set('Limit', '20');
    await reviewed(user, 'Raise to $20.00');
    await screen.findByText(/saved this/);
    await waitFor(() => expect(asked('/huginn/v1/ceilings').length).toBeGreaterThan(1));
    // Theirs is replaced only by a button that says so.
    await reviewed(user, 'Raise to $20.00 and replace theirs');
    await waitFor(() => expect(writes()).toHaveLength(2));
    await waitFor(() => expect(writes()[1]!.body).not.toBe(''));
    expect(body(1)).toEqual({
      version: 5,
      limit_credits: 20_000_000,
      warn_percent: 80,
      enabled: true,
    });
    await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('Limit').value).toBe('20'));
  });

  test('a ceiling is deleted after its name is typed', async () => {
    server.use(
      http.delete(at('/huginn/v1/ceilings/cei_1'), () => new HttpResponse(null, { status: 204 })),
    );
    const { user } = await open('/ceilings');
    await found();
    await user.click(screen.getByRole('button', { name: 'Delete Installation, Month' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox'), {
      target: { value: 'Installation, Month' },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]!.method).toBe('DELETE');
  });

  test('rate limits: the rows, a new one and a change, with null for no limit', async () => {
    server.use(
      http.post(at('/huginn/v1/limits'), () => json(limit, 201)),
      http.patch(at('/huginn/v1/limits/lim_1'), () => json(limit)),
    );
    const { user } = await open('/ceilings?tab=limits');
    const rowsOf = await screen.findByRole('table', { name: 'Rate limits' });
    await within(rowsOf).findByText('User usr_2 (name not known)');
    expect(within(rowsOf).getAllByText('No limit')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Add rate limit' }));
    type('Calls a minute', '10');
    await user.click(save());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(body(0)).toEqual({
      subject_kind: 'installation',
      rpm: 10,
      tpm: null,
      concurrent: null,
    });
    await user.click(screen.getByRole('button', { name: 'Edit User usr_2 (name not known)' }));
    type('Calls a minute', '');
    type('Calls at once', 'x');
    expect(save().disabled).toBe(true);
    type('Calls at once', '3');
    await user.click(save());
    await waitFor(() => expect(writes()).toHaveLength(2));
    await waitFor(() => expect(writes()[1]!.body).not.toBe(''));
    expect(body(1)).toEqual({ version: 2, rpm: null, tpm: null, concurrent: 3 });
  });

  test('rate limits: empty, an error, and a reader without controls', async () => {
    server.use(http.get(at('/huginn/v1/limits'), () => json({ limits: [] })));
    const view = await open('/ceilings?tab=limits', 'reader');
    await screen.findByText('No rate limit yet.');
    expect(screen.queryByRole('button', { name: /^Add/ })).toBeNull();
    view.unmount();
    sessionStorage.clear();
    server.use(http.get(at('/huginn/v1/limits'), () => failure(403, 'forbidden')));
    await open('/ceilings?tab=limits', 'reader');
    await screen.findByText('forbidden');
  });
});
