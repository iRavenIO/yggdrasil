// @vitest-environment jsdom
// A guard or a rule that is not saved, tried on past calls: who may, what is sent, and that the page
// says no more than the answer proves.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { delay, http } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { dismissToast } from '@iraven/odin-ui';

import type { Guard, PastCalls, Rule } from '../../api/hooks/huginn';
import { permissions } from '../../permissions';
import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, json, show } from '../../test/render';

const admin = '/huginn/v1/admin';
const { server, log } = heimdall();
let sent: { method: string; url: string; body: string }[] = [];
server.events.on('request:start', ({ request }) => {
  const entry = { method: request.method, url: request.url, body: '' };
  sent.push(entry);
  void request
    .clone()
    .text()
    .then((body) => (entry.body = body));
});
const tries = () => sent.filter((one) => one.url.endsWith('/try-past'));
const writes = () =>
  sent.filter((one) => /\/admin\/(guards|rules)(\/\w+)?$/.test(one.url) && one.method !== 'GET');
const body = (index = 0) => JSON.parse(tries()[index]!.body) as Record<string, unknown>;

let rule: Rule;
let guard: Guard;
const answer = (more: object = {}): PastCalls => ({
  from: '2026-12-21T10:00:00Z',
  to: '2026-12-23T10:00:00Z',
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
const call = (n: number, more: object = {}) => ({
  trace: `trc_${n}`,
  call: `cal_${n}`,
  at: '2026-12-22T09:12:00Z',
  effect: 'flag',
  detector: 'email',
  ...more,
});
const answers = (what: 'guards' | 'rules', reply: () => Response | Promise<Response>) =>
  server.use(http.post(at(`${admin}/${what}/try-past`), reply));

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  sent = [];
  rule = {
    id: 'rul_1',
    title: 'Tools',
    position: 10,
    when: [{ field: 'name', op: 'eq', value: 'chat' }],
    then: { use_policy: 'cheapest' },
    enabled: true,
    version: 4,
  };
  guard = {
    id: 'grd_1',
    title: 'Addresses',
    position: 10,
    kind: 'pattern',
    stage: 'input',
    action: 'flag',
    config: { detectors: [{ detector: 'email' }] } as unknown as Guard['config'],
    stream_mode: 'hold',
    names: [],
    on_error: 'refuse',
    enabled: true,
    version: 2,
  };
  const list = (key: string, rows: () => unknown[]) =>
    http.get(at(`${admin}/${key}`), () => json({ [key]: rows(), next_cursor: null }));
  server.use(
    ...around(),
    list('guards', () => [guard]),
    list('rules', () => [rule]),
    list('names', () => []),
    http.get(at('/heimdall/v1/groups'), () => json({ groups: [] })),
    http.get(at('/heimdall/v1/users/usr_1'), () => json({ id: 'usr_1', display_name: 'Ada' })),
    http.get(at('/huginn/v1/usage'), () => json({ rows: [], totals: {}, behind_seconds: 0 })),
    http.patch(at(`${admin}/guards/grd_1`), async ({ request }) => {
      guard = { ...guard, ...((await request.json()) as Partial<Guard>), version: 3 };
      return json(guard);
    }),
    http.post(at(`${admin}/guards/try-past`), () => json(answer())),
    http.post(at(`${admin}/rules/try-past`), () => json(answer())),
  );
});
const contentRead = permissions['saga.content.read']!;
afterEach(() => {
  Object.assign(permissions, { 'saga.content.read': contentRead });
  vi.restoreAllMocks();
  act(() => void dismissToast());
  server.resetHandlers();
  sessionStorage.clear();
  localStorage.clear();
});
afterAll(() => server.close());

const edit = '/guards/grd_1/edit';
const part = () => screen.findByRole('region', { name: 'On past calls' });
const press = { guard: 'Try the guard on past calls', rule: 'Try the rule on past calls' };
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

async function open(path: string, role = 'admin') {
  const shown = await show(log, path, role);
  return { ...shown, past: await part() };
}
/** Opens the form, presses the button and waits for what is said. */
async function tried(path: string, says: string | RegExp) {
  const shown = await open(path);
  const name = path.startsWith('/guards') ? press.guard : press.rule;
  await shown.user.click(within(shown.past).getByRole('button', { name }));
  await waitFor(() => expect(within(shown.past).getByRole('status').textContent).toMatch(says));
  return shown;
}
const limits = (past: HTMLElement) =>
  within(within(past).getByRole('list', { name: 'What this try cannot show' }))
    .getAllByRole('listitem')
    .map((one) => one.textContent);

describe('before the try', () => {
  test('the page says what is read, that it is recorded, and that nothing is saved', async () => {
    const { past } = await open(edit);
    const about = 'recorded under your name';
    expect(past.textContent).toContain(about);
    expect(past.textContent).toContain('A try saves nothing');
    // More is read than the 100 that are looked at, and it may lie before the range.
    expect(past.textContent).toContain('100 at most that hold calls of the gateway');
    expect(past.textContent).toMatch(/read some more.*also older ones, to settle whether you may/);
    const button = within(past).getByRole('button', { name: press.guard });
    const described = document.getElementById(button.getAttribute('aria-describedby') ?? '');
    expect(described?.textContent).toContain(about);
    expect(within(past).getByRole('status').textContent).toBe('');
    expect(tries()).toHaveLength(0);
    await accessible();
  });

  test.each([
    ['/guards/new', 'admin', press.guard],
    ['/guards/new', 'owner', press.guard],
    ['/rules/new', 'developer', press.rule],
    ['/rules/rul_1', 'developer', press.rule],
  ])('%s offers it to the role %s', async (path, role, name) => {
    const { past } = await open(path, role);
    within(past).getByRole('button', { name });
  });

  test('without the right to read content there is no button, and the page says who may', async () => {
    Object.assign(permissions, { 'saga.content.read': ['owner'] });
    const { past } = await open(edit);
    expect(within(past).queryByRole('button')).toBeNull();
    expect(within(past).queryByRole('combobox')).toBeNull();
    expect(past.textContent).toContain('to read what was asked and answered');
    expect(past.textContent).toContain('Owner');
    await accessible();
  });

  test('a guard that is off is said to be tried as if it were on, a rule that is off as off', async () => {
    guard = { ...guard, enabled: false };
    rule = { ...rule, enabled: false };
    const first = await open(edit);
    expect(first.past.textContent).toContain('It is tried as if it were on.');
    first.unmount();
    const second = await open('/rules/rul_1');
    expect(second.past.textContent).toContain('The try shows what would happen without it.');
  });
});

