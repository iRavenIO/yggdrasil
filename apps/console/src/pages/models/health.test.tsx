// @vitest-environment jsdom
// Health, the numbers of it elsewhere, the test of a provider and "what would happen".
import { act, screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, json, show } from '../../test/render';

const { server, log } = heimdall();
let sent: { method: string; path: string; body: string }[] = [];
server.events.on('request:start', ({ request }) => {
  const entry = { method: request.method, path: new URL(request.url).pathname, body: '' };
  if (entry.path.startsWith('/huginn/')) sent.push(entry);
  void request
    .clone()
    .text()
    .then((body) => (entry.body = body));
});
const asked = (path: string) => sent.filter((one) => one.path === `${admin}/${path}`);

const admin = '/huginn/v1/admin';
const list = (name: string, rows: unknown[]) =>
  http.get(at(`${admin}/${name}`), () => json({ [name]: rows, next_cursor: null }));

const provider = {
  id: 'prv_1',
  driver: 'openai',
  name: 'Main',
  base_url: 'https://api.example.test/v1',
  has_secret: true,
  options: {},
  rpm: null,
  tpm: null,
  budget_credits: null,
  budget_window: null,
  enabled: true,
  version: 1,
};
const model = {
  id: 'mdl_1',
  slug: 'fast',
  doors: ['openai_chat'],
  context_tokens: 1000,
  output_tokens: 100,
  policy: 'stable',
  retries: 1,
  weights_version: 1,
  enabled: true,
  version: 1,
};
const route = (id: string, upstream: string, priority: number) => ({
  id,
  model_id: 'mdl_1',
  provider_id: 'prv_1',
  upstream_model: upstream,
  priority,
  weight: 100,
  enabled: true,
  version: 1,
});
const named = {
  id: 'nam_1',
  name: 'chat',
  policy: 'priority',
  visible_to: 'all',
  cache_enabled: false,
  cache_ttl_seconds: 3600,
  cache_scope: 'user',
  weights_version: 1,
  enabled: true,
  version: 3,
  models: [{ model: 'mdl_1', priority: 1, weight: 100 }],
};
const price = (upstream: string, unit: string) => ({
  id: `prc_${upstream}_${unit}`,
  provider_id: 'prv_1',
  upstream_model: upstream,
  unit,
  credits: 1_000_000,
  per: 1_000_000,
  tier_from: 0,
  valid_from: '2020-01-01T00:00:00.000Z',
});
const healthy = [
  {
    route: 'rte_1',
    model: 'mdl_1',
    provider: 'prv_1',
    state: 'open',
    open_until: '2999-01-01T00:00:00Z',
    ttfb_ms: 120,
    total_ms: 900,
    ok_10m: 30,
    fail_10m: 10,
  },
  {
    route: 'rte_2',
    model: 'mdl_1',
    provider: 'prv_1',
    state: 'closed',
    open_until: null,
    ttfb_ms: null,
    total_ms: null,
    ok_10m: null,
    fail_10m: null,
  },
];
const health = () => http.get(at(`${admin}/health`), () => json({ routes: healthy }));

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  sent = [];
  server.use(
    ...around(),
    health(),
    list('providers', [provider]),
    list('models', [model]),
    list('routes', [route('rte_1', 'gpt-one', 1), route('rte_2', 'gpt-two', 2)]),
    list('prices', [
      price('gpt-one', 'input_token'),
      price('gpt-one', 'output_token'),
      price('gpt-two', 'input_token'),
      price('gpt-two', 'output_token'),
    ]),
    list('names', [named]),
    list('drivers', [
      { name: 'openai', doors: ['openai_chat'], base_url: { free: true }, options: [], models: [] },
    ]),
  );
});
afterEach(() => {
  vi.useRealTimers();
  server.resetHandlers();
  sessionStorage.clear();
  localStorage.clear();
});
afterAll(() => server.close());

const open = (path: string, role = 'admin') => show(log, path, role);
const row = (text: string) => screen.getByText(text).closest('tr')!;

describe('the page Health', () => {
  test('every route, with words for its state and nothing unmeasured shown as 0', async () => {
    await open('/health', 'reader');
    await screen.findByText('gpt-one');
    expect(row('gpt-one').textContent).toContain('Open, takes no calls until');
    expect(row('gpt-one').textContent).toContain('40');
    expect(row('gpt-one').textContent).toContain('900 ms');
    expect(row('gpt-two').textContent).toContain('Closed, takes calls');
    expect(within(row('gpt-two')).getAllByText('Not measured')).toHaveLength(4);
    expect(row('gpt-two').textContent).not.toContain('0');
    await accessible();
  });

  test('empty', async () => {
    server.use(http.get(at(`${admin}/health`), () => json({ routes: [] })));
    await open('/health');
    await screen.findByText(/No route yet/);
  });

  test('an error shows its code', async () => {
    server.use(http.get(at(`${admin}/health`), () => failure(503, 'cache_unavailable')));
    await open('/health');
    await screen.findByText('cache_unavailable');
  });

  test('filtered and sorted by the address', async () => {
    await open('/health?state=open');
    await screen.findByText('gpt-one');
    expect(screen.queryByText('gpt-two')).toBeNull();
  });

  test('asked every 5 seconds, and a failed refresh keeps the values and says their age', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/health');
    await screen.findByText('gpt-one');
    const before = asked('health').length;
    server.use(http.get(at(`${admin}/health`), () => failure(503, 'cache_unavailable')));
    await act(() => vi.advanceTimersByTimeAsync(10_500));
    await waitFor(() => expect(asked('health').length).toBeGreaterThan(before + 1));
    await screen.findByText(/values are \d+ seconds old/);
    screen.getByText('gpt-one');
  });

  test('not asked while the page is hidden', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/health');
    await screen.findByText('gpt-one');
    const seen = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => void window.dispatchEvent(new Event('visibilitychange')));
    const before = asked('health').length;
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(asked('health')).toHaveLength(before);
    seen.mockRestore();
    act(() => void window.dispatchEvent(new Event('visibilitychange')));
  });
});

