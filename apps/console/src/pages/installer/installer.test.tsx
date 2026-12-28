// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { http, HttpResponse } from 'msw';
import { I18nextProvider } from 'react-i18next';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import { createQueryClient } from '../../api/query';
import { createAuth } from '../../auth/oidc';
import { i18n } from '../../i18n';
import { Root } from '../../Root';
import { at, heimdall, signedIn } from '../../test/fake';

const { server, log } = heimdall();
// The toast library adds its sheet when it is imported; the installer must add none.
const atImport = document.querySelectorAll('style').length;

type Answer = () => Response | Promise<Response>;
let asked: string[] = [];
let writes: { route: string; body: unknown }[] = [];
let routes: Record<string, Answer>;

const json =
  (body: object, status = 200) =>
  () =>
    HttpResponse.json(body, { status });
const fail = (status: number, code: string, details?: object) =>
  json({ error: { code, message: `server: ${code}`, request_id: 'rqs_9', details } }, status);

const ids = [
  'owner',
  'base_address',
  'key_service',
  'object_store',
  'trace_store',
  'capture',
  'mail',
  'brand',
  'first_provider',
];
let state: 'fresh' | 'setup' | 'installed';
let done: string[];
let locked: string[];
let products: string[] | undefined;
const installation = () =>
  HttpResponse.json({
    state,
    version: '1',
    steps: Object.fromEntries(
      ids.map((id) => [id, { done: done.includes(id), at: null, locked: locked.includes(id) }]),
    ),
    required_missing: [],
    ...(products && { products }),
  });

const resource = (name: string, fields: object, last_test: object | null = null) => ({
  name,
  kind: 'setting',
  fields,
  status: 'ok',
  last_test,
});
const objectStore = {
  endpoint: 'https://s3.example.com',
  region: 'eu',
  bucket: 'odin',
  access_key: 'AK',
  secret_key: { is_set: true },
  path_style: true,
  conditional_writes: true,
};
const traceStore = {
  endpoint: 'ch:9440',
  user: 'odin',
  password: { is_set: true },
  secure: true,
};
const mail = {
  host: 'smtp.example.com',
  port: 587,
  user: 'm',
  password: { is_set: false },
  encryption: 'starttls',
  from_address: 'a@example.com',
  from_name: 'Odin',
};
let fields: { object_store: object; trace_store: object; mail: object };
let lastTest: object | null;

const setting = (name: string, value: unknown, more: object = {}) => ({
  name,
  product: name.split('.')[0],
  type: 'text',
  value,
  default: null,
  limits: { min: null, max: null, allowed: null, format: null, max_items: null },
  write_role: 'owner',
  locked: false,
  is_set: value !== null,
  version: 3,
  updated_by: null,
  updated_at: null,
  ...more,
});
let settings: ReturnType<typeof setting>[];
let capture: Answer;

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  document.documentElement.lang = 'en';
});
beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
  log.role = 'owner';
  asked = [];
  writes = [];
  routes = {};
  state = 'setup';
  done = ['owner'];
  locked = [];
  products = undefined;
  lastTest = null;
  fields = { object_store: objectStore, trace_store: traceStore, mail };
  settings = [
    setting('odin.brand.name', 'Odin', { version: 0 }),
    setting('odin.brand.logo_url', ''),
    setting('odin.brand.color', `#${'4f46e5'}`, { version: 7 }),
  ];
  capture = () => HttpResponse.json(setting('saga.capture', null, { version: 0 }));
  server.use(
    http.all(at('/*'), async ({ request }) => {
      const url = new URL(request.url);
      if (!/^\/(odin\/|heimdall\/v1\/)/.test(url.pathname)) return undefined;
      const route = `${request.method} ${url.pathname}`;
      asked.push(route);
      if (request.method !== 'GET') {
        const text = await request.text();
        writes.push({ route, body: text ? JSON.parse(text) : undefined });
      }
      const own = routes[route];
      if (own) return own();
      if (route === 'GET /odin/v1/install') return installation();
      if (route === 'GET /odin/v1/resources') {
        return HttpResponse.json({
          resources: Object.entries(fields).map(([name, of]) => resource(name, of, lastTest)),
        });
      }
      if (route === 'GET /odin/v1/settings') return HttpResponse.json({ settings });
      if (route === 'GET /odin/v1/settings/saga.capture') return capture();
      if (route === 'GET /odin/v1/alerts') {
        return HttpResponse.json({ alerts: [], next_cursor: null });
      }
      if (route === 'GET /odin/v1/brand') return new HttpResponse(null, { status: 404 });
      if (request.method !== 'GET') return HttpResponse.json({ ok: true, notes: {} });
      return new HttpResponse(null, { status: 404 });
    }),
  );
});
afterEach(() => {
  server.resetHandlers();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute('data-theme');
});
afterAll(() => server.close());

