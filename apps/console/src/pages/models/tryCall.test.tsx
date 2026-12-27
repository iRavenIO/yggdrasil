// @vitest-environment jsdom
// What would happen to a whole call: who may ask, what is sent and when, and that the page says no more
// than the answer does. The answers are made up, by the types of the gateway's tryroute.go and try.go.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { delay, http } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import type { TriedCall } from '../../api/hooks/huginn';
import { permissions } from '../../permissions';
import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, json, show } from '../../test/render';
import { order } from './wholeCall';

const admin = '/huginn/v1/admin';
const four = [
  'huginn.guards.write',
  'huginn.catalog.read',
  'huginn.ceilings.read',
  'huginn.usage.read',
];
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
const tries = () => sent.filter((one) => one.url.endsWith('/calls/try'));
interface Asked {
  door: string;
  body: Record<string, unknown>;
  caller: Record<string, unknown>;
  tags?: Record<string, string>;
}
async function asked(index = 0): Promise<Asked> {
  await waitFor(() => expect(tries()[index]?.body).toBeTruthy());
  return JSON.parse(tries()[index]!.body) as Asked;
}

const upTo = (name: string) => [
  ...order.slice(0, order.indexOf(name)).map((step) => ({ step, result: 'passed' })),
  { step: name, result: 'refused' },
];
const refusal = (status: number, code: string, details: object = {}) => ({
  status,
  code,
  message: `server: ${code}`,
  details,
});
const candidate = (more: object = {}) => ({
  model: 'small-1',
  provider: 'prv_1',
  route: 'rte_1',
  estimated_credits: 1_250_000,
  first: false,
  budget_full: false,
  ...more,
});
const ceiling = (more: object = {}) => ({
  subject_kind: 'user',
  subject_id: 'usr_2',
  window: 'day',
  limit_credits: 5_000_000,
  settled: 1_000_000,
  held: 500_000,
  resets_at: '2026-12-25T00:00:00Z',
  stops: false,
  ...more,
});
const answer = (more: object = {}): TriedCall =>
  ({
    version: 7,
    outcome: 'allowed',
    error: null,
    depends_on: [],
    steps: order.map((step) => ({ step, result: 'passed' })),
    estimate: { input_tokens: 12, output_tokens: 256, answers: 1 },
    limits: [],
    rules: [],
    rule: null,
    name: { id: 'nam_1', name: 'chat' },
    guards: { input: [], output: [] },
    question_changed: false,
    cache: 'off',
    candidates: [candidate({ first: true })],
    ceilings: [],
    ...more,
  }) as TriedCall;
/** An answer that ends early: what was not reached is null or empty. */
const ended = (name: string, error: object, more: object = {}) =>
  answer({ outcome: 'refused', error, steps: upTo(name), candidates: [], ...more });
const answers = (reply: () => Response | Promise<Response>) =>
  server.use(http.post(at(`${admin}/calls/try`), reply));

const people = [
  { id: 'usr_2', display_name: 'Grace', email: 'grace@example.com' },
  { id: 'usr_3', display_name: 'Gerda', email: 'gerda@example.com' },
];
const held = Object.fromEntries(four.map((one) => [one, permissions[one]!]));

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  sent = [];
  const list = (key: string, rows: unknown[]) =>
    http.get(at(`${admin}/${key}`), () => json({ [key]: rows, next_cursor: null }));
  server.use(
    ...around(),
    list('names', [
      { id: 'nam_1', name: 'chat', enabled: true, visible_to: 'all', models: [] },
      { id: 'nam_2', name: 'off', enabled: false, visible_to: 'all', models: [] },
    ]),
    list('rules', [
      { id: 'rul_1', title: 'Night <b>shift</b>', when: [], then: {}, enabled: true, position: 1 },
      { id: 'rul_2', title: 'Cheap', when: [], then: {}, enabled: true, position: 2 },
    ]),
    list('guards', [
      { id: 'grd_1', title: 'Addresses' },
      { id: 'grd_2', title: 'Judge' },
      { id: 'grd_3', title: 'Numbers' },
      { id: 'grd_4', title: 'Answers' },
    ]),
    list('providers', [{ id: 'prv_1', name: 'Our cluster' }]),
    list('routes', [{ id: 'rte_1', upstream_model: 'small-one-2026' }]),
    list('drivers', [{ name: 'gemini' }, { name: 'openai' }]),
    http.get(at('/heimdall/v1/users'), () => json({ users: people, next_cursor: null })),
    http.get(at('/heimdall/v1/users/:id'), ({ params }) =>
      json(people.find((one) => one.id === params.id) ?? { id: params.id }),
    ),
    http.get(at('/heimdall/v1/users/:id/keys'), () =>
      json({
        keys: [
          {
            id: 'key_7',
            name: 'Laptop',
            scopes: ['huginn.call'],
            expires_at: '2999-01-01T00:00:00Z',
            revoked_at: null,
          },
          { id: 'key_8', name: 'Lost', scopes: [], revoked_at: '2020-12-01T00:00:00Z' },
          { id: 'key_9', name: 'Notes', scopes: ['muninn.user'], expires_at: null },
          {
            id: 'key_10',
            name: 'Last year',
            scopes: ['huginn.call'],
            expires_at: '2020-01-01T00:00:00Z',
          },
          { id: 'key_11', name: 'Untold' },
        ],
      }),
    ),
    http.get(at('/heimdall/v1/keys'), () =>
      json({
        keys: [
          { id: 'key_1', name: 'Website', scopes: ['huginn.call', 'huginn.route.override'] },
          { id: 'key_2', name: 'Old', scopes: [], revoked_at: '2020-12-01T00:00:00Z' },
          {
            id: 'key_3',
            name: 'Kiosk',
            scopes: ['huginn.call'],
            expires_at: '2020-01-01T00:00:00Z',
          },
          { id: 'key_4', name: 'Bare' },
        ],
        next_cursor: null,
      }),
    ),
    http.post(at(`${admin}/calls/try`), () => json(answer())),
  );
});
afterEach(() => {
  Object.assign(permissions, held);
  vi.restoreAllMocks();
  server.resetHandlers();
  sessionStorage.clear();
  localStorage.clear();
});
afterAll(() => server.close());

