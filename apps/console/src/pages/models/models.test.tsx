// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import type { Driver, Model, ModelRoute, Name, Price, Provider } from '../../api/hooks/huginn';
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
const writes = () => sent.filter((one) => one.method !== 'GET');

const SECRET = 'sk-the-secret-of-this-provider';
const provider: Provider = {
  id: 'prv_1',
  driver: 'openai',
  name: 'Main <img src=x>',
  base_url: 'https://api.example.test/v1',
  has_secret: true,
  options: {},
  rpm: null,
  tpm: null,
  budget_credits: null,
  budget_window: null,
  enabled: true,
  version: 4,
};
const driver: Driver = {
  name: 'openai',
  doors: ['openai_chat'],
  base_url: { free: true },
  options: [],
  models: [
    {
      upstream_model: 'gpt-known',
      doors: ['openai_chat'],
      context_tokens: 1000,
      output_tokens: 100,
      prices: { input_token: [{ tier_from: 0, credits: 2_500_000, per: 1_000_000 }] },
    },
  ],
};
const model: Model = {
  id: 'mdl_1',
  slug: 'fast',
  doors: ['openai_chat'],
  context_tokens: 1000,
  output_tokens: 100,
  policy: 'priority',
  retries: 1,
  weights_version: 1,
  enabled: true,
  version: 7,
};
const route = (id: string, upstream: string, priority: number): ModelRoute => ({
  id,
  model_id: 'mdl_1',
  provider_id: 'prv_1',
  upstream_model: upstream,
  priority,
  weight: 100,
  enabled: true,
  version: 2,
});
const price = (id: string, from: string, credits: number): Price => ({
  id,
  provider_id: 'prv_1',
  upstream_model: 'gpt-one',
  unit: 'input_token',
  credits,
  per: 1_000_000,
  tier_from: 0,
  valid_from: from,
});
const named: Name = {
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
  models: [{ model: 'mdl_1', priority: 100, weight: 100 }],
};

const list = (name: string, rows: unknown[]) =>
  http.get(at(`/huginn/v1/admin/${name}`), () => json({ [name]: rows, next_cursor: null }));
const catalogue = () => [
  list('drivers', [driver]),
  list('providers', [provider]),
  list('models', [model]),
  list('routes', [route('rte_1', 'gpt-one', 1), route('rte_2', 'gpt-two', 2)]),
  list('prices', [
    price('prc_1', '2020-01-01T00:00:00.000Z', 1_000_000),
    price('prc_2', '2021-01-01T00:00:00.000Z', 2_000_000),
    price('prc_3', '2999-01-01T00:00:00.000Z', 3_000_000),
  ]),
  list('names', [named]),
  http.get(at('/huginn/v1/admin/health'), () => json({ routes: [] })),
];

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  sent = [];
  server.use(...around(), ...catalogue());
});
afterEach(() => {
  server.resetHandlers();
  sessionStorage.clear();
  localStorage.clear();
});
afterAll(() => server.close());

const open = (path: string, role = 'admin') => show(log, path, role);
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const body = (index = 0): unknown => JSON.parse(writes()[index]!.body);

const pages = [
  ['providers', '/providers', 'Main <img src=x>'],
  ['models', '/models', 'fast'],
  ['names', '/names', 'chat'],
] as const;

describe.each(pages)('the page %s', (kind, path, first) => {
  test('loading, then its rows, as text', async () => {
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    server.use(
      http.get(at(`/huginn/v1/admin/${kind}`), async () => {
        await held;
        return json({
          [kind]: kind === 'providers' ? [provider] : kind === 'models' ? [model] : [named],
        });
      }),
    );
    await open(path);
    expect(screen.getAllByRole('status').length).toBeGreaterThan(0);
    release();
    await screen.findByRole('link', { name: first });
    expect(document.querySelector('main img')).toBeNull();
    await accessible();
  });

  test('empty', async () => {
    server.use(list(kind, []));
    await open(path);
    await screen.findByText(/^No (provider|model|name) yet/);
    // The main action has one place, with rows and without.
    if (kind === 'models') screen.getByRole('button', { name: 'Add model' });
  });

  test('an error shows its code and request id', async () => {
    server.use(http.get(at(`/huginn/v1/admin/${kind}`), () => failure(403, 'forbidden')));
    await open(path);
    await screen.findByText('forbidden');
    screen.getByText('rqs_9');
  });

  test('a developer and a reader see only what their role may do', async () => {
    const view = await open(path, 'reader');
    await screen.findByRole('link', { name: first });
    expect(screen.queryByRole('button', { name: /^(Add|New)/ })).toBeNull();
    view.unmount();
    sessionStorage.clear();
    await open(path, 'developer');
    await screen.findByRole('link', { name: first });
    expect(screen.queryAllByRole('button', { name: /^Add/ })).toHaveLength(
      kind === 'names' ? 1 : 0,
    );
  });
});

