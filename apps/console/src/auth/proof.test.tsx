// @vitest-environment jsdom
// A write that wants a recent proof of who is here, against a stand-in for Odin, which looks into the
// token, and one for Heimdall, whose new tokens say when somebody proved it.
import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import { api } from '../api/client';
import { holdsText } from '../shell/held';
import { at, heimdall } from '../test/fake';
import { accessible, around, failure, json, show } from '../test/render';
import { REFRESH_KEY } from './oidc';

const { server, log } = heimdall();
const PASSWORD = 'correct horse';
const SECRET = 'typed-secret-value';
// One of the app and one for a lost phone.
const CODES = ['123456', 'k7mq2-xw9pd'];

const sent: { method: string; path: string; body: string; token: string; key: string }[] = [];
server.events.on('request:start', ({ request }) => {
  const url = new URL(request.url);
  const entry = {
    method: request.method,
    path: url.pathname + url.search,
    body: '',
    token: request.headers.get('authorization') ?? '',
    key: request.headers.get('idempotency-key') ?? '',
  };
  sent.push(entry);
  void request
    .clone()
    .text()
    .then((body) => (entry.body = body));
});
const of = (method: string, path: string) =>
  sent.filter((one) => one.method === method && one.path.startsWith(path));

/** What the token of a request says, as Odin reads it. */
const says = (request: Request): Record<string, unknown> => {
  const part = request.headers.get('authorization')?.split('.')[1] ?? '';
  return JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
};

let refusal: object;
let ways: string[];
let me: object;
let neverEnough: boolean;
const guarded =
  (answer: () => Response) =>
  ({ request }: { request: Request }) =>
    says(request)['proven'] && !neverEnough ? answer() : failure(403, 'forbidden', refusal);

const none = { min: null, max: null, allowed: null, format: null, max_items: null };
const setting = (name: string, type: string, value: unknown, more: object = {}) => ({
  name,
  product: name.split('.')[0],
  type,
  value,
  default: value,
  limits: none,
  write_role: 'admin',
  locked: false,
  is_set: false,
  version: 3,
  updated_by: null,
  updated_at: null,
  ...more,
});
let settings: ReturnType<typeof setting>[];
let region: string;

interface Popup {
  opener: unknown;
  location: { replace: (url: string) => void };
  close: () => void;
}
let popups: { popup: Popup; url: string; closed: boolean }[];
let isBlocked: boolean;

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
  Object.assign(log, { renewals: [], revoked: [], issued: [], next: 1, sub: 'usr_1', claims: {} });
  sent.length = 0;
  popups = [];
  isBlocked = false;
  neverEnough = false;
  refusal = {
    reason: 'sign_in_again',
    proof_at: 'https://evil.example/take',
    help: 'server words',
  };
  ways = ['password', 'link_by_command'];
  me = { id: 'usr_1', email: 'ada@example.com' };
  region = 'eu';
  settings = [
    setting('odin.events.keep_days', 'number', 500),
    setting('odin.later.text', 'text', 'x'),
    setting('odin.later.secret', 'secret', null, { is_set: true }),
    setting('odin.net.allow_private', 'bool', false),
    setting('odin.later.list', 'list', ['one', 'two']),
    setting('odin.later.map', 'map', { red: '1', blue: '2' }),
    setting('heimdall.signin.password.enabled', 'bool', true),
    setting('heimdall.signin.passkey.enabled', 'bool', true),
    setting('heimdall.token.attribute_names', 'list', ['team']),
  ];
  vi.spyOn(window, 'open').mockImplementation(() => {
    if (isBlocked) return null;
    const entry = { url: '', closed: false } as (typeof popups)[number];
    entry.popup = {
      opener: window,
      location: { replace: (url) => void (entry.url = url) },
      close: () => void (entry.closed = true),
    };
    popups.push(entry);
    return entry.popup as unknown as Window;
  });
  server.use(
    ...around(),
    http.get(at('/heimdall/v1/me'), () => json(me)),
    http.get(at('/heimdall/v1/me/proof'), () => json({ proven_at: null, ways })),
    http.post(at('/heimdall/v1/me/proof'), async ({ request }) => {
      const body = (await request.json()) as { password?: string; code?: string };
      if (body.password !== PASSWORD && !CODES.includes(body.code ?? ''))
        return failure(401, 'invalid_credentials');
      log.claims = { proven: true };
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(at('/odin/v1/settings'), () => json({ settings })),
    http.put(
      at('/odin/v1/settings/:name'),
      guarded(() => json({})),
    ),
    http.delete(
      at('/odin/v1/settings/:name'),
      guarded(() => json({})),
    ),
    http.get(at('/odin/v1/resources'), () =>
      json({
        resources: [
          {
            name: 'object_store',
            kind: 'setting',
            fields: {
              endpoint: 'https://s3.example.com',
              region,
              bucket: 'odin',
              access_key: 'AK',
              secret_key: { is_set: true },
              path_style: true,
            },
            status: 'ok',
            last_test: null,
          },
        ],
      }),
    ),
    http.put(
      at('/odin/v1/resources/:name'),
      guarded(() => json({ ok: true })),
    ),
    http.get(at('/odin/v1/webhooks'), () => json({ webhooks: [] })),
    http.post(
      at('/odin/v1/webhooks'),
      guarded(() => json({ id: 'whk_1', secret: 'whsec' }, 201)),
    ),
  );
});
afterEach(() => {
  server.resetHandlers();
  vi.restoreAllMocks();
});
afterAll(() => server.close());