describe('what is sent', () => {
  test('the form as it stands, not what is saved, and without its title', async () => {
    const { user, past } = await open(edit);
    await user.click(screen.getByRole('checkbox', { name: 'IBAN' }));
    type('Title', '');
    await user.click(within(past).getByRole('button', { name: press.guard }));
    await waitFor(() => expect(tries()).toHaveLength(1));
    await waitFor(() => expect(tries()[0]!.body).not.toBe(''));
    expect(body()).toEqual({
      id: 'grd_1',
      limit: 100,
      guard: {
        kind: 'pattern',
        stage: 'input',
        action: 'flag',
        config: { detectors: [{ detector: 'email' }, { detector: 'iban' }] },
        stream_mode: 'hold',
        names: [],
        on_error: 'refuse',
        enabled: true,
      },
    });
    // Trying is not saving.
    expect(writes()).toHaveLength(0);
    screen.getByRole('region', { name: 'Not saved' });
  });

  test('a rule with its id; a new guard without one', async () => {
    const first = await tried('/rules/rul_1', /tried/);
    expect(body()).toEqual({
      id: 'rul_1',
      limit: 100,
      rule: { when: rule.when, then: rule.then, enabled: true },
    });
    first.unmount();
    sent = [];
    const { user, past } = await open('/guards/new');
    await user.click(screen.getByRole('checkbox', { name: 'Email address' }));
    await user.click(within(past).getByRole('button', { name: press.guard }));
    await waitFor(() => expect(tries()).toHaveLength(1));
    await waitFor(() => expect(tries()[0]!.body).not.toBe(''));
    expect(body()).not.toHaveProperty('id');
  });

  test('a longer range goes with both its ends, 31 days at most', async () => {
    const { user, past } = await open(edit);
    await user.click(within(past).getByRole('combobox', { name: 'Calls of' }));
    await user.click(await screen.findByRole('option', { name: 'The last 31 days' }));
    await user.click(within(past).getByRole('button', { name: press.guard }));
    await waitFor(() => expect(tries()[0]?.body).toBeTruthy());
    const { from, to } = body() as { from: string; to: string };
    expect(Date.parse(to) - Date.parse(from)).toBe(31 * 24 * 3_600_000);
    expect(Math.abs(Date.now() - Date.parse(to))).toBeLessThan(120_000);
  });

  test('a form that lacks something sends nothing and says what', async () => {
    const { user, past } = await open('/guards/new');
    await user.click(within(past).getByRole('button', { name: press.guard }));
    expect(within(past).getByRole('alert').textContent).toContain('nothing was tried');
    screen.getByText('Choose at least one detector.');
    // A title is not needed for a try.
    expect(screen.queryByText('Give the guard a title.')).toBeNull();
    expect(tries()).toHaveLength(0);
    await user.click(screen.getByRole('checkbox', { name: 'IBAN' }));
    expect(within(past).queryByRole('alert')).toBeNull();
  });

  test('a second press with the same thing missing is announced again', async () => {
    const { user, past } = await open('/guards/new');
    const button = within(past).getByRole('button', { name: press.guard });
    await user.click(button);
    const first = within(past).getByRole('alert');
    await user.click(button);
    // Only an alert that comes new into the page is read out.
    expect(within(past).getByRole('alert')).not.toBe(first);
    expect(first.isConnected).toBe(false);
  });

  test('two presses before the page is drawn again are one request', async () => {
    const { past } = await open(edit);
    const button = within(past).getByRole('button', { name: press.guard });
    act(() => {
      button.click();
      button.click();
    });
    await waitFor(() => expect(within(past).getByRole('status').textContent).toContain('fires on'));
    expect(tries()).toHaveLength(1);
  });

  test('one press is one request; typing, choosing and saving send none', async () => {
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    answers('guards', async () => {
      await held;
      return json(answer());
    });
    const { user, past } = await open(edit);
    const button = within(past).getByRole('button', { name: press.guard });
    // The second click of a double click, and a press while one runs.
    await user.dblClick(button);
    await user.click(button);
    button.focus();
    // A held Enter: the browser repeats the key, and each repeat would be a click.
    expect(fireEvent.keyDown(button, { key: 'Enter', repeat: true })).toBe(false);
    await waitFor(() => expect(within(past).getByRole('status').textContent).toContain('Trying'));
    release();
    await waitFor(() => expect(within(past).getByRole('status').textContent).toContain('fires on'));
    expect(document.activeElement).toBe(button);
    expect(tries()).toHaveLength(1);

    type('Title', 'Other');
    await user.click(screen.getByRole('checkbox', { name: 'IBAN' }));
    await user.click(screen.getByRole('button', { name: 'Review and save' }));
    const dialog = await screen.findByRole('dialog', { name: 'Review the change' });
    await user.click(within(dialog).getByRole('button', { name: 'Save the guard' }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    await screen.findByText('Saved');
    expect(tries()).toHaveLength(1);
  });

  test('leaving the page stops the try', async () => {
    let stopped = false;
    server.use(
      http.post(at(`${admin}/guards/try-past`), async ({ request }) => {
        request.signal.addEventListener('abort', () => (stopped = true));
        await delay('infinite');
        return json(answer());
      }),
    );
    const { user, past, unmount } = await open(edit);
    await user.click(within(past).getByRole('button', { name: press.guard }));
    await waitFor(() => expect(tries()).toHaveLength(1));
    unmount();
    await waitFor(() => expect(stopped).toBe(true));
  });

  test('the draft is in no address, history, storage, cache, console line or other request', async () => {
    const secret = 'projekt-nachtfalke';
    const said = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
      vi.spyOn(console, level),
    );
    answers('guards', () => failure(400, 'invalid_request', { field: 'config.detectors.1' }));
    const { user, past, client } = await open(edit);
    await user.click(screen.getByRole('checkbox', { name: 'Words or phrases' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Words or phrases' }), {
      target: { value: secret },
    });
    await user.click(within(past).getByRole('button', { name: press.guard }));
    await within(past).findByRole('alert');
    answers('guards', () => json(answer()));
    await user.click(within(past).getByRole('button', { name: press.guard }));
    await waitFor(() => expect(within(past).getByRole('status').textContent).toContain('fires on'));

    expect(tries().map((one) => one.body.includes(secret))).toEqual([true, true]);
    const others = sent.filter((one) => !one.url.endsWith('/try-past'));
    const cached = [
      ...client
        .getQueryCache()
        .getAll()
        .map((one) => [one.queryKey, one.state]),
      ...client
        .getMutationCache()
        .getAll()
        .map((one) => one.state),
    ];
    const places = [
      ...sent.map((one) => one.url),
      ...others.map((one) => one.body),
      window.location.href,
      JSON.stringify(window.history.state),
      JSON.stringify({ ...sessionStorage }),
      JSON.stringify({ ...localStorage }),
      JSON.stringify(cached),
      JSON.stringify(said.flatMap((spy) => spy.mock.calls).map((line) => line.map(String))),
      past.textContent,
    ];
    expect(places.filter((place) => place.includes(secret))).toEqual([]);
  });
});

describe('what the result says', () => {
  test('"none" without a reserve only when all was tried', async () => {
    const { past } = await tried(edit, /all 60 recorded calls/);
    const says = within(past).getByRole('status').textContent;
    expect(says).toContain('It fires on none.');
    expect(says).not.toContain('does not show');
    // The text is the kept one: this stands there always.
    expect(limits(past)).toEqual(['It is tried on the text as it was kept, not as it was sent.']);
    await accessible();
  });

  test.each<[string, object, string]>([
    ['the time ended', { stopped: 'time' }, 'The try ended early, after 20 seconds.'],
    ['the requests ended', { stopped: 'rate' }, 'only so many traces in a minute'],
    ['a newer reason to stop', { stopped: 'moon' }, 'The try ended early (moon).'],
    [
      'traces not reached',
      { in_range: 2400, looked: 100, not_reached: 2290 },
      '2,290 traces of the range were not reached. Whether they hold a call for this draft is not known.',
    ],
    ['one trace not reached', { not_reached: 1 }, '1 trace of the range was not reached.'],
    ['masked before', { already_masked: 12 }, 'In 12 of the tried calls something was masked'],
    ['not kept', { not_tried: { not_kept: 30 } }, '30 calls were not tried: their text is not'],
    ['withheld', { not_tried: { withheld: 1 } }, '1 call was not tried: it was refused'],
    ['cut', { not_tried: { cut: 2 } }, 'their text was too long to be kept whole'],
    ['no answer', { not_tried: { no_answer: 2 } }, 'they have no answer'],
    ['not readable', { not_tried: { not_readable: 2 } }, 'cannot be read here'],
    ['user facts', { not_tried: { user_facts: 2 } }, 'does not say enough about the caller'],
    ['too large', { not_tried: { too_large: 2 } }, 'too long to be looked at'],
    [
      'a model guard',
      { not_tried: { model_guard: 2 } },
      'the model of the guard was not asked about them',
    ],
    ['a fault', { not_tried: { program_error: 2 } }, 'the server had a fault'],
    ['a newer reason', { not_tried: { eclipse: 2 } }, '2 calls were not tried (eclipse).'],
    ['a trace that is gone', { traces_not_read: { not_kept: 1 } }, '1 trace could not be read'],
    ['a large trace', { traces_not_read: { too_large: 3 } }, '3 traces could not be read whole'],
    ['a trace with a fault', { traces_not_read: { program_error: 3 } }, 'had a fault with them'],
    ['a trace, newer', { traces_not_read: { eclipse: 3 } }, '3 traces could not be read (eclipse)'],
  ])('%s: "none" has its reserve, and the reason stands beside it', async (_, more, why) => {
    answers('guards', () => json(answer(more)));
    const { past } = await tried(edit, /tried on 60 calls and fires on none of them/);
    expect(within(past).getByRole('status').textContent).toContain('does not show that it never');
    expect(limits(past).join('\n')).toContain(why);
  });

  test('the number of traces is said of the chosen names when there are any', async () => {
    guard = { ...guard, names: ['nam_1'] };
    answers('guards', () => json(answer({ in_range: 2400, looked: 100, not_reached: 2300 })));
    const { past } = await tried(edit, /fires on none/);
    expect(past.textContent).toContain(
      '2,400 traces of the range can hold calls of the chosen names',
    );
    expect(past.textContent).not.toContain('The range has');
  });

  test('a range whose end was reached is not said to have more, however many traces it has', async () => {
    answers('guards', () => json(answer({ in_range: 2400, looked: 100 })));
    const { past } = await tried(edit, /all 60 recorded calls/);
    expect(within(past).getByRole('status').textContent).not.toContain('does not show');
    expect(past.textContent).not.toMatch(/not reached|may be missing/);
  });

  test('whose calls they are: names that lead to the user, the count beside a cut list', async () => {
    const would = { refuse: 0, mask: 0, flag: 7, change: 0 };
    const touched = { users: 3, ids: ['usr_1', 'usr_<b>x</b>'], without_user: 2 };
    answers('guards', () => json(answer({ would, touched, calls: [call(1)] })));
    const { past } = await tried(edit, /fires on 7 of the 60/);
    expect(past.textContent).toContain('These calls are of 3 users.');
    expect(past.textContent).toContain('The list holds 2 of them.');
    expect(past.textContent).toContain('2 of the calls came with a key that named no user.');
    const list = within(past).getByRole('list', { name: 'Users it would have touched' });
    const links = await within(list).findAllByRole('link');
    await within(list).findByRole('link', { name: 'Ada' });
    expect(links.map((one) => one.getAttribute('href'))).toEqual([
      '/console/users/usr_1',
      '/console/users/usr_%3Cb%3Ex%3C%2Fb%3E',
    ]);
    expect(list.querySelector('b')).toBeNull();
    for (const link of links) expect(link.getAttribute('target')).toBe('_blank');
    await accessible();
  });

  test('of many users ten names are read and shown, and the rest at a press', async () => {
    const would = { refuse: 0, mask: 0, flag: 40, change: 0 };
    const ids = Array.from({ length: 40 }, (_, n) => `usr_t${n}`);
    server.use(http.get(at('/heimdall/v1/users/:id'), ({ params }) => json({ id: params.id })));
    answers('guards', () =>
      json(answer({ would, touched: { users: 40, ids, without_user: 0 }, calls: [call(1)] })),
    );
    const { user, past } = await tried(edit, /fires on 40/);
    const list = within(past).getByRole('list', { name: 'Users it would have touched' });
    expect(within(list).getAllByRole('link')).toHaveLength(10);
    const read = () => sent.filter((one) => /users\/usr_t/.test(one.url));
    await waitFor(() => expect(read()).toHaveLength(10));
    await user.click(within(past).getByRole('button', { name: 'Show all 40' }));
    expect(within(list).getAllByRole('link')).toHaveLength(40);
    expect(document.activeElement).toBe(within(list).getAllByRole('link')[10]);
  });

  test('a call without a user alone is said, with no list', async () => {
    const would = { refuse: 0, mask: 0, flag: 1, change: 0 };
    const touched = { users: 0, ids: [], without_user: 1 };
    answers('guards', () => json(answer({ would, touched, calls: [call(1)] })));
    const { past } = await tried(edit, /fires on 1 of the 60/);
    expect(past.textContent).toContain('1 of the calls came with a key that named no user.');
    expect(past.textContent).not.toMatch(/of 0 users/);
    expect(within(past).queryByRole('list', { name: 'Users it would have touched' })).toBeNull();
  });

  test('a try of nothing does not look like a harmless draft', async () => {
    answers('guards', () => json(answer({ tried: 0, not_tried: { not_kept: 80 } })));
    const { past } = await tried(edit, /^Nothing was tried\. This says nothing about the draft\.$/);
    expect(past.textContent).not.toMatch(/none|fires/);
    expect(within(past).queryByRole('table')).toBeNull();
    expect(limits(past)[0]).toContain('80 calls were not tried');
  });

  test('a range without a call to try says so', async () => {
    answers('guards', () => json(answer({ in_range: 0, looked: 0, tried: 0 })));
    const { past } = await tried(edit, /No call to try is recorded in this range/);
    expect(within(past).getByRole('status').textContent).toContain('says nothing about the draft');
  });

  test('the calls are a table with headers; each leads to its trace in a new tab', async () => {
    const calls = [
      call(1, { effect: 'refuse', reason: 'not_maskable' }),
      call(2, { effect: 'mask', detector: 'iban' }),
      call(3, { effect: 'delay', detector: '<b>newer</b>', reason: 'odd_reason' }),
      { ...call(4), trace: 'a/../b?c#d' },
    ];
    const would = { refuse: 1, mask: 1, flag: 1, change: 0, delay: 1 };
    answers('guards', () => json(answer({ would, calls, not_applied: 7 })));
    const { past } = await tried(edit, /It fires on 4 of the 60 calls that were tried\.$/);
    const table = within(past).getByRole('table', { name: 'Calls it would have touched' });
    const heads = within(table).getAllByRole('columnheader');
    expect(heads.map((one) => one.textContent)).toEqual(['Time', 'Would have been', 'Found by']);
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows[0]!.textContent).toContain('Refused');
    expect(rows[0]!.textContent).toContain('cannot be masked there');
    expect(rows[0]!.textContent).toContain('Email address');
    expect(rows[1]!.textContent).toContain('Masked');
    // What this console does not know is shown as it came, as text.
    expect(rows[2]!.textContent).toContain('delay');
    expect(rows[2]!.textContent).toContain('<b>newer</b>');
    expect(rows[2]!.textContent).toContain('odd_reason');
    expect(table.querySelector('b')).toBeNull();
    const links = within(table).getAllByRole('link');
    expect(links.map((one) => one.getAttribute('href'))).toEqual([
      '/console/traces/trc_1',
      '/console/traces/trc_2',
      '/console/traces/trc_3',
      '/console/traces/a%2F..%2Fb%3Fc%23d',
    ]);
    for (const link of links) {
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
    }
    const figures = within(past).getByRole('group', { name: 'What would have happened' });
    expect(figures.textContent).toContain('delay1');
    expect(past.textContent).toContain('7 calls are left out, because the guard is not for them.');
    await accessible();
  });

  test('a list that does not hold every call says so', async () => {
    const calls = Array.from({ length: 500 }, (_, n) => call(n));
    const would = { refuse: 0, mask: 0, flag: 620, change: 0 };
    answers('guards', () => json(answer({ tried: 900, would, calls })));
    const { past } = await tried(edit, /fires on 620 of the 900/);
    expect(past.textContent).toContain('The list holds 500 of the 620 calls.');
  });

  test('a find beside calls that were not tried may be one of more', async () => {
    const would = { refuse: 0, mask: 0, flag: 1, change: 0 };
    answers('guards', () => json(answer({ would, calls: [call(1)], stopped: 'time' })));
    const { past } = await tried(edit, /fires on 1 of the 60/);
    expect(within(past).getByRole('status').textContent).toContain('There may be more');
  });

  test('a guard that checks a stream piece by piece can miss there what it finds here', async () => {
    guard = { ...guard, stage: 'output', stream_mode: 'chunk' };
    const { user, past } = await tried(edit, /tried/);
    const missed = 'a find longer than 64 characters can be missed';
    expect(limits(past).join()).toContain(missed);
    // The result keeps what holds for the draft that was tried, whatever the form says now.
    await user.click(screen.getByRole('combobox', { name: 'Looks at' }));
    await user.click(await screen.findByRole('option', { name: 'What the caller sends' }));
    expect(past.textContent).toContain('the earlier state');
    expect(limits(past).join()).toContain(missed);
  });

  test('a rule speaks of another result, and names no detector', async () => {
    const would = { refuse: 0, mask: 0, flag: 0, change: 2 };
    const calls = [1, 2].map((n) => call(n, { effect: 'change', detector: undefined }));
    answers('rules', () => json(answer({ would, calls })));
    const { past } = await tried('/rules/rul_1', /2 of the 60 calls .* would have had/);
    expect(within(past).getAllByRole('columnheader')).toHaveLength(2);
    expect(past.textContent).toContain('no longer refused by a rule');
    expect(limits(past).join()).toContain('A tag that is not kept counts as not sent');
  });

  test('a changed form marks the result as old; changed back, it holds again', async () => {
    const { user, past } = await tried(edit, /fires on none/);
    const old = 'The result is of the earlier state.';
    const says = () => past.textContent;
    // The live region is read out as a whole at each change, so a changed form leaves it alone.
    const read = within(past).getByRole('status').innerHTML;
    expect(says()).not.toContain(old);
    // The title changes nothing of a try.
    type('Title', 'Other');
    expect(says()).not.toContain(old);
    await user.click(screen.getByRole('checkbox', { name: 'IBAN' }));
    expect(says()).toContain(old);
    expect(within(past).getByRole('status').innerHTML).toBe(read);
    await user.click(screen.getByRole('checkbox', { name: 'IBAN' }));
    expect(says()).not.toContain(old);
  });

  test('a rule that was saved since makes the result old: it was compared with the rules of then', async () => {
    server.use(
      http.patch(at(`${admin}/rules/rul_1`), async ({ request }) => {
        rule = { ...rule, ...((await request.json()) as Partial<Rule>), version: 5 };
        return json(rule);
      }),
    );
    const { user, past } = await open('/rules/rul_1');
    await user.click(screen.getByRole('switch'));
    await user.click(within(past).getByRole('button', { name: press.rule }));
    await waitFor(() => expect(within(past).getByRole('status').textContent).toMatch(/None would/));
    await user.click(screen.getByRole('button', { name: 'Review and save' }));
    const dialog = await screen.findByRole('dialog', { name: 'Review the change' });
    await user.click(within(dialog).getByRole('button', { name: /^Switch/ }));
    await waitFor(() => expect(past.textContent).toContain('The result is of the earlier state.'));
    expect(tries()).toHaveLength(1);
  });
});

describe('a refusal', () => {
  test.each<[string, () => Response, RegExp]>([
    ['403', () => failure(403, 'forbidden'), /role no longer allows it, or no call is recorded/],
    [
      'the queue',
      () => failure(503, 'queue_unavailable'),
      /could not be recorded, so the try did not finish.*Nothing was changed/,
    ],
    [
      'the record of calls',
      () => failure(503, 'store_unavailable', { store: 'trace' }),
      /The record of calls gave no answer that can be used/,
    ],
    [
      'a range that is longer than what is kept',
      () => failure(400, 'invalid_request', { field: 'from', reason: 'longer_than_kept' }),
      /longer than the record of calls is kept.*Choose a shorter one/,
    ],
    [
      'a pattern',
      () => failure(400, 'invalid_request', { field: 'config.detectors.0' }),
      /does not take the detectors.*RE2/,
    ],
    ['a field', () => failure(400, 'invalid_request', { field: 'names' }), /does not take .*names/],
    ['429 without a time', () => failure(429, 'rate_limited'), /Wait a minute/],
  ])('%s is explained with its code, and nothing looks like a result', async (_, reply, says) => {
    answers('guards', reply);
    const { user, past } = await open(edit);
    await user.click(within(past).getByRole('button', { name: press.guard }));
    const alert = await within(past).findByRole('alert');
    expect(alert.textContent).toMatch(says);
    expect(alert.textContent).toContain('rqs_9');
    expect(within(past).getByRole('status').textContent).toBe('');
    expect(within(past).queryByRole('list')).toBeNull();
    await accessible();
  });

  test('another store that is away is not called the record of calls', async () => {
    answers('guards', () => failure(503, 'store_unavailable', { store: 'small' }));
    const { user, past } = await open(edit);
    await user.click(within(past).getByRole('button', { name: press.guard }));
    const alert = await within(past).findByRole('alert');
    expect(alert.textContent).toContain('store_unavailable');
    expect(alert.textContent).not.toContain('record of calls');
  });

  test('what the server did not take of a draft is not said of another draft', async () => {
    answers('guards', () => failure(400, 'invalid_request', { field: 'config.detectors.0' }));
    const { user, past } = await open(edit);
    await user.click(within(past).getByRole('button', { name: press.guard }));
    await within(past).findByRole('alert');
    await user.click(screen.getByRole('checkbox', { name: 'IBAN' }));
    expect(within(past).queryByRole('alert')).toBeNull();
  });

  test('a range that is too long is not said of a shorter one', async () => {
    answers('guards', () =>
      failure(400, 'invalid_request', { field: 'from', reason: 'longer_than_kept' }),
    );
    const { user, past } = await open(edit);
    const choose = async (name: string) => {
      await user.click(within(past).getByRole('combobox', { name: 'Calls of' }));
      await user.click(await screen.findByRole('option', { name }));
    };
    await choose('The last 31 days');
    await user.click(within(past).getByRole('button', { name: press.guard }));
    await within(past).findByRole('alert');
    await choose('The last 7 days');
    expect(within(past).queryByRole('alert')).toBeNull();
  });

  test('429 says when to try again; the next answer takes the refusal away', async () => {
    answers('guards', () => failure(429, 'rate_limited', { retry_after: 20 }));
    const { user, past } = await open(edit);
    const button = within(past).getByRole('button', { name: press.guard });
    await user.click(button);
    const alert = await within(past).findByRole('alert');
    expect(alert.textContent).toMatch(
      /only so many tries and read only so many traces in a minute.*Try again after \d+:\d\d:\d\d/,
    );
    answers('guards', () => json(answer()));
    await user.click(button);
    await waitFor(() => expect(within(past).getByRole('status').textContent).toContain('fires on'));
    expect(within(past).queryByRole('alert')).toBeNull();
  });
});

describe('a guard that asks a model', () => {
  const price = (more: object = {}) =>
    answer({
      tried: 0,
      not_tried: { model_guard: 7 },
      cost: { most_credits: 900, ceiling_credits: 0, spent_credits: 0, asked: 0 },
      ...more,
    });
  const result = (ceiling: number, more: object = {}) =>
    answer({
      tried: 7,
      cost: { most_credits: 900, ceiling_credits: ceiling, spent_credits: 41, asked: 7 },
      ...more,
    });
  type Yes = { ceiling_credits?: number; confirmation?: string };
  const yeses = () =>
    tries()
      .map((_, index) => body(index) as Yes)
      .filter((one) => one.ceiling_credits !== undefined || one.confirmation !== undefined);

  /** The price without a ceiling, and then what the test says. */
  function serves(
    paid: (ceiling: number) => Response | Promise<Response> = (ceiling) => json(result(ceiling)),
    free: object = {},
  ) {
    server.use(
      http.post(at(`${admin}/guards/try-past`), async ({ request }) => {
        const { ceiling_credits: ceiling } = (await request.json()) as Yes;
        return ceiling === undefined ? json(price(free)) : paid(ceiling);
      }),
    );
  }

  beforeEach(() => {
    guard = {
      ...guard,
      kind: 'model',
      config: {
        name: 'judge',
        instruction: 'No secrets',
        send: 'all_messages',
      } as unknown as Guard['config'],
    };
  });

  const says = (past: HTMLElement) => within(past).getByRole('status').textContent ?? '';
  async function priced() {
    const shown = await open(edit);
    await shown.user.click(within(shown.past).getByRole('button', { name: press.guard }));
    await waitFor(() => expect(says(shown.past)).toContain('at most 900 credits'));
    return shown;
  }
  const opener = (past: HTMLElement) =>
    within(past).getByRole('button', { name: /^Ask the model/ });
  async function asked() {
    const shown = await priced();
    await shown.user.click(opener(shown.past));
    return { ...shown, dialog: await screen.findByRole('dialog') };
  }
  const yes = (dialog: HTMLElement) => within(dialog).getByRole('button', { name: /^Send/ });

  test('the first press asks the price only and says that nothing is spent', async () => {
    serves();
    const { past } = await priced();
    expect(says(past)).toContain('The model would judge up to 7 calls.');
    expect(says(past)).toContain('Nothing was spent.');
    expect(past.textContent).not.toContain('the model of the guard was not asked about them');
    expect(tries()).toHaveLength(1);
    expect(yeses()).toEqual([]);
    await accessible();
  });

  test('the dialog says what is sent; without the yes nothing with a ceiling leaves', async () => {
    serves();
    const { user, past, dialog } = await asked();
    expect(dialog.textContent).toContain('behind the name judge');
    expect(dialog.textContent).toContain('masks that stand before this guard are applied first');
    expect(dialog.textContent).toContain('at most 900 credits');
    expect(yes(dialog).textContent).toBe('Send, at most 900 credits');
    await accessible();
    const field = within(dialog).getByLabelText('Most credits to spend');
    await user.type(field, '{Enter}');
    for (const wrong of ['0', '901', '1.5', '']) {
      fireEvent.change(field, { target: { value: wrong } });
      expect(within(dialog).getByRole('button', { name: 'Send' })).toHaveProperty('disabled', true);
    }
    expect(dialog.textContent).toContain('Enter a whole number from 1 to 900.');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(opener(past)));
    expect(tries()).toHaveLength(1);
  });

  test('a double press sends one yes, with the lowered ceiling and the calls of the price', async () => {
    serves();
    const { past, dialog } = await asked();
    const field = within(dialog).getByLabelText('Most credits to spend');
    fireEvent.change(field, { target: { value: '50' } });
    const send = yes(dialog);
    expect(send.textContent).toBe('Send, at most 50 credits');
    act(() => {
      fireEvent.click(send, { detail: 1 });
      fireEvent.click(send, { detail: 1 });
    });
    await waitFor(() => expect(says(past)).toContain('Credits spent: 41, of at most 50.'));
    expect(says(past)).toContain('7 calls were judged.');
    expect(yeses()).toHaveLength(1);
    expect(yeses()[0]).toMatchObject({
      ceiling_credits: 50,
      from: '2026-12-21T10:00:00Z',
      to: '2026-12-23T10:00:00Z',
    });
    expect(yeses()[0]!.confirmation).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
  });

  test('each yes has its own mark', async () => {
    serves();
    const { user, past, dialog } = await asked();
    await user.click(yes(dialog));
    await waitFor(() => expect(says(past)).toContain('Credits spent'));
    await user.click(opener(past));
    await user.click(yes(await screen.findByRole('dialog')));
    await waitFor(() => expect(yeses()).toHaveLength(2));
    expect(yeses()[0]!.confirmation).not.toBe(yeses()[1]!.confirmation);
  });

  test('while it runs the buttons are off; Stop ends the request and says it is paid', async () => {
    let ended = false;
    serves();
    server.use(
      http.post(at(`${admin}/guards/try-past`), async ({ request }) => {
        const { ceiling_credits: ceiling } = (await request.json()) as Yes;
        if (ceiling === undefined) return json(price());
        request.signal.addEventListener('abort', () => (ended = true));
        await delay('infinite');
        return json(result(ceiling));
      }),
    );
    const { user, past, dialog } = await asked();
    await user.click(yes(dialog));
    await waitFor(() => expect(says(past)).toContain('What was sent is paid'));
    await waitFor(() => expect(yeses()).toHaveLength(1));
    const main = within(past).getByRole('button', { name: press.guard });
    expect(main).toHaveProperty('disabled', true);
    expect(opener(past).getAttribute('aria-disabled')).toBe('true');
    await user.click(opener(past));
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(within(past).getByRole('button', { name: 'Stop' }));
    await waitFor(() => expect(ended).toBe(true));
    expect(says(past)).toContain('already sent to the model is paid');
    expect(document.activeElement).toBe(opener(past));
    expect(within(past).queryByRole('alert')).toBeNull();
    expect(yeses()).toHaveLength(1);
  });

  test('after a lost answer the very same request can be sent again, and only then', async () => {
    let lost = true;
    serves(() => {
      if (!lost) return failure(409, 'idempotency_conflict', { reason: 'used' });
      lost = false;
      return Response.error();
    });
    const { user, past, dialog } = await asked();
    await user.click(yes(dialog));
    await within(past).findByText(/No answer arrived/);
    expect(yeses()).toHaveLength(1);
    await user.click(within(past).getByRole('button', { name: /^Send the same request again/ }));
    await waitFor(() =>
      expect(within(past).getByRole('alert').textContent).toContain('already used'),
    );
    expect(yeses()).toHaveLength(2);
    expect(tries()[2]!.body).toBe(tries()[1]!.body);
    expect(within(past).queryByRole('button', { name: /^Send the same/ })).toBeNull();
  });

  test.each<[number, string, object, string]>([
    [409, 'idempotency_conflict', { reason: 'in_progress' }, 'is still running'],
    [409, 'idempotency_conflict', { reason: 'used' }, 'already used'],
    [503, 'price_missing', {}, 'No price is set'],
    [503, 'model_unavailable', {}, 'cannot be reached by any route'],
    [503, 'cache_unavailable', {}, 'could not take your yes'],
  ])('%s %s %o has words of its own', async (status, code, details, words) => {
    serves(() => failure(status, code, details));
    const { user, past, dialog } = await asked();
    await user.click(yes(dialog));
    expect((await within(past).findByRole('alert')).textContent).toContain(words);
    expect(within(past).queryByRole('button', { name: /^Send the same/ })).toBeNull();
  });

  test.each<[object, string]>([
    [{ stopped: 'time' }, 'after 20 seconds'],
    [{ stopped: 'rate' }, 'only so many traces'],
    [{ stopped: 'ceiling' }, 'at your limit of cost'],
    [{ stopped: 'requests' }, 'the most requests of one try.'],
    [{ stopped: 'failed' }, 'because of a fault, after the model was asked'],
    [{ not_tried: { ceiling: 2 } }, 'would have passed your limit'],
    [{ not_tried: { not_maskable: 2 } }, 'could not hide their text'],
    [{ not_tried: { not_readable: 2 } }, 'cannot be read here'],
    [{ not_tried: { time: 2 } }, 'the time ran out'],
    [{ not_tried: { requests: 2 } }, 'requests of one try were sent'],
    [{ not_tried: { model_failed: 2 } }, 'the model did not answer'],
  ])('%o has words', async (more, words) => {
    serves((ceiling) => json(result(ceiling, more)));
    const { user, past, dialog } = await asked();
    await user.click(yes(dialog));
    await waitFor(() => expect(says(past)).toContain('Credits spent'));
    expect(limits(past).join(' ')).toContain(words);
  });

  test('when no call would be judged there is nothing to agree to', async () => {
    serves(undefined, { not_tried: {} });
    const { user, past } = await open(edit);
    await user.click(within(past).getByRole('button', { name: press.guard }));
    await waitFor(() => expect(says(past)).toContain('No call was found'));
    expect(within(past).queryByRole('button', { name: /^Ask the model/ })).toBeNull();
  });

  test('a changed range takes the offer away', async () => {
    serves();
    const { user, past } = await priced();
    await user.click(within(past).getByRole('combobox', { name: 'Calls of' }));
    await user.click(await screen.findByRole('option', { name: 'The last 7 days' }));
    expect(within(past).queryByRole('button', { name: /^Ask the model/ })).toBeNull();
  });

  test('without the right there is no button', async () => {
    Object.assign(permissions, { 'saga.content.read': ['owner'] });
    const { past } = await open(edit);
    expect(within(past).queryByRole('button')).toBeNull();
    expect(tries()).toHaveLength(0);
  });

  const free = { most_credits: 0, ceiling_credits: 0, spent_credits: 0 };

  test('a model priced 0 is asked after a yes, and its result is shown', async () => {
    serves(() => json(result(0, { cost: { ...free, asked: 7 } })), {
      cost: { ...free, asked: 0 },
    });
    const { user, past } = await open(edit);
    await user.click(within(past).getByRole('button', { name: press.guard }));
    await waitFor(() => expect(says(past)).toContain('It costs nothing.'));
    await user.click(opener(past));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('It costs nothing.');
    expect(dialog.textContent).not.toContain('credit');
    await user.click(within(dialog).getByRole('button', { name: 'Send, it costs nothing' }));
    await waitFor(() => expect(says(past)).toContain('7 calls were judged.'));
    expect(says(past)).toContain('Requests to the model: 7.');
    expect(says(past)).not.toContain('was not asked');
    expect(yeses()[0]!.ceiling_credits).toBe(1);
  });

  test('a refusal after paid requests says what was spent', async () => {
    const cost = { most_credits: 900, ceiling_credits: 900, spent_credits: 41, asked: 3 };
    serves(() => failure(403, 'forbidden', { cost }));
    const { user, past, dialog } = await asked();
    await user.click(yes(dialog));
    expect((await within(past).findByRole('alert')).textContent).toContain(
      'Already spent: 41 credits. Requests to the model: 3.',
    );
  });

  test('a fault of the server after a yes says that what was sent is paid', async () => {
    serves(() => failure(500, 'internal_error'));
    const { user, past, dialog } = await asked();
    await user.click(yes(dialog));
    expect((await within(past).findByRole('alert')).textContent).toContain(
      'What was sent to the model is paid.',
    );
  });

  test('more calls than one try sends are named with the bound', async () => {
    serves(undefined, { not_tried: { model_guard: 250 } });
    const { user, past } = await priced();
    const bound = '250 calls were found. One try sends at most 100 requests.';
    expect(says(past)).toContain('up to 100 calls');
    expect(says(past)).toContain(bound);
    await user.click(opener(past));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('texts of up to 100 calls');
    expect(dialog.textContent).toContain(bound);
  });

  test('an error of the price press is not told as of a yes', async () => {
    answers('guards', () => failure(503, 'cache_unavailable'));
    const { user, past } = await open(edit);
    await user.click(within(past).getByRole('button', { name: press.guard }));
    expect((await within(past).findByRole('alert')).textContent).not.toContain('your yes');
  });

  test('a price stays a price when the form becomes a pattern guard', async () => {
    serves();
    const { user, past } = await priced();
    await user.click(screen.getByRole('combobox', { name: 'Kind' }));
    await user.click(await screen.findByRole('option', { name: 'Pattern guard' }));
    expect(says(past)).toContain('Nothing was spent.');
    expect(says(past)).not.toContain('calls were judged');
    expect(past.textContent).not.toContain('calls were not tried');
  });

  test('another draft closes the dialog for good and takes the offer away', async () => {
    serves();
    const { user, past } = await asked();
    fireEvent.change(screen.getByDisplayValue('No secrets'), { target: { value: 'No names' } });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(within(past).queryByRole('button', { name: /^Ask the model/ })).toBeNull();
    await user.click(within(past).getByRole('button', { name: press.guard }));
    await waitFor(() => expect(opener(past)).toBeTruthy());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('after a lost answer another draft takes the same request away', async () => {
    serves(() => Response.error());
    const { user, past, dialog } = await asked();
    await user.click(yes(dialog));
    await within(past).findByRole('button', { name: /^Send the same request again/ });
    fireEvent.change(screen.getByDisplayValue('No secrets'), { target: { value: 'No names' } });
    expect(within(past).queryByRole('button', { name: /^Send the same/ })).toBeNull();
  });

  test('another saved version takes the offer away', async () => {
    serves();
    const { past, client } = await priced();
    guard = { ...guard, version: 3 };
    await act(() => client.refetchQueries());
    await waitFor(() =>
      expect(within(past).queryByRole('button', { name: /^Ask the model/ })).toBeNull(),
    );
  });
});