const heading = () => screen.findByRole('heading', { level: 1, name: 'Try a call' });
const button = () => screen.getByRole('button', { name: /^Try the call/ });
const status = () => screen.getByRole('status', { name: 'Result' });
const bodyBox = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Body' });
const type = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });
const question = { model: 'chat', messages: [{ role: 'user', content: 'Hello' }] };
const old = 'The form has changed since this try.';

async function open(role = 'admin') {
  const shown = await show(log, '/try-call', role);
  await heading();
  return shown;
}
type User = Awaited<ReturnType<typeof open>>['user'];
async function choose(user: User, field: string, option: string) {
  await user.click(screen.getByRole('combobox', { name: field }));
  await user.click(await screen.findByRole('option', { name: option }));
}
const pickName = async (user: User, name = 'chat') => {
  await user.click(await screen.findByRole('button', { name: /^Name/ }));
  await user.click(await screen.findByRole('option', { name }));
};
async function pickUser(user: User, name = 'Grace') {
  await user.type(screen.getByRole('textbox', { name: /^User/ }), 'Gr');
  await user.click(await screen.findByRole('button', { name: new RegExp(name) }));
}
const pickKey = async (user: User, name: string) => {
  await user.click(screen.getByRole('button', { name: /^Key/ }));
  await user.click(await screen.findByRole('option', { name }));
};
/** The form with a name and a user. */
async function filled(role?: string) {
  const shown = await open(role);
  await pickName(shown.user);
  await pickUser(shown.user);
  return shown;
}
async function tried(says: string | RegExp) {
  const shown = await filled();
  await shown.user.click(button());
  await waitFor(() => expect(status().textContent).toMatch(says));
  return shown;
}
const steps = () => screen.getByRole('list', { name: 'Step by step' });
const stepOf = (name: string) =>
  within(
    within(steps())
      .getByRole('heading', { name: new RegExp(`^\\d+\\. ${name}`) })
      .closest('li')!,
  );
const textOfStep = (name: string) =>
  within(steps())
    .getByRole('heading', { name: new RegExp(`^\\d+\\. ${name}`) })
    .closest('li')!.textContent;

