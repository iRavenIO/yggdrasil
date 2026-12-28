// @vitest-environment jsdom
// The first call in three steps, against fake services.
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, json, show } from '../../test/render';

const { server, log } = heimdall();
const me = { id: 'usr_1', display_name: 'Ada', email: 'ada@example.com' };
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterAll(() => server.close());

const secret = 'odk_01kd5m5c8jj1_made-up-for-this-test';
const key = (over: object = {}) => ({
  id: 'key_1',
  name: 'First call',
  hint: 'odk_...test',
  owner_user: null,
  scopes: ['huginn.call'],
  expires_at: '2099-01-01T00:00:00Z',
  created_by: 'usr_1',
  created_at: '2026-12-01T00:00:00Z',
  revoked_at: null,
  last_used_on: null,
  ...over,
});
const row = (over: object = {}) => ({ call: 'cal_9', status: 'ok', name: 'reply', ...over });
const price = (provider_id: string, unit: string, credits: number) => ({
  id: `${provider_id}-${unit}`,
  provider_id,
  upstream_model: 'up',
  unit,
  credits,
  per: 1,
  tier_from: 0,
  valid_from: '2026-01-01T00:00:00Z',
});
const model = (id: string, over: object = {}) => ({
  id,
  slug: `slug-${id}`,
  doors: ['openai_chat'],
  policy: 'priority',
  retries: 0,
  enabled: true,
  ...over,
});
const route = (n: number, model_id: string) => ({
  id: `rte_${n}`,
  model_id,
  provider_id: `prv_${n}`,
  upstream_model: 'up',
  priority: n,
  weight: 1,
  enabled: true,
});
const name = (id: string, says: string, models: string[]) => ({
  id,
  name: says,
  policy: 'priority',
  visible_to: 'all',
  enabled: true,
  models: models.map((one, at) => ({ model: one, priority: at, weight: 1 })),
});

let keys: object[];
let calls: (query: URLSearchParams) => object[];
let trace: () => Response;
let answer: () => Response | Promise<Response>;
let make: () => Response | Promise<Response>;
let catalogue: Record<string, object[]>;
let sent: { url: string; body: string; authorization: string | null }[];

const posts = (path: string) => sent.filter((one) => one.url.endsWith(path));
const door = '/huginn/v1/chat/completions';
const answered = () =>
  HttpResponse.json(
    { choices: [{ message: { content: 'Hello <b>there</b>.' } }] },
    { headers: { 'odin-call-id': 'cal_7' } },
  );

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  sent = [];
  keys = [];
  calls = () => [];
  trace = () => failure(404, 'not_found');
  answer = answered;
  make = () => {
    keys = [key()];
    return json({ ...key(), secret }, 201);
  };
  catalogue = {
    names: [name('nam_1', 'reply', ['mdl_1'])],
    models: [model('mdl_1')],
    routes: [route(1, 'mdl_1')],
    providers: [{ id: 'prv_1', name: 'Provider one', enabled: true, base_url: 'https://a.test' }],
    prices: [price('prv_1', 'input_token', 1), price('prv_1', 'output_token', 10)],
    rules: [],
    guards: [],
  };
  server.use(
    http.get(at('/heimdall/v1/keys'), () => json({ keys, next_cursor: null })),
    http.post(at('/heimdall/v1/keys'), () => make()),
    http.get(at('/huginn/v1/models'), () =>
      json({
        object: 'list',
        data: (catalogue['names'] ?? []).map((one) => ({
          id: 'name' in one ? one.name : '',
          object: 'model',
          created: 1,
          owned_by: 'odin',
        })),
      }),
    ),
    ...['names', 'models', 'routes', 'providers', 'prices', 'rules', 'guards'].map((list) =>
      http.get(at(`/huginn/v1/admin/${list}`), () => json({ [list]: catalogue[list] ?? [] })),
    ),
    http.get(at('/huginn/v1/usage/calls'), ({ request }) =>
      json({ rows: calls(new URL(request.url).searchParams), next_cursor: null }),
    ),
    http.post(at(door), () => answer()),
    http.get(at('/saga/v1/traces/:id'), () => trace()),
    http.get(at('/heimdall/v1/users/usr_1'), () => json(me)),
    ...around(),
  );
  server.events.on('request:start', ({ request }) => {
    if (request.method !== 'POST' || request.url.includes('/heimdall/token')) return;
    const entry = {
      url: new URL(request.url).pathname,
      body: '',
      authorization: request.headers.get('authorization'),
    };
    sent.push(entry);
    void request
      .clone()
      .text()
      .then((body) => (entry.body = body));
  });
});
afterEach(() => {
  server.resetHandlers();
  server.events.removeAllListeners();
  vi.restoreAllMocks();
});