async function show(who: 'owner' | 'nobody' | 'admin' | 'stranger' = 'owner', path = '/') {
  log.role = who === 'stranger' ? undefined : who === 'nobody' ? 'owner' : who;
  window.history.replaceState(null, '', `/console${path}`);
  const went: string[] = [];
  const found =
    who === 'nobody'
      ? { auth: createAuth({ go: (url) => went.push(url), locks: undefined }), went }
      : await signedIn();
  const client = createQueryClient();
  const user = userEvent.setup();
  const view = render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <Root auth={found.auth} />
      </QueryClientProvider>
    </I18nextProvider>,
  );
  return { ...view, user, client, went: found.went, auth: found.auth };
}

const title = () => screen.findByRole('heading', { level: 1, name: 'Set up Odin' });
/** What a step asks, by the name of the step in these tests. */
const asks: Record<string, string> = {
  'Base address': 'Can people reach Odin here?',
  'Key service': 'Is the key service kept safe?',
  'Object store': 'Where should files be kept?',
  'Trace store': 'Where should traces be kept?',
  'What is kept': 'What should be kept of each call?',
  Mail: 'Which server sends the mail?',
  Brand: 'How should Odin look to people?',
  'First provider': 'Which provider answers the first call?',
  Done: 'Ready to open the console?',
  Owner: 'Who owns this installation?',
};
const step = (name: string) => screen.findByRole('heading', { level: 2, name: asks[name] ?? name });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
/** The way on that saves nothing. */
const onward = /^(Go on|Keep as it is|Do this later)$/;
const box = (name: string) => screen.getByLabelText(name);

/** Opens setup at a step: the required ones before it are done. */
async function setup(id: string, name: string) {
  const at = ids.indexOf(id);
  done = [...new Set([...done, ...ids.slice(0, at < 0 ? ids.length : at)])];
  const view = await show();
  if (id === 'mail' || id === 'first_provider') {
    const next = id === 'mail' ? 'Brand' : 'Done';
    await step(next);
    // The row of buttons is drawn anew when the form has been read.
    if (next === 'Brand') await screen.findByLabelText('Name');
    await view.user.click(button('Back'));
  }
  await step(name);
  return view;
}
const form = async (label: string) => void (await screen.findByLabelText(label));

describe('what is shown', () => {
  for (const path of ['/', '/users', '/traces?from=1', '/no/such']) {
    test(`fresh shows the first owner at ${path}`, async () => {
      state = 'fresh';
      const { went } = await show('nobody', path);
      await title();
      expect(box('Setup code')).toBeTruthy();
      expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
      expect(went).toEqual([]);
    });
    test(`setup shows the steps at ${path}`, async () => {
      await show('owner', path);
      await step('Base address');
      expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
    });
    test(`installed never shows the installer at ${path}`, async () => {
      state = 'installed';
      await show('owner', path);
      await screen.findByRole('navigation', { name: 'Main' });
      expect(screen.queryByText('Set up Odin')).toBeNull();
    });
  }

  test('a request that fails opens no installer and locks nobody out', async () => {
    routes['GET /odin/v1/install'] = fail(500, 'internal_error');
    await show('owner', '/members');
    await screen.findByRole('navigation', { name: 'Main' });
    expect(screen.queryByText('Set up Odin')).toBeNull();
    screen.getByText('Odin does not answer.', { exact: false });
    state = 'fresh';
    delete routes['GET /odin/v1/install'];
    // The next answer says that nothing is installed: then the installer takes over.
    await screen.findByRole('heading', { level: 1, name: 'Set up Odin' }, { timeout: 8000 });
  }, 15_000);

  test('with no session and no answer yet nobody is sent to sign in', async () => {
    state = 'fresh';
    routes['GET /odin/v1/install'] = fail(500, 'internal_error');
    const { user, went } = await show('nobody', '/users');
    await screen.findByRole('heading', { level: 1, name: 'Waiting for Odin' });
    expect(went).toEqual([]);
    delete routes['GET /odin/v1/install'];
    await user.click(button('Try again'));
    await title();
    expect(went).toEqual([]);
  });

  test('with no session, an installed one that answers late sends to sign in', async () => {
    state = 'installed';
    routes['GET /odin/v1/install'] = fail(500, 'internal_error');
    const { user, went } = await show('nobody', '/users');
    await screen.findByRole('heading', { level: 1, name: 'Waiting for Odin' });
    delete routes['GET /odin/v1/install'];
    await user.click(button('Try again'));
    await waitFor(() => expect(went).toHaveLength(1));
  });

  test('nobody signed in is told who must, and is sent only by the button', async () => {
    const { user, went, auth } = await show('nobody');
    const signIn = vi.spyOn(auth, 'signIn');
    await screen.findByText(/The owner must sign in/);
    expect(signIn).not.toHaveBeenCalled();
    expect(went).toEqual([]);
    expect(asked).toEqual(['GET /odin/v1/install']);
    await user.click(button('Sign in'));
    await waitFor(() => expect(went[0]).toContain('/heimdall/authorize?'));
  });

  for (const who of ['admin', 'stranger'] as const) {
    test(`a signed-in ${who} is not given the steps`, async () => {
      const { user, went } = await show(who);
      await screen.findByText(/you are not the owner/);
      expect(screen.queryByRole('list', { name: 'Steps' })).toBeNull();
      expect(asked).toEqual(['GET /odin/v1/install']);
      await user.click(button('Sign in as someone else'));
      await waitFor(() => expect(went[0]).toContain('/heimdall/logout'));
    });
  }
});