describe('who may ask', () => {
  test.each(['admin', 'owner'])('the role %s finds it in the navigation', async (role) => {
    await show(log, '/rules', role);
    await screen.findByRole('link', { name: 'Try a call' });
  });

  test.each(four)('without %s there is no entry, no form and no request', async (missing) => {
    Object.assign(permissions, { [missing]: ['owner'] });
    await show(log, '/start', 'admin');
    await screen.findByRole('heading', { level: 1 });
    await act(async () => {
      fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
    });
    const menu = await screen.findByRole('dialog');
    expect(within(menu).queryByText('Try a call')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Try a call' })).toBeNull();
  });

  test.each(four)('without %s the address gives a word on the role', async (missing) => {
    Object.assign(permissions, { [missing]: ['owner'] });
    await show(log, '/try-call', 'admin');
    await screen.findByText(/Owner/);
    expect(screen.queryByRole('button', { name: 'Try the call' })).toBeNull();
    expect(tries()).toHaveLength(0);
  });

  test('a developer and a reader do not see it', async () => {
    for (const role of ['developer', 'reader']) {
      const { unmount } = await show(log, '/rules', role);
      await screen.findByRole('heading', { level: 1 });
      expect(screen.queryByRole('link', { name: 'Try a call' })).toBeNull();
      unmount();
    }
  });
});

describe('before the try', () => {
  test('the page says what is recorded, what is not done and what is left out', async () => {
    await open();
    const text = document.querySelector('main')!.textContent;
    expect(text).toContain('recorded under your name');
    expect(text).toContain('not with the body');
    expect(text).toContain('No provider is asked, nothing is counted and nothing is saved.');
    expect(text).toMatch(/still good/);
    expect(text).toMatch(/headers/);
    const described = document.getElementById(button().getAttribute('aria-describedby') ?? '');
    expect(described?.textContent).toContain('recorded under your name');
    expect(status().textContent).toBe('');
    expect(tries()).toHaveLength(0);
    await accessible();
  });

  test('the body is kept by no browser function', async () => {
    await open();
    expect(bodyBox().getAttribute('autocomplete')).toBe('off');
    expect(bodyBox().getAttribute('spellcheck')).toBe('false');
  });

  test('a form that lacks something sends nothing and says what', async () => {
    const { user } = await open();
    await user.click(button());
    expect(screen.getByText('Choose a user.')).toBeTruthy();
    expect(screen.getByText(/Something is missing or wrong in the form, so nothing was tried/));
    type(bodyBox(), '{"model": ');
    await user.click(button());
    expect(screen.getByText('This is not JSON, so nothing was sent.')).toBeTruthy();
    type(bodyBox(), '');
    await user.click(button());
    expect(screen.getByText('Give the body.')).toBeTruthy();
    expect(tries()).toHaveLength(0);
    await accessible();
  });

  test('a call of more than 1 MiB is not sent; its bytes are counted, not its letters', async () => {
    const { user } = await filled();
    type(bodyBox(), JSON.stringify({ model: 'chat', input: 'é'.repeat(600_000) }));
    await user.click(button());
    expect(screen.getByText(/larger than 1 MiB, so nothing was sent/)).toBeTruthy();
    expect(tries()).toHaveLength(0);
  });
});

describe('what is sent', () => {
  test('a name, a user, tags and a body', async () => {
    const { user } = await filled();
    const tags = screen.getByRole('group', { name: 'Tags' });
    await user.type(within(tags).getByRole('textbox', { name: 'Name' }), 'team');
    await user.type(within(tags).getByRole('textbox', { name: 'Value' }), 'blue{Enter}');
    expect(tries()).toHaveLength(0);
    await user.click(button());
    expect(await asked()).toEqual({
      door: 'openai_chat',
      tags: { team: 'blue' },
      caller: { kind: 'user', user: 'usr_2' },
      body: question,
    });
  });

  test('only names that are on are offered; the chosen one stands in the body', async () => {
    const { user } = await open();
    await user.click(await screen.findByRole('button', { name: /^Name/ }));
    await screen.findByRole('option', { name: 'chat' });
    expect(screen.queryByRole('option', { name: 'off' })).toBeNull();
    await user.click(screen.getByRole('option', { name: 'chat' }));
    expect(JSON.parse(bodyBox().value)).toEqual(question);
    // The body is what counts: the choice follows it.
    type(bodyBox(), '{"model":"other"}');
    expect(screen.getByRole('button', { name: /^Name/ }).textContent).not.toContain('chat');
    type(bodyBox(), '[]');
    await pickName(user);
    const not =
      /The body is no JSON object with a model in it, so the name was not written into it\./;
    screen.getByText(not);
    expect(bodyBox().value).toBe('[]');
    type(bodyBox(), '{"input": 1e400}');
    expect(screen.queryByText(not)).toBeNull();
    await pickName(user);
    screen.getByText(not);
    expect(bodyBox().value).toBe('{"input": 1e400}');
    type(bodyBox(), '{ "n":12345678901234567890,"model":"other" }');
    await pickName(user);
    expect(bodyBox().value).toBe('{ "n":12345678901234567890,"model":"chat" }');
  });

  test('another door brings its own body, unless one was typed', async () => {
    const { user } = await open();
    await pickName(user);
    await choose(user, 'Way to call', 'Embeddings');
    expect(JSON.parse(bodyBox().value)).toEqual({ model: 'chat', input: 'Hello' });
    type(bodyBox(), '{"model":"mine"}');
    await choose(user, 'Way to call', 'Responses');
    expect(bodyBox().value).toBe('{"model":"mine"}');
  });

  test('the native door asks for a driver and a path', async () => {
    const { user } = await filled();
    await choose(user, 'Way to call', 'As the provider');
    await user.click(button());
    screen.getByText('Choose a driver.');
    screen.getByText('Give the path.');
    expect(tries()).toHaveLength(0);
    await choose(user, 'Driver', 'gemini');
    type(screen.getByRole('textbox', { name: 'Path after the driver' }), 'generateContent');
    await user.click(button());
    expect(await asked()).toMatchObject({
      door: 'native',
      driver: 'gemini',
      path: 'generateContent',
    });
  });

  test('an installation key goes with the rights it has, with or without a user', async () => {
    const { user } = await open();
    await pickName(user);
    await choose(user, 'Kind of caller', 'An installation key');
    await user.click(screen.getByRole('button', { name: /^Key/ }));
    await screen.findByRole('option', { name: 'Website' });
    expect(screen.queryByRole('option', { name: 'Old' })).toBeNull();
    await user.click(screen.getByRole('option', { name: 'Website' }));
    screen.getByText(/huginn\.route\.override/);
    await user.click(button());
    const scopes = ['huginn.call', 'huginn.route.override'];
    expect((await asked()).caller).toEqual({ kind: 'key', key: 'key_1', scopes });
    await pickUser(user);
    await waitFor(() => expect(button().getAttribute('aria-busy')).not.toBe('true'));
    await user.click(button());
    expect((await asked(1)).caller).toEqual({ kind: 'key', user: 'usr_2', key: 'key_1', scopes });
  });

  test("a user's own key, and an application", async () => {
    const { user } = await filled();
    await choose(user, 'Kind of caller', "A user's own key");
    await user.click(screen.getByRole('button', { name: /^Key/ }));
    await screen.findByRole('option', { name: 'Laptop' });
    expect(screen.queryByRole('option', { name: 'Lost' })).toBeNull();
    await user.click(screen.getByRole('option', { name: 'Laptop' }));
    await user.click(button());
    expect((await asked()).caller).toEqual({
      kind: 'user_key',
      user: 'usr_2',
      key: 'key_7',
      scopes: ['huginn.call'],
    });
    await choose(user, 'Kind of caller', "Another application with a user's sign-in");
    expect(screen.queryByRole('button', { name: /^Key/ })).toBeNull();
    await user.click(button());
    expect((await asked(1)).caller).toEqual({ kind: 'app', user: 'usr_2' });
  });

  test('another user takes the key of the first one away', async () => {
    const { user } = await filled();
    await choose(user, 'Kind of caller', "A user's own key");
    await user.click(screen.getByRole('button', { name: /^Key/ }));
    await user.click(await screen.findByRole('option', { name: 'Laptop' }));
    await user.clear(screen.getByRole('textbox', { name: 'User' }));
    await pickUser(user, 'Gerda');
    await user.click(button());
    expect((await asked()).caller).toEqual({ kind: 'user_key', user: 'usr_3' });
  });

  test('another kind of caller takes the chosen key away', async () => {
    const { user } = await filled();
    await choose(user, 'Kind of caller', 'An installation key');
    await pickKey(user, 'Website');
    await choose(user, 'Kind of caller', "A user's own key");
    await user.click(button());
    expect((await asked()).caller).toEqual({ kind: 'user_key', user: 'usr_2' });
  });

  test('a name that was typed for an installation key and not chosen is not left out', async () => {
    const { user } = await open();
    await pickName(user);
    await choose(user, 'Kind of caller', 'An installation key');
    type(screen.getByRole('textbox', { name: /^User/ }), 'Grace');
    await user.click(button());
    screen.getByText('Choose a user.');
    expect(tries()).toHaveLength(0);
  });

  test('an id is taken as it is; a text that may be a secret is not searched for', async () => {
    const { user } = await open();
    await pickName(user);
    const box = screen.getByRole('textbox', { name: 'User' });
    type(box, 'sk-1234567890');
    screen.getByText(/not searched for/);
    type(box, 'usr_9');
    await user.click(button());
    expect((await asked()).caller).toEqual({ kind: 'user', user: 'usr_9' });
    expect(sent.some((one) => one.url.includes('sk-1234567890'))).toBe(false);
  });

  test('choosing a person keeps the focus at the field', async () => {
    await filled();
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'User' });
    expect(document.activeElement).toBe(box);
    expect(box.value).toContain('Grace');
    expect(screen.queryByRole('list', { name: 'People found' })).toBeNull();
  });
});