const TITLE = 'Confirm that it is you';
const STILL = 'The server still asks for a proof';
const dialog = (name = TITLE) => screen.findByRole('dialog', { name });
const gone = (name = TITLE) =>
  waitFor(() => expect(screen.queryByRole('dialog', { name })).toBeNull());
const press = (inside: HTMLElement, name: string) => within(inside).getByRole('button', { name });
const inWindow = async (inside: HTMLElement) => {
  const button = press(inside, 'Sign in again in a new window');
  await waitFor(() => expect(button.matches(':disabled')).toBe(false));
  return button;
};

type User = Awaited<ReturnType<typeof show>>['user'];

/** Changes the days and saves them. */
async function saveDays(user: User) {
  const group = await screen.findByRole('group', { name: 'Days events are kept' });
  const box = within(group).getByRole('spinbutton');
  await user.clear(box);
  await user.type(box, '90');
  await user.tab();
  await user.click(within(group!).getByRole('button', { name: /^Save/ }));
  return box;
}

/** What the window sends back when somebody has signed in there. */
async function comeBack(url: string, more: { callback?: string } = {}) {
  const to = new URL(url);
  log.nonce = to.searchParams.get('nonce') ?? '';
  const id = to.searchParams.get('state');
  const channel = new BroadcastChannel('odin.signin');
  const word = new Promise<string>((resolve) => {
    channel.onmessage = ({ data }) => {
      if (data?.taken === id) resolve('taken');
      if (data?.failed === id) resolve('failed');
    };
  });
  await act(async () => {
    channel.postMessage({ url: more.callback ?? at(`/console/callback?code=c&state=${id}`) });
    await word;
  });
  channel.close();
  return word;
}

const stored = () =>
  JSON.stringify([
    { ...window.sessionStorage },
    { ...window.localStorage },
    window.location.href,
    document.cookie,
  ]);

describe('the password', () => {
  test('proves it, and the same write goes out once more with the new token', async () => {
    const printed = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
      vi.spyOn(console, level),
    );
    const { user } = await show(log, '/settings', 'admin');
    await saveDays(user);
    const asks = await dialog();
    // Whose password, and for what.
    await within(asks).findByText('ada@example.com');
    within(asks).getByText('Days events are kept: 90');
    const field = await within(asks).findByLabelText('Password');
    expect(field.getAttribute('type')).toBe('password');
    expect(field.getAttribute('autocomplete')).toBe('current-password');
    expect(document.activeElement).toBe(field);
    await accessible();

    await user.type(field, `${PASSWORD}{Enter}`);
    await gone();
    const path = '/odin/v1/settings/odin.events.keep_days';
    await waitFor(() => expect(of('PUT', path)).toHaveLength(2));
    const [first, second] = of('PUT', path);
    expect(second?.body).toBe(first?.body);
    expect(JSON.parse(second?.body ?? '')).toEqual({ value: 90, if_version: 3 });
    expect(second?.token).not.toBe(first?.token);
    expect(first?.key).toMatch(/./);
    expect(second?.key).toMatch(/./);
    expect(second?.key).not.toBe(first?.key);
    // No window, and the password went to the one place, also where the server names another.
    expect(popups).toEqual([]);
    const holding = sent.filter((one) => (one.body + one.path).includes(PASSWORD));
    expect(holding.map((one) => one.path)).toEqual(['/heimdall/v1/me/proof']);
    expect(stored() + JSON.stringify(printed.map((one) => one.mock.calls))).not.toContain(PASSWORD);
  });

  test('what was typed on the page counts as saved, although the last press was in the dialog', async () => {
    const { user } = await show(log, '/settings', 'admin');
    const group = await screen.findByRole('group', { name: 'odin.later.text' });
    const box = within(group).getByRole('textbox');
    await user.type(box, 'y');
    await user.click(within(group!).getByRole('button', { name: /^Save/ }));
    const field = await within(await dialog()).findByLabelText('Password');
    expect(holdsText()).toBe(true);
    await user.type(field, `${PASSWORD}{Enter}`);
    await gone();
    await waitFor(() => expect(holdsText()).toBe(false));
    expect(box.isConnected).toBe(true);
  });

  test('a wrong one is said at the field, is sent once, and ends no session', async () => {
    const { user } = await show(log, '/settings', 'admin');
    await saveDays(user);
    const asks = await dialog();
    const field = await within(asks).findByLabelText<HTMLInputElement>('Password');
    await user.type(field, 'wrong{Enter}');
    await within(asks).findByText('The password is wrong.');
    expect(of('POST', '/heimdall/v1/me/proof')).toHaveLength(1);
    expect(log.renewals).toEqual(['refresh-0']);
    expect(field.value).toBe('');
    expect(document.activeElement).toBe(field);
    expect(of('PUT', '/odin/')).toHaveLength(1);
    await user.type(field, `${PASSWORD}{Enter}`);
    await gone();
    await waitFor(() => expect(of('PUT', '/odin/')).toHaveLength(2));
  });

  test('too many tries say how long the wait may be', async () => {
    server.use(
      http.post(at('/heimdall/v1/me/proof'), () =>
        failure(429, 'rate_limited', { retry_after: 900 }),
      ),
    );
    const { user } = await show(log, '/settings', 'admin');
    await saveDays(user);
    const asks = await dialog();
    await user.type(await within(asks).findByLabelText('Password'), `${PASSWORD}{Enter}`);
    await within(asks).findByText(/Try again in up to 15 minutes/);
  });

  test('a code can be chosen in its place, and nothing typed goes over to it', async () => {
    ways = ['password', 'code', 'link_by_command'];
    const { user } = await show(log, '/settings', 'admin');
    await saveDays(user);
    const asks = await dialog();
    const password = () => within(asks).findByLabelText('Password', { selector: 'input' });
    await user.type(await password(), 'half');
    await user.click(within(asks).getByRole('radio', { name: /Code/ }));
    const code = within(asks).getByRole<HTMLInputElement>('textbox');
    expect(code.value).toBe('');
    expect(code.getAttribute('autocomplete')).toBe('one-time-code');
    await user.type(code, '123456{Enter}');
    await gone();
    expect(of('POST', '/heimdall/v1/me/proof')[0]?.body).toBe('{"code":"123456"}');
    await waitFor(() => expect(of('PUT', '/odin/')).toHaveLength(2));
  });

  test('a recovery code proves it too, and a phone gives letters for it', async () => {
    ways = ['code'];
    const { user } = await show(log, '/settings', 'admin');
    await saveDays(user);
    const asks = await dialog();
    const code = await within(asks).findByLabelText(/recovery code/);
    expect(code.getAttribute('inputmode')).toBeNull();
    await user.type(code, 'k7mq2-xw9pd{Enter}');
    await gone();
    expect(of('POST', '/heimdall/v1/me/proof')[0]?.body).toBe('{"code":"k7mq2-xw9pd"}');
    await waitFor(() => expect(of('PUT', '/odin/')).toHaveLength(2));
  });

  test('is not asked for where nobody can be named', async () => {
    me = { id: 'usr_2', email: 'eve@example.com' };
    const { user } = await show(log, '/settings', 'admin');
    await saveDays(user);
    const asks = await dialog();
    await inWindow(asks);
    await within(asks).findByRole('list');
    expect(within(asks).queryByLabelText('Password')).toBeNull();
    expect(within(asks).queryByText('eve@example.com')).toBeNull();
  });
});