describe('the numbers elsewhere', () => {
  test('the policy of a model shows its failures', async () => {
    await open('/models/mdl_1');
    await screen.findByText('25%');
    screen.getByText('not known');
  });

  test('the page of a provider shows its routes with health', async () => {
    await open('/providers/prv_1', 'reader');
    await screen.findByText(/Open, takes no calls until/);
    screen.getByText(/Closed, takes calls/);
    expect(screen.queryByRole('button', { name: 'Test' })).toBeNull();
    screen.getByText(/Only a role that may change providers/);
  });
});

describe('the test of a provider', () => {
  const answer = (code: string, status: number | null = 200) =>
    http.post(at(`${admin}/providers/prv_1/test`), () =>
      json({ ok: code === 'ok', status, duration_ms: 321, code }),
    );

  test.each([
    ['ok', /the secret work/],
    ['unreachable', /could not be reached/],
    ['address_refused', /address is not allowed/],
    ['timeout', /did not answer in time/],
    ['key_refused', /refused the secret/],
    ['rate_limited', /too many calls/],
    ['refused', /refused the call/],
    ['provider_error', /failed on its side/],
    ['unexpected_answer', /form that was expected/],
  ])('says in words what %s means', async (code, words) => {
    server.use(answer(code));
    const { user } = await open('/providers/prv_1');
    await screen.findByText(/costs a little/);
    await user.click(screen.getByRole('button', { name: 'Test' }));
    await screen.findByText(words);
    screen.getByText(/321 ms/);
    expect(JSON.parse(asked('providers/prv_1/test')[0]!.body)).toEqual({
      upstream_model: 'gpt-one',
    });
  });

  test('without a price it says what to do, and can be tried again', async () => {
    server.use(http.post(at(`${admin}/providers/prv_1/test`), () => failure(503, 'price_missing')));
    const { user } = await open('/providers/prv_1');
    await user.click(await screen.findByRole('button', { name: 'Test' }));
    await screen.findByText(/add a price on its route/);
    server.use(answer('ok'));
    await user.click(screen.getByRole('button', { name: 'Test' }));
    await screen.findByText(/the secret work/);
    expect(screen.queryByText(/add a price on its route/)).toBeNull();
  });

  test('too often says when', async () => {
    server.use(
      http.post(at(`${admin}/providers/prv_1/test`), () =>
        failure(429, 'rate_limited', { retry_after: 42 }),
      ),
    );
    const { user } = await open('/providers/prv_1');
    await user.click(await screen.findByRole('button', { name: 'Test' }));
    await screen.findByText(/Try again in 42 seconds/);
  });
});

describe('what would happen', () => {
  test('the candidates in order, marked as an estimate, and why one is left out', async () => {
    await open('/names/nam_1', 'reader');
    const part = await screen.findByRole('region', { name: 'What would happen' });
    within(part).getByText(/^An estimate/);
    // Answered at once; the form for other figures is closed.
    expect(within(part).queryByRole('spinbutton')).toBeNull();
    const order = await within(part).findByRole('list', { name: 'Candidates in order' });
    expect(within(order).getAllByRole('listitem')).toHaveLength(1);
    expect(order.textContent).toContain('gpt-two');
    within(part).getByText('fast is tried first');
    within(part).getByText(/gpt-one.*switched out after failures/);
    expect(sent.filter((one) => one.method !== 'GET')).toEqual([]);
  });

  test('without health it says that health was not looked at', async () => {
    server.use(http.get(at(`${admin}/health`), () => failure(503, 'cache_unavailable')));
    const { user } = await open('/names/nam_1');
    const part = await screen.findByRole('region', { name: 'What would happen' });
    await within(part).findByText(/Health is not known/);
    await user.click(within(part).getByRole('button', { name: 'Change the call' }));
    within(part).getByRole('button', { name: 'Change the call', expanded: true });
    expect(
      within(within(part).getByRole('list', { name: 'Candidates in order' })).getAllByRole(
        'listitem',
      ),
    ).toHaveLength(2);
  });

  test.each([
    ['is switched off', { enabled: false }],
    ['splits', { policy: 'split' }],
  ])('no model is said to be tried first when the name %s', async (_, change) => {
    server.use(
      list('names', [
        { ...named, ...change, models: [{ model: 'mdl_1', weight: 1, priority: 1 }] },
      ]),
    );
    await open('/names/nam_1', 'reader');
    const part = await screen.findByRole('region', { name: 'What would happen' });
    await within(part).findByRole('list', { name: 'Candidates in order' });
    expect(within(part).queryByText(/is tried first/)).toBeNull();
  });
});