describe('one press is one try', () => {
  test('two presses before the page is drawn again are one request', async () => {
    await filled();
    act(() => {
      button().click();
      button().click();
    });
    await waitFor(() => expect(status().textContent).toContain('would be allowed'));
    expect(tries()).toHaveLength(1);
  });

  test('a double click, a held Enter, typing and choosing send no more', async () => {
    let release = () => {};
    const wait = new Promise<void>((done) => (release = done));
    answers(async () => {
      await wait;
      return json(answer());
    });
    const { user } = await filled();
    await user.dblClick(button());
    await user.click(button());
    button().focus();
    expect(fireEvent.keyDown(button(), { key: 'Enter', repeat: true })).toBe(false);
    await waitFor(() => expect(status().textContent).toContain('Trying'));
    release();
    await waitFor(() => expect(status().textContent).toContain('would be allowed'));
    expect(document.activeElement).toBe(button());
    await user.type(screen.getByRole('textbox', { name: 'User' }), '{Enter}');
    type(bodyBox(), '{"model":"x"}');
    await choose(user, 'Way to call', 'Embeddings');
    expect(tries()).toHaveLength(1);
  });

  test('a result is of the input that was sent; changed back, it holds again', async () => {
    const { user } = await tried(/would be allowed/);
    const before = bodyBox().value;
    const read = status().innerHTML;
    expect(document.body.textContent).not.toContain(old);
    type(bodyBox(), `${before} `);
    expect(screen.getByText(new RegExp(old))).toBeTruthy();
    // The live region is read out as a whole at each change, so it is left alone.
    expect(status().innerHTML).toBe(read);
    type(bodyBox(), before);
    expect(document.body.textContent).not.toContain(old);
    await choose(user, 'Way to call', 'Responses');
    screen.getByText(new RegExp(old));
    await choose(user, 'Way to call', 'Chat');
    type(bodyBox(), before);
    expect(document.body.textContent).not.toContain(old);
    await choose(user, 'Kind of caller', "Another application with a user's sign-in");
    screen.getByText(new RegExp(old));
  });

  test('another user, or a tag, makes the result old', async () => {
    const { user } = await tried(/would be allowed/);
    const tags = screen.getByRole('group', { name: 'Tags' });
    await user.type(within(tags).getByRole('textbox', { name: 'Name' }), 'team{Enter}');
    screen.getByText(new RegExp(old));
    await user.click(within(tags).getByRole('button', { name: /team/ }));
    expect(document.body.textContent).not.toContain(old);
    type(screen.getByRole('textbox', { name: 'User' }), 'usr_3');
    screen.getByText(new RegExp(old));
  });

  test('an answer that comes after a change is said to be of the earlier state', async () => {
    let release = () => {};
    const wait = new Promise<void>((done) => (release = done));
    answers(async () => {
      await wait;
      return json(answer());
    });
    const { user } = await filled();
    await user.click(button());
    await waitFor(() => expect(tries()).toHaveLength(1));
    type(bodyBox(), '{"model":"other"}');
    release();
    await waitFor(() => expect(status().textContent).toContain('would be allowed'));
    screen.getByText(new RegExp(old));
  });

  test('leaving the page stops the try and forgets the body', async () => {
    const secret = 'projekt-nachtfalke';
    let stopped = false;
    server.use(
      http.post(at(`${admin}/calls/try`), async ({ request }) => {
        request.signal.addEventListener('abort', () => (stopped = true));
        await delay('infinite');
        return json(answer());
      }),
    );
    const { user } = await filled();
    type(bodyBox(), JSON.stringify({ model: 'chat', input: secret }));
    await user.click(button());
    await waitFor(() => expect(tries()).toHaveLength(1));
    await user.click(screen.getByRole('link', { name: 'Rules' }));
    // The typed body is asked about before it goes.
    await user.click(await screen.findByRole('button', { name: 'Leave and drop the change' }));
    await screen.findByRole('heading', { level: 1, name: 'Rules' });
    await waitFor(() => expect(stopped).toBe(true));
    await user.click(screen.getByRole('link', { name: 'Try a call' }));
    await heading();
    expect(bodyBox().value).not.toContain(secret);
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'User' }).value).toBe('');
    expect(status().textContent).toBe('');
  });

  test('the body is in no address, title, history, storage, cache, console line or other request', async () => {
    const secret = 'projekt-nachtfalke';
    const said = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
      vi.spyOn(console, level),
    );
    answers(() => failure(400, 'invalid_request', { field: 'tags' }));
    const { user, client } = await filled();
    type(bodyBox(), JSON.stringify({ model: 'chat', input: secret }));
    await user.click(button());
    await screen.findByRole('alert');
    answers(() => json(answer()));
    await user.click(button());
    await waitFor(() => expect(status().textContent).toContain('would be allowed'));
    await waitFor(() =>
      expect(tries().map((one) => one.body.includes(secret))).toEqual([true, true]),
    );

    const kept = () => [
      ...sent.map((one) => one.url),
      ...sent.filter((one) => !one.url.endsWith('/calls/try')).map((one) => one.body),
      window.location.href,
      document.title,
      JSON.stringify(window.history.state),
      JSON.stringify({ ...sessionStorage }),
      JSON.stringify({ ...localStorage }),
      JSON.stringify([
        ...client
          .getQueryCache()
          .getAll()
          .map((one) => [one.queryKey, one.state]),
        ...client
          .getMutationCache()
          .getAll()
          .map((one) => one.state),
      ]),
      JSON.stringify(said.flatMap((spy) => spy.mock.calls).map((line) => line.map(String))),
    ];
    expect(kept().filter((place) => place.includes(secret))).toEqual([]);
    await user.click(screen.getByRole('link', { name: 'Rules' }));
    // The typed body is asked about before it goes.
    await user.click(await screen.findByRole('button', { name: 'Leave and drop the change' }));
    await screen.findByRole('heading', { level: 1, name: 'Rules' });
    expect(kept().filter((place) => place.includes(secret))).toEqual([]);
    expect(document.documentElement.outerHTML).not.toContain(secret);
  });
});