const step = (n: string) => screen.findByRole('region', { name: new RegExp(n) });
const makeButton = () => screen.findByRole('button', { name: /^Make a key/ });
const send = () => screen.findByRole('button', { name: /^Send the call/ });

describe('a key', () => {
  test('the first key can want a proof first; one made meanwhile elsewhere is not made twice', async () => {
    let isProven = false;
    make = () => {
      if (!isProven) return failure(403, 'forbidden', { reason: 'sign_in_again' });
      keys = [key()];
      return json({ ...key(), secret }, 201);
    };
    server.use(
      http.get(at('/heimdall/v1/me'), () => json({ id: 'usr_1', email: 'ada@example.com' })),
      http.get(at('/heimdall/v1/me/proof'), () => json({ proven_at: null, ways: ['password'] })),
      http.post(at('/heimdall/v1/me/proof'), () => {
        isProven = true;
        // Another tab made it while this one asked.
        keys = [key()];
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user } = await show(log, '/start', 'developer');
    await user.click(await makeButton());
    const asks = await screen.findByRole('dialog', { name: 'Confirm that it is you' });
    within(asks).getByText('Make a key: First call');
    await user.type(await within(asks).findByLabelText('Password'), 'correct horse{Enter}');
    expect(await within(await step('Make a key')).findByText('Done')).toBeTruthy();
    expect(posts('/heimdall/v1/keys')).toHaveLength(1);
  });

  test('is made once by two presses, shown once, and is nowhere afterwards', async () => {
    const { user, client } = await show(log, '/start', 'developer');
    const button = await makeButton();
    await user.dblClick(button);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('textbox').textContent).toBe(secret);
    expect(posts('/heimdall/v1/keys')).toHaveLength(1);
    const body = JSON.parse(posts('/heimdall/v1/keys')[0]!.body) as Record<string, unknown>;
    expect(body).toMatchObject({ name: 'First call', scopes: ['huginn.call'] });
    const days = (Date.parse(String(body['expires_at'])) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(29);
    expect(days).toBeLessThan(32);

    await user.click(within(dialog).getByRole('button', { name: 'Copy the key' }));
    const said = await within(dialog).findByText('The key is copied.');
    expect(said.textContent).not.toContain('odk_');

    await user.click(within(dialog).getByRole('button', { name: 'I have saved it' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await within(await step('Make a key')).findByText('Done')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Make a key' })).toBeNull();
    // Not in the page (the code for a program too), an address, the storage or a cache.
    expect(document.documentElement.outerHTML).not.toContain(secret);
    expect(window.location.href + JSON.stringify(window.history.state)).not.toContain(secret);
    expect(JSON.stringify([{ ...localStorage }, { ...sessionStorage }])).not.toContain(secret);
    const cached = [...client.getQueryCache().getAll(), ...client.getMutationCache().getAll()];
    expect(JSON.stringify(cached.map((one) => one.state))).not.toContain(secret);
    expect(sent.some((one) => one.body.includes(secret))).toBe(false);
    await accessible();
  });

  test('is gone when the page is left while it is shown', async () => {
    const { user } = await show(log, '/start', 'developer');
    await user.click(await makeButton());
    await screen.findByRole('dialog');
    window.history.pushState(null, '', '/console/capture');
    window.dispatchEvent(new PopStateEvent('popstate'));
    await screen.findByRole('heading', { level: 1, name: 'Capture' });
    expect(document.documentElement.outerHTML).not.toContain(secret);
    window.history.pushState(null, '', '/console/start');
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(await within(await step('Make a key')).findByText('Done')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(posts('/heimdall/v1/keys')).toHaveLength(1);
  });

  test('that is being made is not made again after leaving and coming back', async () => {
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    make = async () => {
      await held;
      keys = [key()];
      return json({ ...key(), secret }, 201);
    };
    const { user, client } = await show(log, '/start', 'developer');
    await user.click(await makeButton());
    await waitFor(() => expect(posts('/heimdall/v1/keys')).toHaveLength(1));
    await user.click(screen.getAllByRole('link', { name: 'Overview' })[0]!);
    await waitFor(() => expect(window.location.pathname).toBe('/console'));
    window.history.pushState(null, '', '/console/start');
    window.dispatchEvent(new PopStateEvent('popstate'));
    const button = await makeButton();
    expect(button.getAttribute('aria-disabled')).toBe('true');
    await user.click(button);
    release();
    expect(await within(await step('Make a key')).findByText('Done')).toBeTruthy();
    expect(posts('/heimdall/v1/keys')).toHaveLength(1);
    const cached = [...client.getQueryCache().getAll(), ...client.getMutationCache().getAll()];
    expect(JSON.stringify(cached.map((one) => one.state))).not.toContain(secret);
    expect(document.documentElement.outerHTML).not.toContain(secret);
  });

  test('is not made again after an answer that was lost', async () => {
    make = () => {
      keys = [key()];
      return HttpResponse.error();
    };
    const { user } = await show(log, '/start', 'developer');
    await user.click(await makeButton());
    const one = await step('Make a key');
    expect(await within(one).findByText('Done')).toBeTruthy();
    expect(
      within(one)
        .getByRole('link', { name: /First call/ })
        .getAttribute('href'),
    ).toBe('/console/keys/key_1');
    expect(posts('/heimdall/v1/keys')).toHaveLength(1);
  });

  test('is not made when another tab made it, nor when the keys cannot be read', async () => {
    const { user } = await show(log, '/start', 'developer');
    const button = await makeButton();
    server.use(http.get(at('/heimdall/v1/keys'), () => failure(503, 'store_unavailable')));
    await user.click(button);
    expect(await within(await step('Make a key')).findByText(/store_unavailable/)).toBeTruthy();
    expect(posts('/heimdall/v1/keys')).toHaveLength(0);
    keys = [key()];
    server.use(http.get(at('/heimdall/v1/keys'), () => json({ keys, next_cursor: null })));
    await user.click(await screen.findByRole('button', { name: /Make a key|Try again/ }));
    expect(await within(await step('Make a key')).findByText('Done')).toBeTruthy();
    expect(posts('/heimdall/v1/keys')).toHaveLength(0);
  });

  test.each([
    ['of somebody else', { created_by: 'usr_2' }],
    ['revoked', { revoked_at: '2026-12-02T00:00:00Z' }],
    ['ended', { expires_at: '2026-01-01T00:00:00Z' }],
    ['that may not call', { scopes: ['saga.ingest'] }],
  ])('%s does not count', async (_, over) => {
    keys = [key(over)];
    await show(log, '/start', 'developer');
    expect(await makeButton()).toBeTruthy();
  });

  test('is not offered to a reader, who is told who can make one and can still call', async () => {
    await show(log, '/start', 'reader');
    const one = await step('Make a key');
    expect(await within(one).findByText(/role Developer or higher/)).toBeTruthy();
    expect(within(one).queryByRole('button')).toBeNull();
    expect(await send()).toBeTruthy();
  });
});

describe('the call', () => {
  test('says the model and the most it can cost before, and shows the answer as text', async () => {
    const { user } = await show(log, '/start', 'developer');
    const button = await send();
    const two = await step('Call a name');
    // A rule, or a provider that is down, may change it: no more than "should" is said.
    expect(two.textContent).toContain('It should go to slug-mdl_1 of Provider one.');
    // 100 tokens of answer at 10 credits, and the sent text at one credit a character.
    expect(two.textContent).toMatch(/at most \$0\.001\d+/);
    expect(posts(door)).toHaveLength(0);
    await user.click(button);
    expect(await within(two).findByText('Hello <b>there</b>.')).toBeTruthy();
    expect(JSON.parse(posts(door)[0]!.body)).toMatchObject({ model: 'reply', max_tokens: 100 });
    expect(posts(door)[0]!.authorization).toBe(`Bearer ${log.issued.at(-1)}`);
    expect(screen.queryByRole('button', { name: /^Send the call/ })).toBeNull();
    await accessible();
  });

  test('is sent once by a double click, also when a refusal comes at once', async () => {
    answer = () => failure(429, 'ceiling_reached');
    const { user } = await show(log, '/start', 'developer');
    await user.dblClick(await send());
    const two = await step('Call a name');
    expect(await within(two).findByText(/A spending ceiling is reached/)).toBeTruthy();
    // A guard or an earlier try may have cost something before the ceiling refused.
    expect(within(two).queryByText(/Nothing was spent/)).toBeNull();
    const usage = within(two).getByRole('link', { name: 'Usage' });
    expect(usage.getAttribute('href')).toMatch(/^\/console\/usage\?tab=calls&user=usr_1&from=/);
    expect(posts(door)).toHaveLength(1);
    // Again only by a press of its own.
    answer = answered;
    await user.click(await send());
    expect(await within(two).findByText('Hello <b>there</b>.')).toBeTruthy();
    expect(posts(door)).toHaveLength(2);
  });

  test('says that it may have cost something when it is not known', async () => {
    answer = () => HttpResponse.error();
    const { user } = await show(log, '/start', 'developer');
    await user.click(await send());
    const two = await step('Call a name');
    expect(await within(two).findByText(/cannot tell whether this cost something/)).toBeTruthy();
    expect(posts(door)).toHaveLength(1);
  });

  test('that is on its way is not offered again after leaving and coming back', async () => {
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    answer = async () => {
      await held;
      return answered();
    };
    const { user } = await show(log, '/start', 'developer');
    await user.click(await send());
    await user.click(screen.getAllByRole('link', { name: 'Overview' })[0]!);
    await waitFor(() => expect(window.location.pathname).toBe('/console'));
    window.history.pushState(null, '', '/console/start');
    window.dispatchEvent(new PopStateEvent('popstate'));
    const button = await send();
    expect(button.getAttribute('aria-disabled')).toBe('true');
    await user.click(button);
    release();
    expect(await screen.findByText('Hello <b>there</b>.')).toBeTruthy();
    expect(posts(door)).toHaveLength(1);
  });

  test('is done when the meter has one of the member, or of the key they made', async () => {
    keys = [key()];
    calls = (query) => (query.get('key') === 'key_1' ? [row({ status: 'error' }), row()] : []);
    trace = () => json({ trace: {}, spans: [], scores: [], content: false });
    await show(log, '/start', 'developer');
    expect(await within(await step('Call a name')).findByText('Done')).toBeTruthy();
    const link = await screen.findByRole('link', { name: 'Open the trace' });
    expect(link.getAttribute('href')).toBe('/console/traces/cal_9');
    expect(screen.queryByRole('button', { name: /^Send the call/ })).toBeNull();
  });

  test('is not offered while it is not known whether one was made', async () => {
    server.use(http.get(at('/huginn/v1/usage/calls'), () => failure(503, 'store_unavailable')));
    await show(log, '/start', 'developer');
    const two = await step('Call a name');
    expect(await within(two).findByText('store_unavailable')).toBeTruthy();
    expect(within(two).queryByRole('button', { name: /^Send the call/ })).toBeNull();
  });

  test('after a reload the page says that one was sent, until the meter has it', async () => {
    window.sessionStorage.setItem('odin.first-call', String(Date.now() - 5000));
    await show(log, '/start', 'developer');
    const two = await step('Call a name');
    expect(await within(two).findByText(/A call was sent from this tab at/)).toBeTruthy();
    expect(within(two).queryByText('Done')).toBeNull();
    expect(within(two).getByRole('button', { name: /^Send the call/ })).toBeTruthy();
  });

  test('of an hour ago, or a mark that is no time, says nothing', async () => {
    for (const mark of [String(Date.now() - 3_700_000), String(Date.now() + 3_700_000), 'x', '']) {
      window.sessionStorage.setItem('odin.first-call', mark);
      const { unmount } = await show(log, '/start', 'developer');
      await send();
      expect(screen.queryByText(/A call was sent from this tab/)).toBeNull();
      unmount();
    }
  });

  test('leaves only its time in the browser, and the mark goes when the meter has it', async () => {
    calls = () => (posts(door).length > 0 ? [row()] : []);
    let kept: string | null = null;
    answer = () => {
      kept = window.sessionStorage.getItem('odin.first-call');
      return answered();
    };
    const { user } = await show(log, '/start', 'developer');
    await user.click(await send());
    expect(await screen.findByText('Hello <b>there</b>.')).toBeTruthy();
    expect(kept).toMatch(/^\d{13}$/);
    await waitFor(() => expect(window.sessionStorage.getItem('odin.first-call')).toBeNull());
  });

  test('at a price that began while the page stood is not sent before the new amount was shown', async () => {
    const later = {
      ...price('prv_1', 'output_token', 90),
      id: 'later',
      valid_from: new Date(Date.now() + 3_600_000).toISOString(),
    };
    catalogue['prices'] = [...catalogue['prices']!, later];
    const { user } = await show(log, '/start', 'developer');
    const button = await send();
    const real = Date.now;
    vi.spyOn(Date, 'now').mockImplementation(() => real() + 7_200_000);
    await user.click(button);
    expect(await screen.findByText(/at most \$0\.009\d+/)).toBeTruthy();
    expect(posts(door)).toHaveLength(0);
    await user.click(await send());
    expect(await screen.findByText('Hello <b>there</b>.')).toBeTruthy();
    expect(posts(door)).toHaveLength(1);
  });

  test('names the other routes as ones that may serve', async () => {
    catalogue['routes'] = [route(1, 'mdl_1'), route(2, 'mdl_1')];
    catalogue['providers'] = [1, 2].map((n) => ({
      id: `prv_${n}`,
      name: `Provider ${n}`,
      enabled: true,
      base_url: 'https://a.test',
    }));
    catalogue['prices'] = ['prv_1', 'prv_2'].flatMap((one) => [
      price(one, 'input_token', 1),
      price(one, 'output_token', 10),
    ]);
    await show(log, '/start', 'developer');
    await send();
    const two = await step('Call a name');
    expect(two.textContent).toContain('It should go to slug-mdl_1 of Provider 1.');
    expect(two.textContent).toContain('Another route may serve instead: slug-mdl_1 of Provider 2.');
  });

  test('is not offered without a price', async () => {
    catalogue['prices'] = [];
    await show(log, '/start', 'developer');
    const two = await step('Call a name');
    expect(await within(two).findByText(/no name you can call/)).toBeTruthy();
    expect(within(two).queryByRole('button', { name: /^Send the call/ })).toBeNull();
    expect(within(two).getByRole('link', { name: 'Open the names' })).toBeTruthy();
  });

  test.each([
    ['admin', 'Add a provider'],
    ['reader', undefined],
  ])('without a provider leads on who may add one: %s', async (role, link) => {
    catalogue = {};
    await show(log, '/start', role);
    const two = await step('Call a name');
    await within(two).findByText(/no name you can call/);
    if (link) expect(within(two).getByRole('link', { name: link })).toBeTruthy();
    else {
      expect(within(two).queryByRole('link')).toBeNull();
      expect(within(two).getByText(/role Admin or higher/)).toBeTruthy();
    }
  });
});

describe('the present step', () => {
  const present = () => document.querySelector('[aria-current="step"]')?.textContent;
  test('is marked, and moves on', async () => {
    const { user } = await show(log, '/start', 'developer');
    await makeButton();
    await send();
    await waitFor(() => expect(present()).toMatch(/^1\. Make a key.*Now/));
    // Only the present step has the main button of the page.
    const mains = () => [...document.querySelectorAll('main .bg-primary')];
    expect(mains()).toEqual([await makeButton()]);
    keys = [key()];
    await user.click(await makeButton());
    await waitFor(() => expect(present()).toMatch(/^2\. Call a name.*Now/));
    expect(mains()).toEqual([await send()]);
    await user.click(await send());
    await waitFor(() => expect(present()).toMatch(/^3\. See the trace.*Now/));
    expect(document.querySelectorAll('[aria-current="step"]')).toHaveLength(1);
  });
  test('is one that the member may do', async () => {
    await show(log, '/start', 'reader');
    await send();
    await waitFor(() => expect(present()).toMatch(/^2\. Call a name/));
  });
  test('is none when all is done', async () => {
    keys = [key()];
    calls = () => [row()];
    trace = () => json({ trace: {}, spans: [], scores: [], content: false });
    await show(log, '/start', 'developer');
    await screen.findByRole('link', { name: 'Open the trace' });
    expect(present()).toBeUndefined();
  });
});

describe('the trace', () => {
  test('is asked for until it is there, and then linked', async () => {
    let asked = 0;
    trace = () => {
      asked += 1;
      return asked < 2
        ? failure(404, 'not_found')
        : json({ trace: {}, spans: [], scores: [], content: false });
    };
    const { user } = await show(log, '/start', 'developer');
    const three = await step('See the trace');
    expect(within(three).getByText(/after the first call/)).toBeTruthy();
    await user.click(await send());
    expect(await within(three).findByText(/being written/)).toBeTruthy();
    const link = await within(three).findByRole(
      'link',
      { name: 'Open the trace' },
      { timeout: 10_000 },
    );
    expect(link.getAttribute('href')).toBe('/console/traces/cal_7');
    expect(within(three).getByText('Done')).toBeTruthy();
  }, 20_000);
});