const owner = {
  'Setup code': ' ABCD-EFGH-JKLM-NPQR-STUV ',
  'Email address': 'ada@example.com',
  'Display name': 'Ada',
  Password: 'correct horse battery',
};
async function fill(user: ReturnType<typeof userEvent.setup>, values = owner) {
  for (const [label, value] of Object.entries(values)) {
    await user.clear(box(label));
    if (value) await user.type(box(label), value);
  }
  await user.click(button('Create the owner'));
}
const FIRST = 'POST /heimdall/v1/install/first-owner';

describe('products that are off', () => {
  test('their steps are neither named nor counted', async () => {
    routes['GET /odin/v1/install'] = () =>
      HttpResponse.json({
        state: 'setup',
        version: '1',
        products: ['heimdall', 'odin', 'muninn'],
        steps: {},
      });
    await show();
    await title();
    const list = await screen.findByRole('list', { name: 'Steps' });
    // Ten with the owner, without what is kept and the first provider.
    expect(within(list).getAllByRole('listitem')).toHaveLength(8);
    expect(within(list).queryByText(/What is kept|First provider/)).toBeNull();
    expect(screen.getAllByText(/^Step 2 of 8/).length).toBeGreaterThan(0);
    expect(asked.some((route) => route.includes('saga'))).toBe(false);
  });
});