describe('the conclusion', () => {
  test('"allowed" is never said without its condition', async () => {
    await tried(/would be allowed, if nothing changes until then/);
    expect(status().textContent).toContain('Whether that provider answers is not known.');
    expect(status().textContent).not.toMatch(/cache|kept earlier/);
    await accessible();
  });

  test('"allowed" with a cache says that an answer may come from there', async () => {
    answers(() => json(answer({ cache: 'possible', depends_on: ['cache'] })));
    await tried(/would be allowed/);
    expect(status().textContent).toContain('or be answered with an answer that was kept earlier');
    screen.getByText(/does not look whether there is one/);
    expect(textOfStep('Answers kept earlier')).toContain('Not looked at');
  });

  test('"refused" names the step and why, with its condition', async () => {
    const error = refusal(400, 'guard_refused', { guard: 'grd_1', detector: 'email' });
    const input = [
      { guard: 'grd_1', action: 'refuse', result: 'refused', found: [] },
      { guard: 'grd_3', action: 'flag', result: 'not_reached', found: [] },
    ];
    answers(() => json(ended('guards', error, { guards: { input, output: [] } })));
    await tried(/would be refused, if nothing changes until then/);
    expect(status().textContent).toContain('A guard refuses it.');
    expect(status().textContent).toContain('Guards');
    // The titles are read when there is something to name.
    await waitFor(() => expect(textOfStep('Guards')).toContain('Addresses'));
    const text = textOfStep('Guards');
    expect(text).toMatch(/Refuses/);
    expect(text).toContain('400 guard_refused');
    expect(text).toContain('Email address');
    expect(text).toContain('Not reached: a guard refused before it');
    // The guards of the answer were not listed, which is not that there are none.
    expect(text).not.toContain('No guard is for this name');
    for (const later of ['Answers kept earlier', 'Order of the models', 'Ceilings and budgets']) {
      expect(textOfStep(later)).toContain('Not run');
      expect(textOfStep(later)).toContain('The call ends before it, at: Guards');
    }
  });

  test('a certain refusal behind a model guard says that the guard may refuse it before', async () => {
    const input = [
      { guard: 'grd_2', action: 'refuse', result: 'not_run', found: [] },
      { guard: 'grd_1', action: 'refuse', result: 'refused', found: [] },
    ];
    const error = refusal(400, 'guard_refused', { guard: 'grd_1' });
    const more = { depends_on: ['model_guard'], guards: { input, output: [] } };
    answers(() => json(ended('guards', error, more)));
    await tried(/would be refused/);
    screen.getByText(/It could refuse the call before, for another reason/);
    expect(textOfStep('Guards')).toContain('Not run: it asks a model');
  });

  test.each<[string, RegExp]>([
    ['model_guard', /A try asks no model.*could refuse the call/],
    ['provider', /No request can be made to the first candidate/],
    ['address', /address of the first candidate may not be reached/],
    ['draw', /one call in ten/],
    ['eclipse', /does not know.*eclipse/],
  ])('"unknown" because of %s is neither allowed nor refused', async (what, why) => {
    answers(() => json(answer({ outcome: 'unknown', depends_on: [what] })));
    await tried(/It cannot be told whether the call would be allowed\./);
    expect(status().textContent).toContain('Nothing that was run refuses it');
    expect(status().textContent).not.toMatch(/would be allowed, if|would be refused/);
    const list = screen.getByRole('list', { name: 'What decides' });
    expect(list.textContent).toMatch(why);
  });

  test('"unknown" with a refusal does not say that the call is refused', async () => {
    const error = refusal(429, 'ceiling_reached', { subject_kind: 'user', window: 'day' });
    const more = {
      outcome: 'unknown',
      error,
      depends_on: ['cache'],
      cache: 'possible',
      steps: upTo('ceilings'),
      candidates: [candidate()],
      ceilings: [ceiling({ stops: true })],
    };
    answers(() => json(answer(more)));
    await tried(/It cannot be told/);
    expect(status().textContent).toMatch(/As far as it was run, it is refused at: Ceilings/);
    expect(textOfStep('Ceilings and budgets')).toContain('Refuses, as far as it was run');
    expect(textOfStep('Order of the models')).not.toContain('Asked first');
  });

  test('a word of a newer server is not taken for a yes or a no', async () => {
    answers(() => json(answer({ outcome: 'delayed' })));
    await tried(/does not know/);
    expect(status().textContent).toContain('delayed');
    expect(status().textContent).not.toMatch(/would be/);
  });

  test('a new try with the same result is read out again', async () => {
    const { user } = await tried(/would be allowed/);
    const first = status().firstElementChild;
    await user.click(button());
    await waitFor(() => expect(tries()).toHaveLength(2));
    await waitFor(() => expect(status().textContent).toContain('would be allowed'));
    expect(status().firstElementChild).not.toBe(first);
  });
});