test.each(['/providers/prv_1', '/models/mdl_1', '/names/nam_1'])(
  'a reader has no control that writes on %s',
  async (path) => {
    await open(path, 'reader');
    await screen.findByRole('navigation', { name: 'Trail' });
    if (path.startsWith('/models')) await screen.findAllByText('Holds now');
    expect(
      screen.queryAllByRole('button', { name: /^(Add|New|Edit|Delete|Move|Save)/ }),
    ).toHaveLength(0);
  },
);

describe('a provider and its secret', () => {
  test('is sent once and kept nowhere', async () => {
    server.use(
      http.post(at('/huginn/v1/admin/providers'), () => json({ ...provider, id: 'prv_1' }, 201)),
    );
    const { user, client } = await open('/providers');
    await user.click(await screen.findByRole('button', { name: 'Add provider' }));
    await user.click(screen.getByRole('combobox', { name: 'Driver' }));
    await user.click(screen.getByRole('option', { name: 'openai' }));
    type('Name', 'New');
    type('Address', 'http://10.0.0.1/v1');
    screen.getByText('Not encrypted: this address does not use https.');
    const field = screen.getByLabelText('Secret');
    expect(field.getAttribute('type')).toBe('password');
    expect(field.getAttribute('autocomplete')).toBe('new-password');
    type('Secret', SECRET);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(body()).toMatchObject({ driver: 'openai', secret: SECRET });
    expect(sent.filter((one) => one.body.includes(SECRET))).toHaveLength(1);
    expect(window.location.href).not.toContain(SECRET);
    expect(document.body.innerHTML).not.toContain(SECRET);
    expect(JSON.stringify({ ...sessionStorage, ...localStorage })).not.toContain(SECRET);
    const cached = [
      client
        .getQueryCache()
        .getAll()
        .map((q) => [q.queryKey, q.state.data]),
      client
        .getMutationCache()
        .getAll()
        .map((m) => m.state.variables),
    ];
    expect(JSON.stringify(cached)).not.toContain(SECRET);
  });

  test('a secret that a list answers never reaches the cache', async () => {
    server.use(list('providers', [{ ...provider, secret: SECRET }]));
    const { client } = await open('/providers');
    await screen.findByRole('link', { name: provider.name });
    const cached = client
      .getQueryCache()
      .getAll()
      .map((q) => q.state.data);
    expect(JSON.stringify(cached)).toContain('prv_1');
    expect(JSON.stringify(cached)).not.toContain(SECRET);
  });

  test('a refusal empties the field, and the next send has no old secret', async () => {
    server.use(
      http.post(at('/huginn/v1/admin/providers'), () =>
        failure(400, 'invalid_request', { field: 'name' }),
      ),
    );
    const { user } = await open('/providers');
    await user.click(await screen.findByRole('button', { name: 'Add provider' }));
    await user.click(screen.getByRole('combobox', { name: 'Driver' }));
    await user.click(screen.getByRole('option', { name: 'openai' }));
    type('Name', 'Taken');
    type('Secret', SECRET);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Name').getAttribute('aria-invalid')).toBe('true'),
    );
    expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe('Taken');
    expect(screen.getByLabelText<HTMLInputElement>('Secret').value).toBe('');
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save' }).disabled).toBe(true);
  });

  test.each(['https://api.example.test/v2', 'https://elsewhere.test/v1'])(
    'a change of the address to %s needs the secret again, said before sending',
    async (address) => {
      const { user } = await open('/providers/prv_1');
      await user.click(await screen.findByRole('button', { name: 'Edit' }));
      expect(screen.queryByText(/The address changed/)).toBeNull();
      type('Address', address);
      screen.getByText(/The address changed/);
      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save' }).disabled).toBe(true);
      type('Secret', SECRET);
      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save' }).disabled).toBe(false);
      expect(writes()).toHaveLength(0);
    },
  );

  test('the refusal that asks for the secret is shown at the field of the secret', async () => {
    server.use(
      http.patch(at('/huginn/v1/admin/providers/prv_1'), () =>
        failure(400, 'invalid_request', { field: 'secret' }),
      ),
    );
    const { user } = await open('/providers/prv_1');
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    type('Address', 'https://api.example.test/v2');
    type('Secret', SECRET);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Secret').getAttribute('aria-invalid')).toBe('true'),
    );
    expect(screen.getByLabelText('Address').getAttribute('aria-invalid')).not.toBe('true');
    expect(screen.getByLabelText<HTMLInputElement>('Secret').value).toBe('');
  });

  test('a change by somebody else is said, and the typed text stays', async () => {
    server.use(
      http.patch(at('/huginn/v1/admin/providers/prv_1'), () => failure(409, 'version_conflict')),
    );
    const { user } = await open('/providers/prv_1');
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    type('Name', 'Mine');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText(/Somebody else changed this\. What you typed is kept/);
    expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe('Mine');
    expect(body()).toMatchObject({ version: 4 });
    expect(body()).not.toHaveProperty('secret');
  });

  test('a replaced secret is in one request only, also after a refusal', async () => {
    server.use(
      http.patch(at('/huginn/v1/admin/providers/prv_1'), () => failure(409, 'version_conflict')),
    );
    const { user } = await open('/providers/prv_1');
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: /Replace the secret/ }));
    type('Secret', SECRET);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText(/Somebody else changed this/);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(body(0)).toHaveProperty('secret', SECRET);
    await waitFor(() => expect(writes()[1]!.body).not.toBe(''));
    expect(body(1)).not.toHaveProperty('secret');
  });

  test('a delete that is refused lists what uses it', async () => {
    server.use(
      http.delete(at('/huginn/v1/admin/providers/prv_1'), () =>
        failure(409, 'in_use', { used_by: [{ kind: 'route', id: 'rte_1' }] }),
      ),
    );
    const { user } = await open('/providers/prv_1');
    await user.click(await screen.findByRole('button', { name: `Delete ${provider.name}` }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: provider.name } });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await screen.findByText('route rte_1');
  });

  test('known models show proposed prices, which the member confirms', async () => {
    server.use(
      http.post(at('/huginn/v1/admin/providers/prv_1/models'), () =>
        json({ models: [], routes: [] }, 201),
      ),
    );
    const { user } = await open('/providers/prv_1');
    await screen.findByText('Proposed: Input tokens, $2.50 for 1000000, from 0 input tokens');
    expect(writes()).toHaveLength(0);
    await user.click(screen.getByRole('checkbox', { name: 'gpt-known' }));
    await user.click(screen.getByRole('button', { name: 'Add the models with these prices' }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(body()).toEqual({ models: ['gpt-known'] });
  });
});