describe('the first owner', () => {
  beforeEach(() => void (state = 'fresh'));

  test('sends the four values, starts sign-in, and keeps the code and password nowhere', async () => {
    const printed = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
      vi.spyOn(console, level),
    );
    routes[FIRST] = () => new HttpResponse(null, { status: 204 });
    const { user, client, went, container } = await show('nobody');
    await title();
    await fill(user);
    await waitFor(() => expect(went[0]).toContain('/heimdall/authorize?'));
    expect(writes).toEqual([
      {
        route: FIRST,
        body: {
          setup_code: 'ABCD-EFGH-JKLM-NPQR-STUV',
          email: 'ada@example.com',
          password: 'correct horse battery',
          display_name: 'Ada',
        },
      },
    ]);
    const kept = JSON.stringify([
      { ...window.sessionStorage },
      { ...window.localStorage },
      window.location.href,
      went,
      client
        .getQueryCache()
        .getAll()
        .map((query) => [query.queryKey, query.state]),
      client
        .getMutationCache()
        .getAll()
        .map((mutation) => mutation.state),
      printed.flatMap((spy) => spy.mock.calls.map(String)),
      container.innerHTML,
      [...document.querySelectorAll('input')].map((input) => input.value),
    ]);
    expect(kept).not.toContain('ABCD-EFGH');
    expect(kept).not.toContain('correct horse');
  });

  test('empties the form after a success', async () => {
    routes[FIRST] = () => new HttpResponse(null, { status: 204 });
    const reset = vi.spyOn(HTMLFormElement.prototype, 'reset');
    const { user } = await show('nobody');
    await title();
    await fill(user);
    await screen.findByText('The owner is made. Sign in to go on.');
    expect(reset).toHaveBeenCalledOnce();
    expect(document.querySelector('input')).toBeNull();
  });

  const refusals = [
    [
      403,
      'setup_code_invalid',
      undefined,
      'Setup code',
      'The setup code is wrong or was already used.',
    ],
    [
      400,
      'invalid_request',
      { field: 'email' },
      'Email address',
      'This email address is not accepted.',
    ],
    [
      400,
      'invalid_request',
      { field: 'display_name' },
      'Display name',
      'This display name is not accepted.',
    ],
    [400, 'invalid_request', { field: 'password' }, 'Password', 'This password is not accepted'],
  ] as const;
  for (const [status, code, details, label, words] of refusals) {
    test(`says ${code} at ${label}`, async () => {
      routes[FIRST] = fail(status, code, details);
      const { user, went } = await show('nobody');
      await title();
      await fill(user);
      await waitFor(() => expect(box(label).getAttribute('aria-invalid')).toBe('true'));
      const described = box(label).getAttribute('aria-describedby')!.split(' ');
      expect(described.map((id) => document.getElementById(id)?.textContent).join()).toContain(
        words,
      );
      expect(went).toEqual([]);
    });
  }

  test('says that there is an owner, and offers sign-in', async () => {
    routes[FIRST] = fail(409, 'owner_exists');
    const { user, went } = await show('nobody');
    await title();
    await fill(user);
    expect((await screen.findByRole('alert')).textContent).toContain('already has an owner');
    await user.click(button('Sign in'));
    await waitFor(() => expect(went[0]).toContain('/heimdall/authorize?'));
  });

  test('says too many tries in words', async () => {
    routes[FIRST] = fail(429, 'rate_limited');
    const { user } = await show('nobody');
    await title();
    await fill(user);
    expect((await screen.findByRole('alert')).textContent).toContain('Too many requests');
  });

  test('asks nothing while a field is empty or the password is short', async () => {
    const { user } = await show('nobody');
    await title();
    await fill(user, {
      'Setup code': '',
      'Email address': '',
      'Display name': '',
      Password: 'short',
    });
    for (const words of [
      'Enter the setup code.',
      'Enter your email address.',
      'Enter a display name.',
    ])
      expect(screen.getByText(words)).toBeTruthy();
    expect(screen.getByText('4 fields need your attention.')).toBeTruthy();
    expect(
      screen.getByText(/Use 10 to 256 characters\./, { selector: '[role=alert] span' }),
    ).toBeTruthy();
    expect(writes).toEqual([]);
  });
});

describe('base address and key service', () => {
  const CHECK = 'POST /odin/v1/install/check-address';

  test('checks the address, tells a failure by its cause, and the pass', async () => {
    routes[CHECK] = fail(422, 'resource_test_failed', { cause: 'timeout' });
    const { user } = await setup('base_address', 'Base address');
    await user.click(button('Test'));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'did not answer in 10 seconds',
    );
    delete routes[CHECK];
    done.push('base_address');
    await user.click(button('Test'));
    await screen.findByText(/^The test passed\./);
    expect(writes).toEqual([
      { route: CHECK, body: undefined },
      { route: CHECK, body: undefined },
    ]);
  });

  test('tests the key service and saves only a ticked warning', async () => {
    const { user } = await setup('key_service', 'Key service');
    await user.click(button('Test'));
    await screen.findByText(/^The test passed\./);
    await user.click(button('Save and go on'));
    expect(screen.getByText('Tick the warning to go on.')).toBeTruthy();
    expect(writes).toEqual([{ route: 'POST /odin/v1/resources/key_service/test', body: {} }]);
    await user.click(box('I have read this warning'));
    done.push('key_service');
    await user.click(button('Save and go on'));
    const heading = await step('Object store');
    expect(document.activeElement).toBe(heading);
    expect(writes[1]).toEqual({
      route: 'POST /odin/v1/install/steps/key_service_warning',
      body: { done: true },
    });
  });
});

const TEST = 'POST /odin/v1/resources/object_store/test';
const PUT = 'PUT /odin/v1/resources/object_store';
const stored = {
  endpoint: 'https://s3.example.com',
  region: 'eu',
  bucket: 'odin',
  access_key: 'AK',
  path_style: true,
};
const objects = async () => {
  const view = await setup('object_store', 'Object store');
  await form('Bucket');
  return view;
};