describe('giving up', () => {
  test('sends nothing, keeps what was typed and says why', async () => {
    const { user } = await show(log, '/settings', 'admin');
    const box = await saveDays(user);
    const asks = await dialog();
    await user.keyboard('{Escape}');
    expect(asks.isConnected).toBe(true);
    await user.click(press(asks, 'Cancel'));
    await gone();
    await screen.findByText(/Your sign-in is too old for this/);
    expect(box.getAttribute('value') ?? '').toBe('90');
    expect(of('PUT', '/odin/')).toHaveLength(1);
    expect(of('POST', '/heimdall/v1/me/proof')).toHaveLength(0);
  });

  test('a password that is still on its way then sends no write', async () => {
    let answer = () => {};
    server.use(
      http.post(at('/heimdall/v1/me/proof'), async () => {
        await new Promise<void>((resolve) => (answer = resolve));
        log.claims = { proven: true };
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user } = await show(log, '/settings', 'admin');
    await saveDays(user);
    const asks = await dialog();
    await user.type(await within(asks).findByLabelText('Password'), `${PASSWORD}{Enter}`);
    await waitFor(() => expect(of('POST', '/heimdall/v1/me/proof')).toHaveLength(1));
    await user.click(press(asks, 'Cancel'));
    await act(async () => answer());
    await waitFor(() => expect(log.renewals).toHaveLength(2));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(of('PUT', '/odin/')).toHaveLength(1);
  });
});

describe('the second refusal', () => {
  test('asks nobody again and shows the ways out', async () => {
    neverEnough = true;
    ways = ['password', 'link_by_mail', 'link_by_command', 'by_magic'];
    const { user } = await show(log, '/settings', 'admin');
    const box = await saveDays(user);
    await user.type(await within(await dialog()).findByLabelText('Password'), `${PASSWORD}{Enter}`);
    const still = await dialog(STILL);
    await within(still).findByText(/ask for the link on the sign-in page/);
    within(still).getByText(/heimdall password-link/);
    expect(within(still).getAllByRole('listitem')).toHaveLength(3);
    await accessible();
    expect(of('PUT', '/odin/')).toHaveLength(2);
    expect(popups).toEqual([]);
    await user.click(press(still, 'Close'));
    await gone(STILL);
    expect(box.getAttribute('value') ?? '').toBe('90');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('a Heimdall that is too old says so, and nobody is asked for anything', async () => {
    refusal = { reason: 'heimdall_too_old', help: 'x' };
    const { user } = await show(log, '/settings', 'admin');
    await saveDays(user);
    await screen.findByText(/Upgrade Heimdall first/);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(of('PUT', '/odin/')).toHaveLength(1);
  });
});

describe('the window', () => {
  const open = async () => {
    ways = ['passkey', 'link_by_command'];
    const view = await show(log, '/settings', 'admin');
    await saveDays(view.user);
    const asks = await dialog();
    await view.user.click(await inWindow(asks));
    await within(asks).findByText(/The sign-in is open in another window/);
    return { ...view, asks, popup: popups[0]! };
  };

  test('asks for the credentials, and the same person sends the write once', async () => {
    const { popup } = await open();
    const to = new URL(popup.url);
    expect(to.origin + to.pathname).toBe(at('/heimdall/authorize'));
    expect(to.searchParams.get('prompt')).toBe('login');
    expect(popup.popup.opener).toBeNull();
    // The state and its verifier are in no storage, and so not in the copy that the window gets.
    expect(stored()).not.toContain(to.searchParams.get('state'));
    log.claims = { proven: true };
    expect(await comeBack(popup.url)).toBe('taken');
    await gone();
    expect(popup.closed).toBe(true);
    await waitFor(() => expect(of('PUT', '/odin/')).toHaveLength(2));
    const kept = window.sessionStorage.getItem(REFRESH_KEY);
    expect(kept).toBe('refresh-2');
    // It is heard once.
    const channel = new BroadcastChannel('odin.signin');
    channel.postMessage({
      url: at(`/console/callback?code=c&state=${to.searchParams.get('state')}`),
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    channel.close();
    expect(of('PUT', '/odin/')).toHaveLength(2);
  });

  test('another person changes nothing here, and their session is ended', async () => {
    const { popup, asks, user } = await open();
    log.sub = 'usr_2';
    log.claims = { proven: true };
    expect(await comeBack(popup.url)).toBe('failed');
    await within(asks).findByText(/Someone else signed in/);
    expect(of('PUT', '/odin/')).toHaveLength(1);
    expect(window.sessionStorage.getItem(REFRESH_KEY)).toBe('refresh-1');
    await waitFor(() => expect(log.revoked).toEqual(['refresh-2']));
    await api('GET', '/odin/v1/settings');
    expect(sent.at(-1)?.token).toBe(`Bearer ${log.issued[0]}`);
    // The next try is a sign-in of its own.
    log.sub = 'usr_1';
    await user.click(await inWindow(asks));
    expect(popups).toHaveLength(2);
    expect(popups[1]!.url).not.toBe(popup.url);
    await comeBack(popups[1]!.url);
    await gone();
    await waitFor(() => expect(of('PUT', '/odin/')).toHaveLength(2));
  });

  test('a message with another state, address or a token is not heard', async () => {
    const { popup } = await open();
    const state = new URL(popup.url).searchParams.get('state');
    const heard: unknown[] = [];
    const channel = new BroadcastChannel('odin.signin');
    channel.onmessage = ({ data }) => heard.push(data);
    for (const data of [
      { url: at('/console/callback?code=c&state=guess') },
      { url: at('/console/callback?code=c') },
      { url: `https://evil.example/console/callback?code=c&state=${state}` },
      { url: at(`/console/other?code=c&state=${state}`) },
      { url: 'not an address' },
      { access_token: 'x', state },
      { taken: state },
      null,
    ]) {
      channel.postMessage(data);
    }
    window.postMessage({ url: at(`/console/callback?code=c&state=${state}`) }, '*');
    await new Promise((resolve) => setTimeout(resolve, 100));
    channel.close();
    expect(heard).toEqual([]);
    expect(log.issued).toHaveLength(1);
    expect(of('PUT', '/odin/')).toHaveLength(1);
  });

  test('the right state from another origin is not heard', async () => {
    // Node does not say where a message comes from, as a browser does. This one does.
    const all = new Set<Channel>();
    class Channel {
      onmessage: ((event: { data: unknown; origin: string }) => void) | null = null;
      constructor() {
        all.add(this);
      }
      postMessage() {}
      close() {
        all.delete(this);
      }
    }
    vi.stubGlobal('BroadcastChannel', Channel);
    try {
      const { popup } = await open();
      const state = new URL(popup.url).searchParams.get('state');
      const data = { url: at(`/console/callback?code=c&state=${state}`) };
      const say = (origin: string) => all.forEach((one) => one.onmessage?.({ data, origin }));
      say('https://evil.example');
      say('null');
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(log.issued).toHaveLength(1);
      log.claims = { proven: true };
      log.nonce = '';
      say(window.location.origin);
      await gone();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test('a sign-in that Heimdall refuses says so and can be tried again', async () => {
    const { popup, asks } = await open();
    const state = new URL(popup.url).searchParams.get('state');
    const callback = at(`/console/callback?error=access_denied&state=${state}`);
    expect(await comeBack(popup.url, { callback })).toBe('failed');
    await within(asks).findByText(/The sign-in did not work\. Nothing was sent/);
    await inWindow(asks);
    expect(of('PUT', '/odin/')).toHaveLength(1);
  });

  test('one that the browser blocks is said, and the button stays', async () => {
    isBlocked = true;
    ways = ['passkey', 'link_by_command'];
    const { user } = await show(log, '/settings', 'admin');
    await saveDays(user);
    const asks = await dialog();
    await user.click(await inWindow(asks));
    await within(asks).findByText(/The browser blocked the window/);
    isBlocked = false;
    await user.click(await inWindow(asks));
    await within(asks).findByText(/The sign-in is open in another window/);
    expect(popups).toHaveLength(1);
  });

  test('a session that ends meanwhile leaves the page until the person is back', async () => {
    const { popup, asks } = await open();
    server.use(
      http.post(at('/heimdall/token'), () =>
        HttpResponse.json({ error: 'invalid_grant' }, { status: 400 }),
      ),
      http.get(at('/odin/v1/later'), () => failure(401, 'invalid_token')),
    );
    await act(() => api('GET', '/odin/v1/later').catch(() => {}));
    expect(asks.isConnected).toBe(true);
    expect(screen.queryByRole('dialog', { name: 'Your session ended' })).toBeNull();
    server.resetHandlers();
    server.use(
      ...around(),
      http.get(at('/odin/v1/settings'), () => json({ settings })),
      http.put(at('/odin/v1/settings/:name'), () => json({})),
    );
    await comeBack(popup.url);
    await gone();
    await waitFor(() => expect(of('PUT', '/odin/')).toHaveLength(2));
  });
});

describe('at the same time', () => {
  /** Holds the answers to a write until it is told to go on. */
  const slow = (name: string) => {
    const doors: ((answer: Response) => void)[] = [];
    server.use(
      http.put(
        at(`/odin/v1/settings/${name}`),
        () => new Promise<Response>((resolve) => doors.push(resolve)),
      ),
    );
    return doors;
  };
  const no = () => failure(403, 'forbidden', refusal);
  const flip = async (user: User, name: string) =>
    user.click(await screen.findByRole('switch', { name }));

  test('two refused writes are asked for once, and both are sent', async () => {
    settings.push(setting('odin.later.flag', 'bool', false));
    const first = slow('odin.net.allow_private');
    const second = slow('odin.later.flag');
    const { user } = await show(log, '/settings', 'admin');
    await flip(user, 'Allow addresses of the private network');
    await flip(user, 'odin.later.flag');
    await waitFor(() => expect([first.length, second.length]).toEqual([1, 1]));
    await act(async () => {
      first[0]!(no());
      second[0]!(no());
    });
    const asks = await dialog();
    await within(asks).findByText('Allow addresses of the private network: On');
    await within(asks).findByText('odin.later.flag: On');
    await user.type(await within(asks).findByLabelText('Password'), `${PASSWORD}{Enter}`);
    await gone();
    await waitFor(() => expect([first.length, second.length]).toEqual([2, 2]));
    expect(of('POST', '/heimdall/v1/me/proof')).toHaveLength(1);
    await act(async () => {
      first[1]!(json({}));
      second[1]!(json({}));
    });
  });

  test('the second refusal of one does not hide the question for the other', async () => {
    settings.push(setting('odin.later.flag', 'bool', false));
    const first = slow('odin.net.allow_private');
    const second = slow('odin.later.flag');
    const { user } = await show(log, '/settings', 'admin');
    await flip(user, 'Allow addresses of the private network');
    await flip(user, 'odin.later.flag');
    await waitFor(() => expect([first.length, second.length]).toEqual([1, 1]));
    await act(async () => first[0]!(no()));
    await user.type(await within(await dialog()).findByLabelText('Password'), `${PASSWORD}{Enter}`);
    await waitFor(() => expect(first).toHaveLength(2));
    await act(async () => second[0]!(no()));
    const asks = await dialog();
    await act(async () => first[1]!(no()));
    expect(await dialog()).toBe(asks);
    await user.click(press(asks, 'Cancel'));
    await gone();
    await waitFor(() =>
      expect(screen.getByRole('switch', { name: 'odin.later.flag' }).matches(':disabled')).toBe(
        false,
      ),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(second).toHaveLength(1);
  });

  const inTheWindow = async (offered = ['passkey', 'link_by_command']) => {
    ways = offered;
    const view = await show(log, '/settings', 'admin');
    await saveDays(view.user);
    const asks = await dialog();
    await view.user.click(await inWindow(asks));
    return { ...view, asks, url: popups[0]!.url };
  };

  test('an old renewal that fails does not end the session that came back', async () => {
    const { url } = await inTheWindow();
    let fail = () => {};
    server.use(
      http.get(at('/odin/v1/later'), () => failure(401, 'invalid_token')),
      http.post(at('/heimdall/token'), async ({ request }) => {
        const form = new URLSearchParams(await request.clone().text());
        if (form.get('grant_type') !== 'refresh_token') return undefined;
        await new Promise<void>((resolve) => (fail = resolve));
        return HttpResponse.json({ error: 'invalid_grant' }, { status: 400 });
      }),
    );
    void api('GET', '/odin/v1/later').catch(() => {});
    await waitFor(() => expect(of('POST', '/heimdall/token').length).toBe(2));
    log.claims = { proven: true };
    const back = comeBack(url);
    await waitFor(() => expect(of('POST', '/heimdall/token').length).toBe(3));
    await new Promise((resolve) => setTimeout(resolve, 50));
    fail();
    expect(await back).toBe('taken');
    await gone();
    await waitFor(() => expect(of('PUT', '/odin/')).toHaveLength(2));
    expect(of('PUT', '/odin/')[1]?.token).toBe(`Bearer ${log.issued.at(-1)}`);
    expect(window.sessionStorage.getItem(REFRESH_KEY)).toBe('refresh-2');
    expect(screen.queryByRole('dialog', { name: 'Your session ended' })).toBeNull();
  });

  test('a password sent meanwhile does not put the old session over the one that came back', async () => {
    const { url, user, asks } = await inTheWindow(['password', 'passkey', 'link_by_command']);
    let fail: (() => void) | undefined;
    server.use(
      http.get(at('/odin/v1/later'), () => failure(401, 'invalid_token')),
      http.post(at('/heimdall/token'), async ({ request }) => {
        const form = new URLSearchParams(await request.clone().text());
        if (form.get('grant_type') !== 'refresh_token' || fail) return undefined;
        await new Promise<void>((resolve) => (fail = resolve));
        return failure(429, 'rate_limited');
      }),
    );
    void api('GET', '/odin/v1/later').catch(() => {});
    await waitFor(() => expect(fail).toBeDefined());
    log.claims = { proven: true };
    // Not by comeBack: the page has to draw and take the password while this one waits.
    const to = new URL(url);
    log.nonce = to.searchParams.get('nonce') ?? '';
    const channel = new BroadcastChannel('odin.signin');
    channel.postMessage({
      url: at(`/console/callback?code=c&state=${to.searchParams.get('state')}`),
    });
    await waitFor(() => expect(of('POST', '/heimdall/token').length).toBe(3));
    await user.type(within(asks).getByLabelText('Password'), `${PASSWORD}{Enter}`);
    await waitFor(() => expect(of('POST', '/heimdall/v1/me/proof')).toHaveLength(1));
    // Both now wait for the one renewal.
    await new Promise((resolve) => setTimeout(resolve, 50));
    fail?.();
    await gone();
    await waitFor(() => expect(of('PUT', '/odin/')).toHaveLength(2));
    channel.close();
    // The session of the window is the one that is held, or it is ended. It is never forgotten.
    const held = window.sessionStorage.getItem(REFRESH_KEY) ?? '';
    expect([held, ...log.revoked]).toContain('refresh-2');
  });

  /** The exchange of the window's code, held until it is told to go on. */
  const slowExchange = () => {
    const door = { open: () => {} };
    server.use(
      http.post(at('/heimdall/token'), async ({ request }) => {
        const form = new URLSearchParams(await request.clone().text());
        if (form.get('grant_type') !== 'refresh_token')
          await new Promise<void>((resolve) => (door.open = resolve));
        return undefined;
      }),
    );
    return door;
  };
  const arrive = async (url: string) => {
    const to = new URL(url);
    log.nonce = to.searchParams.get('nonce') ?? '';
    const channel = new BroadcastChannel('odin.signin');
    channel.postMessage({
      url: at(`/console/callback?code=c&state=${to.searchParams.get('state')}`),
    });
    await waitFor(() => expect(of('POST', '/heimdall/token')).toHaveLength(2));
    channel.close();
  };

  test('a cancel while the window comes back sends nothing and ends that session', async () => {
    const door = slowExchange();
    const { url, user, asks } = await inTheWindow();
    await arrive(url);
    await user.click(press(asks, 'Cancel'));
    await gone();
    log.claims = { proven: true };
    door.open();
    // An error that nobody catches would fail this run.
    await waitFor(() => expect(log.revoked).toEqual(['refresh-2']));
    expect(of('PUT', '/odin/')).toHaveLength(1);
    expect(window.sessionStorage.getItem(REFRESH_KEY)).toBe('refresh-1');
  });

  test('whoever leaves the page sends nothing more from it', async () => {
    const door = slowExchange();
    const { url, unmount } = await inTheWindow();
    await arrive(url);
    unmount();
    expect(popups[0]!.closed).toBe(true);
    door.open();
    await waitFor(() => expect(log.revoked).toEqual(['refresh-2']));
    expect(of('PUT', '/odin/')).toHaveLength(1);
  });
});

describe('every page that writes such a thing', () => {
  const confirm = async (user: User, words: string[]) => {
    const asks = await dialog();
    for (const word of words) within(asks).getByText(word);
    expect(asks.textContent).not.toContain(SECRET);
    await user.type(await within(asks).findByLabelText('Password'), `${PASSWORD}{Enter}`);
    await gone();
  };

  test('a secret and a reset of a setting', async () => {
    const { user } = await show(log, '/settings', 'admin');
    const group = await screen.findByRole('group', { name: 'odin.later.secret' });
    await user.click(within(group).getByRole('button', { name: /Replace/ }));
    await user.type(group.querySelector('input[type=password]')!, SECRET);
    await user.click(within(group!).getByRole('button', { name: /^Save/ }));
    await confirm(user, ['odin.later.secret: a new value, not shown here']);
    const path = '/odin/v1/settings/odin.later.secret';
    await waitFor(() => expect(of('PUT', path)).toHaveLength(2));
    expect(JSON.parse(of('PUT', path)[1]?.body ?? '')).toEqual({ value: SECRET, if_version: 3 });
    expect(stored()).not.toContain(SECRET);
  });

  test('a setting that goes back to its default', async () => {
    settings = [setting('odin.events.keep_days', 'number', 90, { default: 500 })];
    const { user } = await show(log, '/settings', 'admin');
    await user.click(await screen.findByRole('button', { name: /^Reset/ }));
    await confirm(user, ['Days events are kept: back to the default']);
    const path = '/odin/v1/settings/odin.events.keep_days?if_version=3';
    await waitFor(() => expect(of('DELETE', path)).toHaveLength(2));
  });

  test('a resource keeps its form and its secret, whatever is read meanwhile', async () => {
    const { user, client } = await show(log, '/resources', 'owner');
    const bucket = await screen.findByLabelText('Bucket');
    await user.type(bucket, '-new');
    await user.click(screen.getByRole('button', { name: /Replace/ }));
    const secret = document.querySelector('input[type=password]')!;
    await user.type(secret, SECRET);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const asks = await dialog();
    within(asks).getByText('Bucket: odin-new');
    within(asks).getByText('Secret key: a new value, not shown here');
    region = 'elsewhere';
    await act(() => client.refetchQueries());
    expect(bucket.isConnected && secret.isConnected).toBe(true);

    await user.click(press(asks, 'Cancel'));
    await gone();
    expect(bucket.isConnected && secret.isConnected).toBe(true);
    expect((bucket as HTMLInputElement).value).toBe('odin-new');
    expect((secret as HTMLInputElement).value).toBe(SECRET);

    // The write sends every field, so somebody else's change is said before it is replaced.
    screen.getByText(/Someone else saved other values/);
    screen.getByRole('button', { name: 'Show the values of now' });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await confirm(user, ['Region: eu', 'Bucket: odin-new']);
    await waitFor(() => expect(of('PUT', '/odin/v1/resources/object_store')).toHaveLength(3));
    const body = JSON.parse(of('PUT', '/odin/v1/resources/object_store')[2]?.body ?? '');
    expect(body).toMatchObject({ bucket: 'odin-new', region: 'eu', secret_key: SECRET });
    // Saved, so the form shows what the server has now.
    await waitFor(() => expect(bucket.isConnected).toBe(false));
    expect(screen.getByLabelText<HTMLInputElement>('Region').value).toBe('elsewhere');
    expect(stored()).not.toContain(SECRET);
  });

  test('a resource that somebody else changed can be shown as it is now', async () => {
    const { user } = await show(log, '/resources', 'owner');
    await user.type(await screen.findByLabelText('Bucket'), '-new');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const asks = await dialog();
    expect(screen.queryByText(/Someone else saved other values/)).toBeNull();
    region = 'elsewhere';
    // The page reads it again by itself when the write was not sent.
    await user.click(press(asks, 'Cancel'));
    await gone();
    await user.click(await screen.findByRole('button', { name: 'Show the values of now' }));
    expect(screen.getByLabelText<HTMLInputElement>('Region').value).toBe('elsewhere');
    expect(screen.getByLabelText<HTMLInputElement>('Bucket').value).toBe('odin');
    expect(screen.queryByText(/Someone else saved other values/)).toBeNull();
  });

  test('the ways to sign in: a switch, which gets the focus back', async () => {
    const { user } = await show(log, '/signin', 'owner');
    const toggle = await screen.findByRole('switch', { name: 'Passkey' });
    await user.click(toggle);
    await confirm(user, ['Passkey: Off']);
    await waitFor(() =>
      expect(of('PUT', '/odin/v1/settings/heimdall.signin.passkey.enabled')).toHaveLength(2),
    );
    await waitFor(() => expect(document.activeElement).toBe(toggle));
  });

  test('the attributes keep what was typed when somebody else changed them', async () => {
    const { user, client } = await show(log, '/signin', 'owner');
    const box = await screen.findByRole('textbox', { name: /Attributes/ });
    await user.type(box, 'floor{Enter}');
    await user.click(screen.getByRole('button', { name: 'Save attributes' }));
    const asks = await dialog();
    within(asks).getByText(/, added: floor$/);
    settings = settings.map((one) =>
      one.name === 'heimdall.token.attribute_names' ? { ...one, value: ['x'], version: 4 } : one,
    );
    await act(() => client.refetchQueries());
    await user.click(press(asks, 'Cancel'));
    await gone();
    expect(box.isConnected).toBe(true);
    screen.getByText('floor');
  });

  const hook = (enabled: boolean, types = ['heimdall.user.']) => ({
    id: 'whk_1',
    url: 'https://hooks.example.test',
    url_shortened: false,
    types,
    enabled,
    failing_since: null,
    may_reach_inside: false,
    version: 2,
    created_by: 'usr_1',
    created_at: '2026-12-01T10:00:00Z',
  });
  const withHook = (enabled: boolean, types?: string[]) =>
    server.use(
      http.get(at('/odin/v1/webhooks'), () => json({ webhooks: [hook(enabled, types)] })),
      http.patch(
        at('/odin/v1/webhooks/:id'),
        guarded(() => json(hook(true))),
      ),
      http.delete(
        at('/odin/v1/webhooks/:id'),
        guarded(() => new HttpResponse(null, { status: 204 })),
      ),
      http.post(
        at('/odin/v1/webhooks/:id/secret'),
        guarded(() => json({ secret: 'whsec_new' })),
      ),
    );

  test.each([
    ['list', 'two', ['one']],
    ['map', 'blue', { red: '1' }],
  ])('a setting that is a %s: an entry that is taken away is named', async (kind, entry, left) => {
    const { user } = await show(log, '/settings', 'admin');
    const name = `odin.later.${kind}`;
    // The first is the whole setting; a map has a group of its own inside it.
    const [group] = await screen.findAllByRole('group', { name });
    await user.click(within(group!).getByRole('button', { name: `Remove ${entry}` }));
    await user.click(within(group!).getByRole('button', { name: /^Save/ }));
    await confirm(user, [`${name}, removed: ${entry}`]);
    await waitFor(() => expect(of('PUT', `/odin/v1/settings/${name}`)).toHaveLength(2));
    const body = of('PUT', `/odin/v1/settings/${name}`)[1]?.body ?? '';
    expect(JSON.parse(body)).toEqual({ value: left, if_version: 3 });
  });

  test('a webhook: an event type that is taken away is named', async () => {
    withHook(true, ['heimdall.user.', 'odin.alert.']);
    const { user } = await show(log, '/webhooks', 'admin');
    const remove = await screen.findByRole('button', { name: 'Remove odin.alert.' });
    await user.click(remove);
    const save = screen
      .getAllByRole('button', { name: /^Save/ })
      .find((one) => !one.matches(':disabled'));
    await user.click(save!);
    await confirm(user, ['https://hooks.example.test: Event types, removed: odin.alert.']);
    await waitFor(() => expect(of('PATCH', '/odin/v1/webhooks/whk_1')).toHaveLength(2));
    expect(JSON.parse(of('PATCH', '/odin/')[1]?.body ?? '')).toEqual({
      types: ['heimdall.user.'],
      version: 2,
    });
  });

  test('attributes in another order are no change, and nothing can be sent', async () => {
    settings = settings.map((one) =>
      one.name === 'heimdall.token.attribute_names' ? { ...one, value: ['team', 'floor'] } : one,
    );
    const { user } = await show(log, '/signin', 'owner');
    const box = await screen.findByRole('textbox', { name: /Attributes/ });
    const save = () => screen.getByRole('button', { name: 'Save attributes' });
    await user.click(screen.getByRole('button', { name: 'Remove team' }));
    expect(save().matches(':disabled')).toBe(false);
    await user.type(box, 'team{Enter}');
    screen.getByRole('button', { name: 'Remove team' });
    expect(save().matches(':disabled')).toBe(true);
  });

  test('event types in another order are no change: only a new address is sent', async () => {
    withHook(true, ['heimdall.user.', 'odin.alert.']);
    const { user } = await show(log, '/webhooks', 'admin');
    await user.click(await screen.findByRole('button', { name: 'Remove heimdall.user.' }));
    const save = screen
      .getAllByRole('button', { name: /^Save/ })
      .find((one) => !one.matches(':disabled'))!;
    const group = screen.getByRole('button', { name: 'Remove odin.alert.' }).closest('li')!
      .parentElement!.parentElement!;
    await user.type(within(group).getByRole('textbox'), 'heimdall.user.{Enter}');
    screen.getByRole('button', { name: 'Remove heimdall.user.' });
    expect(save.matches(':disabled')).toBe(true);
    const address = screen.getByDisplayValue('https://hooks.example.test');
    await user.type(address, '/new');
    await user.click(save);
    await confirm(user, ['https://hooks.example.test: Address: https://hooks.example.test/new']);
    await waitFor(() => expect(of('PATCH', '/odin/v1/webhooks/whk_1')).toHaveLength(2));
    expect(JSON.parse(of('PATCH', '/odin/')[1]?.body ?? '')).toEqual({
      url: 'https://hooks.example.test/new',
      version: 2,
    });
  });

  test('a setting whose list has another order: the whole list is shown', async () => {
    const { user } = await show(log, '/settings', 'admin');
    const name = 'odin.later.list';
    const group = await screen.findByRole('group', { name });
    await user.click(within(group).getByRole('button', { name: 'Remove one' }));
    await user.type(within(group).getByRole('textbox'), 'one{Enter}');
    await user.click(within(group).getByRole('button', { name: /^Save/ }));
    await confirm(user, [`${name}: two, one`]);
    await waitFor(() => expect(of('PUT', `/odin/v1/settings/${name}`)).toHaveLength(2));
  });

  test('a webhook that is switched on', async () => {
    withHook(false);
    const { user } = await show(log, '/webhooks', 'admin');
    await user.click(await screen.findByRole('switch'));
    await confirm(user, ['https://hooks.example.test: Switched on']);
    await waitFor(() => expect(of('PATCH', '/odin/v1/webhooks/whk_1')).toHaveLength(2));
    expect(of('PATCH', '/odin/')[1]?.body).toBe('{"enabled":true,"version":2}');
  });

  test.each([
    ['a new secret', /secret$/i, 'POST', '/odin/v1/webhooks/whk_1/secret'],
    ['a webhook that is removed', /^Delete the address$/, 'DELETE', '/odin/v1/webhooks/whk_1'],
  ])('%s, asked over the question that names the webhook', async (_name, word, method, path) => {
    withHook(true);
    const { user } = await show(log, '/webhooks', 'admin');
    await user.click(await screen.findByRole('button', { name: word }));
    const question = await screen.findByRole('dialog');
    await user.type(within(question).getByRole('textbox'), 'whk_1');
    await user.click(within(question).getByRole('button', { name: word }));
    await confirm(user, []);
    await waitFor(() => expect(of(method, path)).toHaveLength(2));
  });

  test('a new webhook', async () => {
    const { user } = await show(log, '/webhooks', 'admin');
    await user.type(await screen.findByLabelText('Address'), 'https://hooks.example.test');
    await user.type(screen.getByLabelText('Event types'), 'heimdall.user.{Enter}');
    await user.click(screen.getByRole('button', { name: 'Add endpoint' }));
    await confirm(user, ['Add endpoint: https://hooks.example.test']);
    await waitFor(() => expect(of('POST', '/odin/v1/webhooks')).toHaveLength(2));
    // With the key of the first one the server would answer its refusal again.
    const [first, second] = of('POST', '/odin/v1/webhooks');
    expect(first?.key).toMatch(/./);
    expect(second?.key).toMatch(/./);
    expect(second?.key).not.toBe(first?.key);
  });
});