async function newPrice() {
  const view = await open('/models/mdl_1');
  // The part, and the table in it.
  const [section] = await screen.findAllByRole('region', { name: /^Prices of gpt-one/ });
  await view.user.click(within(section!).getByRole('button', { name: 'New price' }));
  return view;
}

describe('prices', () => {
  test.each([
    ['0.075', 75_000],
    ['0.1', 100_000],
    ['8', 8_000_000],
    ['1000000', 1_000_000_000_000],
  ])('%s dollars for a million tokens is %i credits', async (typed, credits) => {
    server.use(http.post(at('/huginn/v1/admin/prices'), () => json(price('prc_4', '', 0), 201)));
    const { user } = await newPrice();
    type('Dollars for 1000000', typed);
    await user.click(screen.getByRole('button', { name: 'Confirm price' }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(body()).toEqual({
      provider_id: 'prv_1',
      upstream_model: 'gpt-one',
      unit: 'input_token',
      credits,
      per: 1_000_000,
      tier_from: 0,
    });
  });

  test('a value too fine for whole credits is refused with why', async () => {
    await newPrice();
    type('Dollars for 1000000', '0.0000001');
    screen.getByText(/at most six decimals/);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Confirm price' }).disabled).toBe(
      true,
    );
  });

  test('which price holds now and which comes', async () => {
    await open('/models/mdl_1');
    // The part, and the table in it.
    const [section] = await screen.findAllByRole('region', { name: /^Prices of gpt-one/ });
    const row = async (text: string) => (await within(section!).findByText(text)).closest('tr')!;
    within(await row('$2.00 for 1,000,000')).getByText('Holds now');
    within(await row('$1.00 for 1,000,000')).getByText('Held before');
    const coming = await row('$3.00 for 1,000,000');
    within(coming).getByText('Comes later');
    within(coming).getByRole('button', { name: 'Delete Input tokens' });
    expect(within(section!).getAllByRole('button', { name: /^Delete/ })).toHaveLength(1);
  });
});

describe('policies are saved with the versions they began from', () => {
  test('a model: the routes that changed', async () => {
    server.use(http.patch(at('/huginn/v1/admin/routes/:id'), () => new HttpResponse('{}')));
    const { user } = await open('/models/mdl_1');
    await user.click((await screen.findAllByRole('button', { name: /^Move .* down/ }))[0]!);
    await user.click(screen.getByRole('button', { name: 'Save the policy' }));
    await waitFor(() => expect(writes()).toHaveLength(2));
    const made = writes().map((w, i) => [w.path, body(i)]);
    expect(made.sort()).toEqual([
      ['/huginn/v1/admin/routes/rte_1', { priority: 2, weight: 100, version: 2 }],
      ['/huginn/v1/admin/routes/rte_2', { priority: 1, weight: 100, version: 2 }],
    ]);
  });

  test('a name: its chain in one write; a refusal keeps the draft', async () => {
    server.use(
      http.patch(at('/huginn/v1/admin/names/nam_1'), () => failure(409, 'version_conflict')),
    );
    const { user } = await open('/names/nam_1');
    await user.click(await screen.findByRole('combobox', { name: 'Policy' }));
    await user.click(screen.getByRole('option', { name: 'Cheapest' }));
    await user.click(screen.getByRole('button', { name: 'Review and save' }));
    await user.click(await screen.findByRole('button', { name: 'Choose: Cheapest' }));
    await screen.findByText(/saved this meanwhile\. Nothing of yours is written yet/);
    screen.getByText(/^Cost now/);
    expect(body()).toEqual({
      policy: 'cheapest',
      models: [{ model: 'mdl_1', priority: 100, weight: 100 }],
      version: 3,
    });
  });
});

/** A Huginn that keeps its rows: a change checks the version and gives a new one. */
function keeping() {
  const routes = [1, 2, 3].map((n) => route(`rte_${n}`, `gpt-${n}`, n));
  const rows = new Map<string, ModelRoute | Model>(routes.map((r) => [r.id, r]));
  rows.set(model.id, model);
  const failing = new Set(['rte_3']);
  const change = http.patch(at('/huginn/v1/admin/:kind/:id'), async ({ request, params }) => {
    const id = String(params.id);
    const sentBody = Object(await request.json());
    if (failing.delete(id)) return failure(503, 'unavailable');
    const was = rows.get(id)!;
    if (sentBody.version !== was.version) return failure(409, 'version_conflict');
    // Not the next number: the page has to take the version from the answer.
    const next = { ...was, ...sentBody, version: was.version + 5 };
    rows.set(id, next);
    return json(next);
  });
  server.use(
    change,
    http.get(at('/huginn/v1/admin/routes'), () =>
      json({ routes: routes.map((r) => rows.get(r.id)), next_cursor: null }),
    ),
    http.get(at('/huginn/v1/admin/models'), () => json({ models: [rows.get(model.id)] })),
  );
  return rows;
}

/** The first route goes last, so all three change, and the model's retries too. Then Save. */
async function saveHalf() {
  const rows = keeping();
  const view = await open('/models/mdl_1');
  await screen.findAllByRole('button', { name: /^Move / });
  const move = async () => {
    const first = screen
      .getAllByRole('listitem')
      .find((li) => li.closest('[aria-label="Candidates"]') && li.textContent?.includes('gpt-1'))!;
    await view.user.click(within(first).getByRole('button', { name: /down$/ }));
  };
  await move();
  await move();
  type('Retries', '3');
  const save = () => view.user.click(screen.getByRole('button', { name: 'Save the policy' }));
  await save();
  await screen.findByText('unavailable', { exact: false });
  return { rows, save };
}

const paths = () => writes().map((w) => w.path.replace('/huginn/v1/admin/', ''));

describe('a policy saved only in part', () => {
  test('says which routes are saved and that the rest is not', async () => {
    await saveHalf();
    screen.getByText(
      'Saved: Main <img src=x>: gpt-2. The rest of the policy is not saved. Save again to send it.',
    );
    screen.getByRole('button', { name: 'Save the policy' });
    expect(screen.getByLabelText<HTMLInputElement>('Retries').value).toBe('3');
  });

  test('Save again sends what is left, and ends well', async () => {
    const { rows, save } = await saveHalf();
    expect(paths()).toEqual(['routes/rte_2', 'routes/rte_3']);
    await save();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Save the policy' })).toBeNull(),
    );
    expect(paths().slice(2)).toEqual(['routes/rte_3', 'routes/rte_1', 'models/mdl_1']);
    expect(rows.get('rte_1')).toMatchObject({ priority: 3 });
    expect(rows.get('mdl_1')).toMatchObject({ retries: 3 });
    expect(screen.queryByText(/The rest of the policy is not saved/)).toBeNull();
  });

  test("somebody else's change in between stays and is a conflict", async () => {
    const { rows, save } = await saveHalf();
    rows.set('rte_3', { ...route('rte_3', 'gpt-3', 9), version: 40 });
    await save();
    await screen.findByText(/Somebody else changed this\. What you typed is kept/);
    expect(paths().slice(2)).toEqual(['routes/rte_3']);
    expect(rows.get('rte_3')).toMatchObject({ priority: 9, version: 40 });
    screen.getByText(/^Saved: Main <img src=x>: gpt-2\./);
  });
});