describe('a right that is taken for granted, and a key that has expired', () => {
  const said = async (kind: string, key?: string) => {
    const { user } = await filled();
    await choose(user, 'Kind of caller', kind);
    if (key) await pickKey(user, key);
    await user.click(button());
    await waitFor(() => expect(steps()).toBeTruthy());
    return status().textContent;
  };
  const taken = /taken to hold the right to call models/;

  test("a user's own key goes with its real rights, and none is taken for granted", async () => {
    expect(await said("A user's own key", 'Notes')).not.toMatch(taken);
    expect((await asked()).caller).toMatchObject({ key: 'key_9', scopes: ['muninn.user'] });
    screen.getByText(/It holds these rights:/);
    expect(textOfStep('The caller')).toContain('This caller may call models.');
  });

  test.each<[string, string | undefined, RegExp]>([
    [
      "Another application with a user's sign-in",
      undefined,
      /The application is taken to hold the right to call models/,
    ],
    ["A user's own key", undefined, /The key is taken to hold the right to call models/],
    ["A user's own key", 'Untold', /The key is taken to hold the right to call models/],
    ['An installation key', undefined, /to call models, and to act for the user/],
    ['An installation key', 'Bare', /to call models, and to act for the user/],
  ])('%s, %s: the result says what is taken for granted', async (kind, key, says) => {
    const text = await said(kind, key);
    expect(text).toMatch(says);
    expect(text).toMatch(/not known here/);
    expect(textOfStep('The caller')).not.toContain('This caller may call models.');
    expect(textOfStep('The caller')).toMatch(says);
    expect((await asked()).caller).not.toHaveProperty('scopes');
    await accessible();
  });

  test('nothing is taken for granted of a signed-in user', async () => {
    await tried(/would be allowed/);
    expect(document.querySelector('main')!.textContent).not.toMatch(taken);
  });

  test.each([
    ["A user's own key", 'Last year (expired)'],
    ['An installation key', 'Kiosk (expired)'],
  ])('%s that has expired is marked, and never said to be allowed', async (kind, key) => {
    const text = await said(kind, key);
    expect(text).toMatch(/The key has expired, so a real call is refused, whatever follows\./);
    expect(text).not.toMatch(/allowed/);
    expect(textOfStep('The caller')).toContain('A real call ends here');
    expect(textOfStep('The caller')).not.toContain('This caller may call models.');
    expect(document.querySelector('main')!.textContent).not.toContain('would be allowed');
    await accessible();
  });

  test.each([
    ['unknown', answer({ outcome: 'unknown', depends_on: ['draw'] })],
    ['refused', ended('rules', refusal(403, 'rule_refused'))],
  ])('an expired key stands before the outcome "%s" too', async (_, reply) => {
    answers(() => json(reply));
    const text = await said("A user's own key", 'Last year (expired)');
    expect(text).toMatch(/^The key has expired/);
    expect(text).not.toMatch(/allowed/);
  });

  test('a key that still holds is not marked', async () => {
    const { user } = await filled();
    await choose(user, 'Kind of caller', "A user's own key");
    await pickKey(user, 'Laptop');
    await user.click(button());
    await waitFor(() => expect(status().textContent).toContain('would be allowed'));
    expect(status().textContent).not.toContain('expired');
  });

  test('a result keeps the key that it was made with', async () => {
    const { user } = await filled();
    await choose(user, 'Kind of caller', "A user's own key");
    await pickKey(user, 'Last year (expired)');
    await user.click(button());
    await waitFor(() => expect(status().textContent).toMatch(/^The key has expired/));
    await pickKey(user, 'Laptop');
    screen.getByText(new RegExp(old));
    expect(status().textContent).toMatch(/^The key has expired/);
  });
});