describe('the resources', () => {
  test('a saved secret is only "set", and is not sent unless typed', async () => {
    const { user, container } = await objects();
    expect(screen.getByText('Saved, hidden')).toBeTruthy();
    expect(container.querySelector('input[type=password]')).toBeNull();
    await user.click(button('Test'));
    await screen.findByText(/^The test passed\./);
    await user.click(button('Save and go on'));
    await step('Trace store');
    expect(writes).toEqual([
      { route: TEST, body: stored },
      { route: PUT, body: stored },
    ]);
  });

  test('a typed secret is sent', async () => {
    const { user } = await objects();
    await user.click(screen.getByRole('button', { name: /Replace$/ }));
    await user.type(box('Secret key'), 's3cret');
    await user.click(button('Save and go on'));
    await step('Trace store');
    expect(writes).toEqual([{ route: PUT, body: { ...stored, secret_key: 's3cret' } }]);
  });

  test('another place asks for the secret again, and going back drops what was typed', async () => {
    const { user } = await objects();
    await user.clear(box('Address'));
    await user.type(box('Address'), 'https://other.example.com');
    expect(
      screen.getAllByText('The place changed, so type the secret again.').length,
    ).toBeGreaterThan(0);
    await user.click(button('Save and go on'));
    await user.click(button('Test'));
    expect(writes).toEqual([]);
    expect(box('Secret key').getAttribute('aria-invalid')).toBe('true');
    await user.type(box('Secret key'), 'typed');
    await user.clear(box('Address'));
    await user.type(box('Address'), 'https://s3.example.com');
    expect(screen.getByText('Saved, hidden')).toBeTruthy();
    await user.click(button('Save and go on'));
    await step('Trace store');
    expect(writes).toEqual([{ route: PUT, body: stored }]);
  });

  test('another place with the secret typed sends both', async () => {
    const { user } = await objects();
    await user.click(box('Put the bucket in the path'));
    await user.clear(box('Bucket'));
    await user.type(box('Bucket'), 'two');
    await user.type(box('Secret key'), 'again');
    await user.click(button('Test'));
    await screen.findByText(/^The test passed\./);
    expect(writes).toEqual([
      { route: TEST, body: { ...stored, bucket: 'two', path_style: false, secret_key: 'again' } },
    ]);
  });

  test('says the cause of a refused test, and of the last one', async () => {
    lastTest = { at: '2026-12-22T00:00:00Z', ok: false, cause: 'no_address' };
    routes[PUT] = fail(422, 'resource_test_failed', { cause: 'wrong_credentials' });
    const { user } = await objects();
    expect(screen.getByText(/^The name does not resolve/)).toBeTruthy();
    await user.click(button('Save and go on'));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'did not accept the name or the secret',
    );
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(asks['Object store']);
  });

  test('ties a refused value to its field', async () => {
    routes[PUT] = fail(400, 'setting_invalid', { name: 'odin.resource.object_store.bucket' });
    const { user } = await objects();
    await user.click(button('Save and go on'));
    await waitFor(() => expect(box('Bucket').getAttribute('aria-invalid')).toBe('true'));
  });

  test('a conflict is told and the step is read anew', async () => {
    routes[PUT] = fail(409, 'version_conflict', { version: 4 });
    const { user } = await objects();
    await user.type(box('Region'), '-mine');
    fields.object_store = { ...objectStore, region: 'theirs' };
    await user.click(button('Save and go on'));
    await screen.findByText(/Someone else changed this/);
    await waitFor(() => expect((box('Region') as HTMLInputElement).value).toBe('theirs'));
    expect(asked.filter((route) => route === 'GET /odin/v1/resources')).toHaveLength(2);
  });

  test('saves the trace store', async () => {
    const { user } = await setup('trace_store', 'Trace store');
    await form('User');
    await user.type(box('User'), '2');
    await user.click(button('Save and go on'));
    await step('What is kept');
    expect(writes).toEqual([
      {
        route: 'PUT /odin/v1/resources/trace_store',
        body: { endpoint: 'ch:9440', user: 'odin2', secure: true },
      },
    ]);
  });

  test('saves mail with the port as a number, and asks for a password after another encryption', async () => {
    fields.mail = { ...mail, password: { is_set: true } };
    const { user } = await setup('mail', 'Mail');
    await form('Host');
    await user.click(box('TLS'));
    await user.click(button('Save and go on'));
    expect(writes).toEqual([]);
    await user.type(box('Password'), 'pw');
    await user.clear(box('Port'));
    await user.click(button('Save and go on'));
    expect(screen.getByText('Use a whole number from 1 to 65535.')).toBeTruthy();
    await user.type(box('Port'), '465');
    await user.click(button('Save and go on'));
    await step('Brand');
    expect(writes).toEqual([
      {
        route: 'PUT /odin/v1/resources/mail',
        body: {
          host: 'smtp.example.com',
          port: 465,
          user: 'm',
          password: 'pw',
          encryption: 'tls',
          from_address: 'a@example.com',
          from_name: 'Odin',
        },
      },
    ]);
  });

  test('mail and the first provider can be skipped', async () => {
    const { user } = await setup('mail', 'Mail');
    await form('Host');
    await user.click(button('Do this later'));
    await step('Brand');
    await form('Name');
    await user.click(button(onward));
    await step('First provider');
    expect(screen.getByText(/come with Huginn/)).toBeTruthy();
    await user.click(button('Go on'));
    await step('Done');
    expect(writes).toEqual([]);
  });
});