describe.each([
  ['routes', /^Prices of/],
  ['prices', /^Prices of gpt-one/],
] as const)('the %s of a model', (kind, region) => {
  test('loading, then shown', async () => {
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    server.use(
      http.get(at(`/huginn/v1/admin/${kind}`), async () => {
        await held;
        return json({
          [kind]: kind === 'routes' ? [route('rte_1', 'gpt-one', 1)] : [],
          next_cursor: null,
        });
      }),
    );
    await open('/models/mdl_1');
    await screen.findByRole('navigation', { name: 'Trail' });
    expect(screen.getAllByRole('status').length).toBeGreaterThan(0);
    if (kind === 'routes') expect(screen.queryByText(/^No route yet/)).toBeNull();
    else {
      // The routes are here, so the section of the prices is, and it is still waiting.
      await screen.findByRole('region', { name: region });
      expect(screen.getAllByRole('status').length).toBeGreaterThan(0);
      expect(screen.queryByText('No price yet.')).toBeNull();
    }
    release();
    await screen.findAllByRole('region', { name: region });
    await waitFor(() =>
      expect(screen.queryAllByRole('status').filter((one) => one.textContent)).toHaveLength(0),
    );
  });

  test('an error shows its code and request id', async () => {
    server.use(http.get(at(`/huginn/v1/admin/${kind}`), () => failure(403, 'forbidden')));
    await open('/models/mdl_1');
    expect((await screen.findAllByText('forbidden')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('rqs_9').length).toBeGreaterThan(0);
    expect(screen.queryByText(/^No (route|price) yet/)).toBeNull();
  });
});

describe('what is known now', () => {
  test('a model and a name show the cost of the cheapest way, and no other number', async () => {
    server.use(
      list('models', [{ ...model, policy: 'cheapest' }]),
      list('names', [{ ...named, policy: 'cheapest' }]),
      list('prices', [
        price('prc_in', '2021-01-01T00:00:00.000Z', 1_000_000),
        { ...price('prc_out', '2021-01-01T00:00:00.000Z', 1_000_000), unit: 'output_token' },
      ]),
    );
    const view = await open('/models/mdl_1');
    // Only the first route has a price: 1 credit a token, in and out.
    await screen.findByText('$0.002 for 1,000 tokens in and 1,000 out');
    screen.getByText('not known');
    view.unmount();
    await open('/names/nam_1');
    await screen.findByText('$0.002 for 1,000 tokens in and 1,000 out');
  });
});