describe('the steps', () => {
  test('are a list in the order of the server, each with a heading, opened and closed by the keyboard', async () => {
    const { user } = await tried(/would be allowed/);
    expect(
      within(steps())
        .getAllByRole('heading', { level: 3 })
        .map((one) => one.textContent),
    ).toEqual([
      '1. The caller',
      '2. The body',
      '3. Limits of calls',
      '4. Rules',
      '5. Wishes of the caller',
      '6. Name',
      '7. Guards',
      '8. Answers kept earlier',
      '9. Order of the models',
      '10. Ceilings and budgets',
      '11. The request',
    ]);
    const summaries = [...steps().querySelectorAll('summary')];
    expect(summaries.length).toBeGreaterThan(4);
    summaries[0]!.focus();
    await user.tab();
    expect(document.activeElement).toBe(summaries[1]);
    await accessible();
  });

  test('the estimate, and several answers', async () => {
    answers(() =>
      json(answer({ estimate: { input_tokens: 1200, output_tokens: 256, answers: 3 } })),
    );
    await tried(/would be allowed/);
    expect(textOfStep('The body')).toMatch(/1,200 tokens in.*256 tokens out for each of 3 answers/);
  });

  test('limits: whose they are, how high, and which one stops the call', async () => {
    const limits = [
      { subject_kind: 'installation', rpm: 600, tpm: null, concurrent: null, stops: null },
      { subject_kind: 'user', rpm: 10, tpm: 4000, concurrent: 2, stops: 'rpm' },
    ];
    const error = refusal(429, 'rate_limited', {
      subject_kind: 'user',
      limit: 'rpm',
      retry_after: 31,
    });
    answers(() => json(ended('limits', error, { limits, name: null, estimate: null })));
    await tried(/would be refused/);
    const text = textOfStep('Limits of calls');
    expect(text).toContain('Installation');
    expect(text).toContain('600 calls a minute');
    expect(text).toContain('4,000 tokens a minute');
    expect(text).toContain('2 calls at once');
    expect(text).toContain('Full now: calls a minute');
    expect(text).toContain('429 rate_limited');
    expect(text).toContain('31 s');
  });

  test('no limit, no rule, no guard and no ceiling are said when the step ran', async () => {
    await tried(/would be allowed/);
    expect(textOfStep('Limits of calls')).toContain('No limit applies to this caller.');
    expect(textOfStep('Rules')).toContain('No rule is on.');
    expect(textOfStep('Guards')).toContain('No guard is for this name.');
    expect(textOfStep('Ceilings and budgets')).toContain('No ceiling and no budget applies.');
  });

  test('and are not said when it did not', async () => {
    answers(() => json(ended('access', refusal(403, 'forbidden'), { name: null, estimate: null })));
    await tried(/would be refused/);
    const text = steps().textContent;
    expect(text).not.toMatch(/No limit applies|No rule is on|No guard is|No ceiling and/);
    expect(textOfStep('The caller')).toContain('may not call models');
  });

  test('counters that cannot be read are not "no ceiling"', async () => {
    answers(() => json(ended('limits', refusal(503, 'meter_unavailable'), { name: null })));
    await tried(/would be refused/);
    expect(textOfStep('Limits of calls')).not.toContain('No limit applies');
    expect(textOfStep('Limits of calls')).toContain('could not be read');
  });

  test('rules: which match, why others do not, and what the one that matches does', async () => {
    const rules = [
      { rule: 'rul_9', matched: false, unreadable: true },
      { rule: 'rul_2', matched: false, failed_condition: 1 },
      { rule: 'rul_1', matched: true },
    ];
    const rule = { id: 'rul_1', then: { use_name: 'small', use_policy: 'cheapest' } };
    answers(() => json(answer({ rules, rule })));
    await tried(/would be allowed/);
    const items = stepOf('Rules').getAllByRole('listitem');
    expect(items).toHaveLength(3);
    // A rule that is not in the list any more keeps its id.
    expect(items[0]!.textContent).toContain('rul_9');
    expect(items[0]!.textContent).toContain('cannot read this rule');
    await waitFor(() => expect(items[1]!.textContent).toContain('Cheap'));
    expect(items[1]!.textContent).toContain('condition 2 does not hold');
    expect(items[2]!.textContent).toContain('Matches');
    // The title is text, not HTML.
    expect(items[2]!.textContent).toContain('Night <b>shift</b>');
    expect(steps().querySelector('b')).toBeNull();
    expect(textOfStep('Rules')).toContain('small');
    expect(textOfStep('Rules')).toContain('Cheapest');
  });

  test('a rule that refuses shows its reason as it was written, whatever it is called', async () => {
    const rules = [{ rule: 'rul_1', matched: true }];
    const rule = { id: 'rul_1', then: { refuse: 'forbidden' } };
    const error = refusal(403, 'rule_refused', { reason: 'forbidden' });
    answers(() => json(ended('rules', error, { rules, rule, name: null })));
    await tried(/A rule refuses it\./);
    expect(textOfStep('Rules')).toContain('403 rule_refused');
    expect(textOfStep('Rules')).toMatch(/Reason.*forbidden/);
    expect(document.body.textContent).not.toContain('You may not do this.');
  });

  test('a reason of a rule that is also a word of a guard stays as it was written', async () => {
    const rules = [{ rule: 'rul_1', matched: true }];
    const rule = { id: 'rul_1', then: { refuse: 'not_in_time' } };
    const error = refusal(403, 'rule_refused', { reason: 'not_in_time' });
    answers(() => json(ended('rules', error, { rules, rule, name: null })));
    await tried(/A rule refuses it\./);
    expect(textOfStep('Rules')).toMatch(/Reason:.*not_in_time/);
    expect(textOfStep('Rules')).not.toContain('did not finish in time');
  });

  test.each<[string, string, RegExp, RegExp]>([
    ['path', 'path', /does not take this path/, /does not take this body/],
    ['body', 'messages', /does not take this body/, /does not take this path/],
  ])('a wrong %s is not said to be something else', async (_, field, says, not) => {
    answers(() => json(ended('read', refusal(400, 'invalid_request', { field }))));
    await tried(says);
    expect(status().textContent).not.toMatch(not);
    expect(textOfStep('The body')).toMatch(says);
    expect(textOfStep('The body')).not.toMatch(not);
  });

  test('guards: every result, what was found, and those of the answer', async () => {
    const input = [
      {
        guard: 'grd_1',
        action: 'mask',
        result: 'masked',
        found: [{ action: 'mask', detector: 'email' }],
      },
      {
        guard: 'grd_3',
        action: 'flag',
        result: 'flagged',
        found: [{ action: 'flag', detector: 'odd', reason: 'not_in_time' }],
      },
      {
        guard: 'grd_2',
        action: 'refuse',
        result: 'passed',
        found: [{ action: 'refuse', reason: 'guard_failed' }],
      },
      { guard: 'grd_8', action: 'refuse', result: 'dozing', found: [] },
    ];
    const output = [{ guard: 'grd_4', action: 'refuse' }];
    answers(() => json(answer({ guards: { input, output }, question_changed: true })));
    await tried(/would be allowed/);
    // The question passes; a guard of the answer can still act.
    expect(status().textContent).toContain('A guard looks at the answer, and could still');
    await waitFor(() => expect(textOfStep('Guards')).toContain('Addresses'));
    const items = stepOf('Guards')
      .getAllByRole('listitem')
      .map((one) => one.textContent);
    expect(items[0]).toMatch(
      /Addresses.*Masks what it finds, and lets the call go on.*Email address/,
    );
    expect(items[1]).toMatch(
      /Numbers.*Records it, and lets the call go on.*odd.*did not finish in time/,
    );
    expect(items[2]).toMatch(/Judge.*Lets the call go on.*could not do its work/);
    expect(items[3]).toMatch(/grd_8.*dozing/);
    expect(items[4]).toMatch(/Answers.*Not run: it looks at the answer/);
    expect(textOfStep('Guards')).toContain('What it is, is not shown.');
  });

  test('the models in their order, the first one, and one that is left out', async () => {
    const candidates = [
      candidate({ model: 'big-1', budget_full: true }),
      candidate({ first: true }),
      candidate({ model: 'small-2', provider: 'prv_9', route: 'rte_9' }),
    ];
    answers(() => json(answer({ candidates })));
    await tried(/would be allowed/);
    await waitFor(() => {
      expect(textOfStep('Order of the models')).toContain('Our cluster');
      expect(textOfStep('Order of the models')).toContain('small-one-2026');
    });
    const items = stepOf('Order of the models')
      .getAllByRole('listitem')
      .map((one) => one.textContent);
    expect(items[0]).toMatch(/big-1.*Left out: the budget of its provider has no room/);
    expect(items[0]).not.toContain('Asked first');
    expect(items[1]).toMatch(/small-1.*Our cluster.*small-one-2026.*\$1\.25.*Asked first/);
    expect(items[2]).toContain('prv_9');
    expect(items[2]).not.toMatch(/Asked first|Left out/);
  });

  test.each(['provider', 'address', 'draw'])(
    'the first model is not said to be asked first when %s decides',
    async (what) => {
      answers(() => json(answer({ outcome: 'unknown', depends_on: [what] })));
      await tried(/It cannot be told/);
      const text = textOfStep('Order of the models');
      expect(text).not.toContain('Asked first');
      expect(text).toContain('Comes first, but another may be asked');
    },
  );

  test('ceilings: what is used, held and left to whom, and which one stops the call', async () => {
    const ceilings = [
      ceiling(),
      ceiling({ subject_kind: 'group', subject_id: '', window: 'month' }),
      ceiling({ subject_kind: 'provider', subject_id: 'prv_1', window: 'week', stops: true }),
      ceiling({ subject_kind: 'installation', subject_id: '', limit_credits: 2 ** 60 }),
    ];
    const details = {
      subject_kind: 'provider',
      window: 'week',
      resets_at: '2026-12-25T00:00:00Z',
    };
    answers(() => json(ended('ceilings', refusal(429, 'ceiling_reached', details), { ceilings })));
    await tried(/would be refused/);
    await waitFor(() => {
      expect(textOfStep('Ceilings and budgets')).toContain('Our cluster');
      expect(textOfStep('Ceilings and budgets')).toContain('Grace');
    });
    const items = stepOf('Ceilings and budgets')
      .getAllByRole('listitem')
      .map((one) => one.textContent);
    expect(items[0]).toMatch(/User.*Grace.*a day.*\$1\.00 of \$5\.00 used.*\$0\.50 held/);
    expect(items[0]).not.toContain('Stops this call');
    expect(items[1]).toMatch(/A group of the user/);
    expect(items[2]).toMatch(/Provider.*Our cluster.*Stops this call/);
    expect(items[3]).toContain('too large to be shown');
  });

  test('no request that can be made is a step that was not run, with its reason', async () => {
    const more = {
      outcome: 'unknown',
      depends_on: ['provider'],
      steps: order.slice(0, -1).map((step) => ({ step, result: 'passed' })),
    };
    answers(() => json(answer(more)));
    await tried(/It cannot be told/);
    expect(textOfStep('The request')).toContain('Not run');
    expect(textOfStep('The request')).toContain('settings of the provider or the model');
  });

  test('an unknown code is shown with the words of the server, as text', async () => {
    const error = { ...refusal(418, 'teapot', { field: 'tools' }), message: '<img src=x> no' };
    answers(() => json(ended('request', error, { candidates: [candidate()] })));
    await tried(/would be refused/);
    expect(textOfStep('The request')).toContain('<img src=x> no');
    expect(textOfStep('The request')).toContain('418 teapot');
    expect(textOfStep('The request')).toMatch(/Field.*tools/);
    expect(document.querySelector('main img')).toBeNull();
  });

  test('nothing that the server names is a link', async () => {
    await tried(/would be allowed/);
    expect(within(steps()).queryByRole('link')).toBeNull();
  });
});