describe('what the deployment set', () => {
  const lock = (...names: string[]) =>
    settings.push(...names.map((name) => setting(name, 'x', { locked: true })));

  test('a locked step cannot be changed', async () => {
    locked = ['object_store'];
    done = ['owner', 'base_address', 'key_service', 'object_store'];
    lock(
      ...Object.keys(stored)
        .concat('secret_key')
        .map((f) => `odin.resource.object_store.${f}`),
    );
    const view = await show();
    await step('Trace store');
    await form('User');
    await view.user.click(button('Back'));
    await form('Bucket');
    for (const label of ['Address', 'Region', 'Bucket', 'Access key', 'Secret key']) {
      expect((box(label) as HTMLInputElement).disabled).toBe(true);
    }
    expect((box('Put the bucket in the path') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Save and go on' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Replace$/ })).toBeNull();
    await view.user.type(box('Bucket'), 'z{Enter}');
    await view.user.click(button('Test'));
    await screen.findByText(/^The test passed\./);
    expect(writes).toEqual([{ route: TEST, body: {} }]);
  });

  test('a locked field is left out of what is sent', async () => {
    lock('odin.resource.object_store.bucket', 'odin.resource.object_store.secret_key');
    const { user } = await objects();
    expect((box('Bucket') as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: /Replace$/ })).toBeNull();
    await user.click(button('Save and go on'));
    await step('Trace store');
    const body = Object.fromEntries(Object.entries(stored).filter(([field]) => field !== 'bucket'));
    expect(writes).toEqual([{ route: PUT, body }]);
  });

  test('a locked address, key service and brand offer no write', async () => {
    locked = ['base_address', 'key_service', 'brand'];
    const view = await show();
    await step('Base address');
    expect(screen.getByText(/deployment set this step/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Test' })).toBeNull();
    await view.user.click(button(onward));
    await step('Key service');
    expect(screen.queryByRole('button', { name: 'Test' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save and go on' })).toBeNull();
    for (const name of ['Object store', 'Trace store', 'What is kept', 'Mail', 'Brand']) {
      await view.user.click(screen.getByRole('button', { name: onward }));
      await step(name);
    }
    await form('Name');
    expect((box('Name') as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Save and go on' })).toBeNull();
    expect(writes).toEqual([]);
  });
});

const CAPTURE = 'PUT /odin/v1/settings/saga.capture';

describe('what is kept', () => {
  test('nothing is chosen beforehand, and the choice is written with its version', async () => {
    capture = () =>
      HttpResponse.json(setting('saga.capture', 'facts', { is_set: false, version: 0 }));
    const { user } = await setup('capture', 'What is kept');
    const radios = await screen.findAllByRole('radio');
    expect(radios.map((radio) => radio.getAttribute('aria-checked'))).toEqual(['false', 'false']);
    await user.click(button('Save and go on'));
    expect(screen.getByText('Choose one.')).toBeTruthy();
    expect(writes).toEqual([]);
    await user.click(box(/^Facts and content/ as unknown as string));
    await user.click(button('Save and go on'));
    await step('Mail');
    expect(writes).toEqual([{ route: CAPTURE, body: { value: 'content', if_version: 0 } }]);
  });

  test('says that the deployment must set it while it is not declared', async () => {
    capture = fail(404, 'setting_unknown');
    await setup('capture', 'What is kept');
    await screen.findByText(/The deployment must set saga\.capture/);
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save and go on' })).toBeNull();
  });

  test('a locked choice cannot be changed', async () => {
    capture = () => HttpResponse.json(setting('saga.capture', 'facts', { locked: true }));
    locked = ['capture'];
    done = ['owner', 'base_address', 'key_service', 'object_store', 'trace_store', 'capture'];
    const { user } = await show();
    await step('Brand');
    await form('Name');
    await user.click(button('Back'));
    await form('Host');
    await user.click(button('Back'));
    const radios = await screen.findAllByRole('radio');
    expect(radios.every((radio) => (radio as HTMLButtonElement).disabled)).toBe(true);
    expect(screen.queryByRole('button', { name: 'Save and go on' })).toBeNull();
  });

  test('a conflict is told and read anew', async () => {
    routes[CAPTURE] = fail(409, 'version_conflict', { version: 5 });
    const { user } = await setup('capture', 'What is kept');
    await user.click((await screen.findAllByRole('radio'))[0]!);
    capture = () => HttpResponse.json(setting('saga.capture', 'content', { version: 5 }));
    await user.click(button('Save and go on'));
    await screen.findByText(/Someone else changed this/);
    await waitFor(() =>
      expect(screen.getAllByRole('radio')[1]!.getAttribute('aria-checked')).toBe('true'),
    );
    delete routes[CAPTURE];
    await user.click(button('Save and go on'));
    await step('Mail');
    expect(writes[1]).toEqual({ route: CAPTURE, body: { value: 'content', if_version: 5 } });
  });
});

const CONFIRM = 'POST /odin/v1/install/steps/brand';

describe('the brand and the end', () => {
  test('writes what changed with its version, then confirms', async () => {
    const { user } = await setup('brand', 'Brand');
    await form('Name');
    await user.clear(box('Name'));
    await user.type(box('Name'), 'Acme');
    await user.click(button('Save and go on'));
    await step('First provider');
    expect(writes).toEqual([
      { route: 'PUT /odin/v1/settings/odin.brand.name', body: { value: 'Acme', if_version: 0 } },
      { route: CONFIRM, body: { done: true } },
    ]);
  });

  test('a brand conflict is told, read anew, and not confirmed', async () => {
    routes['PUT /odin/v1/settings/odin.brand.color'] = fail(409, 'version_conflict');
    const { user } = await setup('brand', 'Brand');
    await form('Name');
    await user.type(box(/^Colour/ as unknown as string), '0');
    settings[2] = setting('odin.brand.color', `#${'000000'}`, { version: 8 });
    await user.click(button('Save and go on'));
    await screen.findByText(/Someone else changed this/);
    await waitFor(() =>
      expect((box(/^Colour/ as unknown as string) as HTMLInputElement).value).toBe(`#${'000000'}`),
    );
    expect(writes.map((write) => write.route)).not.toContain(CONFIRM);
  });

  test('a refused finish lists the missing steps as links', async () => {
    routes['POST /odin/v1/install/finish'] = fail(409, 'install_step_missing', {
      missing: ['object_store', 'capture'],
    });
    const { user } = await setup('done', 'Done');
    await user.click(button('Finish'));
    const list = await screen.findByRole('list', { name: 'Steps that are not ready' });
    expect(
      within(list)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Files', 'What is kept']);
    await user.click(within(list).getByRole('link', { name: 'Files' }));
    expect(document.activeElement).toBe(await step('Object store'));
  });

  test('after finish the state is asked anew and the console opens on the first call', async () => {
    routes['POST /odin/v1/install/finish'] = () => {
      state = 'installed';
      return HttpResponse.json({ state });
    };
    const { user } = await setup('done', 'Done');
    await user.click(button('Finish'));
    await screen.findByRole('navigation', { name: 'Main' });
    expect(window.location.pathname).toBe('/console/start');
    expect(writes).toEqual([{ route: 'POST /odin/v1/install/finish', body: undefined }]);
  });

  test.each([
    ['fails', fail(503, 'unavailable')],
    ['is slow', () => new Promise<Response>(() => {})],
  ] as const)(
    'a read after finish that %s is asked again until the console opens',
    async (_, answer) => {
      routes['POST /odin/v1/install/finish'] = () => {
        state = 'installed';
        routes['GET /odin/v1/install'] = answer;
        return HttpResponse.json({ state });
      };
      const { user } = await setup('done', 'Done');
      const reads = () => asked.filter((one) => one === 'GET /odin/v1/install').length;
      const before = reads();
      await user.click(button('Finish'));
      await waitFor(() => expect(reads()).toBeGreaterThan(before + 1), { timeout: 15_000 });
      expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
      delete routes['GET /odin/v1/install'];
      await screen.findByRole('navigation', { name: 'Main' }, { timeout: 15_000 });
    },
    40_000,
  );

  test('without huginn finish opens the overview, and the step before says so', async () => {
    products = ['heimdall', 'odin', 'saga', 'muninn'];
    routes['POST /odin/v1/install/finish'] = () => {
      state = 'installed';
      return HttpResponse.json({ state });
    };
    const { user } = await setup('done', 'Done');
    screen.getByText(/After Finish the console opens on the overview/);
    await user.click(button('Finish'));
    await screen.findByRole('navigation', { name: 'Main' });
    expect(window.location.pathname).toBe('/console/');
    expect(screen.queryByText('This part is not installed.')).toBeNull();
  });

  test('can be done by the keyboard alone', async () => {
    const { user } = await setup('capture', 'What is kept');
    await screen.findAllByRole('radio');
    await user.tab();
    while (document.activeElement?.getAttribute('role') !== 'radio') await user.tab();
    await user.keyboard(' ');
    while (document.activeElement?.textContent !== 'Save and go on') await user.tab();
    await user.keyboard('{Enter}');
    // The step first: the focus is read once it is there, however long the save takes.
    const mail = await step('Mail');
    expect(document.activeElement).toBe(mail);
    expect(writes).toEqual([{ route: CAPTURE, body: { value: 'facts', if_version: 0 } }]);
  });
});

async function clean() {
  const found = await axe.run(document.body, {
    rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
  });
  expect(found.violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([]);
  expect(document.querySelectorAll('style')).toHaveLength(atImport);
}

describe.each(['light', 'dark'])('axe, %s', (theme) => {
  beforeEach(() => window.localStorage.setItem('odin.theme', theme));
  const themed = () => expect(document.documentElement.dataset['theme']).toBe(theme);

  test('the first owner, with refusals', async () => {
    state = 'fresh';
    const { user } = await show('nobody');
    await title();
    await clean();
    await user.click(button('Create the owner'));
    await clean();
    themed();
  });

  test('who must sign in', async () => {
    await show('nobody');
    await screen.findByText(/The owner must sign in/);
    await clean();
  });

  test('not the owner', async () => {
    await show('admin');
    await screen.findByText(/you are not the owner/);
    await clean();
  });

  test('every step', async () => {
    done = ['owner'];
    const { user } = await show();
    const names = ['Base address', 'Key service', 'Object store', 'Trace store'];
    names.push('What is kept', 'Mail', 'Brand', 'First provider', 'Done');
    for (const [index, name] of names.entries()) {
      if (index > 0) {
        await user.click(screen.getByRole('button', { name: onward }));
      }
      await step(name);
      await waitFor(() => expect(screen.queryByText('Loading')).toBeNull());
      await clean();
    }
    themed();
  }, 30_000);
});

describe('a proof of who is here, after more than 10 minutes', () => {
  const guarded = (route: string) => {
    let proved = false;
    routes[route] = () =>
      proved
        ? HttpResponse.json({ ok: true, notes: {} })
        : fail(403, 'forbidden', { reason: 'sign_in_again' })();
    routes['GET /heimdall/v1/me'] = json({ id: 'usr_1', email: 'owner@example.com' });
    routes['GET /heimdall/v1/me/proof'] = json({ proven_at: null, ways: ['password'] });
    routes['POST /heimdall/v1/me/proof'] = () => {
      proved = true;
      return new HttpResponse(null, { status: 204 });
    };
  };
  const confirm = async (user: Awaited<ReturnType<typeof show>>['user'], words: string) => {
    const asks = await screen.findByRole('dialog', { name: 'Confirm that it is you' });
    within(asks).getByText(words);
    await user.type(await within(asks).findByLabelText('Password'), 'mine{Enter}');
  };
  const sentTo = (route: string) => writes.filter((one) => one.route === route);

  test('the object store is saved after it, with what was typed', async () => {
    const route = 'PUT /odin/v1/resources/object_store';
    guarded(route);
    const { user } = await setup('object_store', 'Object store');
    await user.type(await screen.findByLabelText('Bucket'), '2');
    await user.click(button('Save and go on'));
    await confirm(user, 'Bucket: odin2');
    await step('Trace store');
    expect(sentTo(route)).toHaveLength(2);
    expect(sentTo(route)[1]).toEqual(sentTo(route)[0]);
  });

  test('so is what is kept of each call', async () => {
    const route = 'PUT /odin/v1/settings/saga.capture';
    guarded(route);
    const { user } = await setup('capture', 'What is kept');
    await user.click((await screen.findAllByRole('radio'))[0]!);
    await user.click(button('Save and go on'));
    await screen.findByRole('dialog', { name: 'Confirm that it is you' });
    await user.type(await screen.findByLabelText('Password'), 'mine{Enter}');
    await waitFor(() => expect(sentTo(route)).toHaveLength(2));
    expect(sentTo(route)[1]).toEqual(sentTo(route)[0]);
  });

  test('the window that finished a sign-in for another one says so', async () => {
    const other = new BroadcastChannel('odin.signin');
    other.onmessage = ({ data }) => data?.url && other.postMessage({ taken: 'abc' });
    window.history.replaceState(null, '', '/console/callback?code=c&state=abc');
    render(
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={createQueryClient()}>
          <Root auth={createAuth({ go: () => {}, locks: undefined })} />
        </QueryClientProvider>
      </I18nextProvider>,
    );
    await screen.findByRole('heading', { name: 'You are signed in' });
    other.close();
  });
});