describe('a try that has no result', () => {
  test.each<[string, () => Response, RegExp]>([
    ['403', () => failure(403, 'forbidden'), /no longer hold all four rights/],
    [
      '404',
      () => failure(404, 'not_found'),
      /does not know this user, or may not say.*does not exist.*suspended.*another installation/,
    ],
    ['413', () => failure(413, 'body_too_large'), /larger than the server takes/],
    [
      '413 of a proxy',
      () => new Response('<html>', { status: 413 }),
      /larger than the server takes/,
    ],
    [
      'too many bytes',
      () => failure(400, 'invalid_request', { max_bytes: 1048576 }),
      /larger than the server takes/,
    ],
    [
      'tags',
      () => failure(400, 'invalid_request', { field: 'tags' }),
      /tags.*At most 8.*small letters, digits and _/,
    ],
    ['a field', () => failure(400, 'invalid_request', { field: 'driver' }), /a part.*driver/],
    ['no field', () => failure(400, 'invalid_request'), /could not be read, or did not arrive/],
    [
      'queue',
      () => failure(503, 'queue_unavailable'),
      /could not be recorded, so nothing was tried/,
    ],
    [
      'cache, or the time',
      () => failure(503, 'cache_unavailable'),
      /user or the counters could not be read, or the try did not end within 30 seconds/,
    ],
    ['no catalogue', () => failure(503, 'meter_unavailable'), /has no catalogue yet/],
    [
      'a store',
      () => failure(503, 'store_unavailable', { store: 'small' }),
      /A store does not answer \(small\)/,
    ],
    ['at once', () => failure(429, 'rate_limited', { retry_after: 1 }), /two of your tries.*20/],
    ['429 bare', () => failure(429, 'rate_limited'), /two of your tries.*20/],
  ])('%s is explained with its code, and nothing looks like a result', async (_, reply, says) => {
    answers(reply);
    const { user } = await filled();
    await user.click(button());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(says);
    expect(status().textContent).toBe('');
    expect(screen.queryByRole('list', { name: 'Step by step' })).toBeNull();
    expect(document.activeElement).toBe(button());
    await accessible();
  });

  test.each([3, 19, 40])('429 of the minute says when to try again, %i s', async (wait) => {
    answers(() => failure(429, 'rate_limited', { retry_after: wait }));
    const { user } = await filled();
    await user.click(button());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/20 tries a minute.*Try again after \d+:\d\d:\d\d/);
    expect(alert.textContent).not.toContain('two of your tries');
  });

  test('a refusal of one input is not said of another; one of the moment stays', async () => {
    answers(() => failure(404, 'not_found'));
    const { user } = await filled();
    await user.click(button());
    await screen.findByRole('alert');
    type(screen.getByRole('textbox', { name: 'User' }), 'usr_3');
    expect(screen.queryByRole('alert')).toBeNull();
    answers(() => failure(503, 'queue_unavailable'));
    await user.click(button());
    await screen.findByRole('alert');
    type(bodyBox(), '{"model":"x"}');
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  test('a new try takes the earlier result away at once', async () => {
    const { user } = await tried(/would be allowed/);
    answers(() => failure(503, 'queue_unavailable'));
    await user.click(button());
    await screen.findByRole('alert');
    expect(document.body.textContent).not.toContain('would be allowed');
    expect(screen.queryByRole('list', { name: 'Step by step' })).toBeNull();
  });
});
