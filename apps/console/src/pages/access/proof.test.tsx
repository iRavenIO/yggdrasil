// @vitest-environment jsdom
// Every write to Heimdall that may want a recent proof of who is here: the dialog stands over the form
// or the question it began in, names all that is sent, and the write goes out once more with a new key.
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest';

import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, json, show } from '../../test/render';

const { server, log } = heimdall();
const PASSWORD = 'correct horse';
const SECRET = 'typed-secret-value';
type User = Awaited<ReturnType<typeof show>>['user'];

const sent: { method: string; path: string; body: string; key: string }[] = [];
server.events.on('request:start', ({ request }) => {
  const { pathname } = new URL(request.url);
  if (request.method === 'GET' || !pathname.startsWith('/heimdall/v1/')) return;
  const key = request.headers.get('idempotency-key') ?? '';
  const entry = { method: request.method, path: pathname, body: '', key };
  sent.push(entry);
  void request
    .clone()
    .text()
    .then((body) => (entry.body = body));
});
const writes = () => sent.filter((one) => !one.path.endsWith('/me/proof'));

let isProven: boolean;
const guarded =
  (body: object, status = 200) =>
  () =>
    isProven ? json(body, status) : failure(403, 'forbidden', { reason: 'sign_in_again' });

const account = (id: string, more: object = {}) => ({
  id,
  email: `${id}@example.com`,
  email_verified: true,
  display_name: id,
  locale: null,
  status: 'active',
  role: '',
  groups: [],
  attributes: {},
  created_at: '2026-12-01T10:00:00Z',
  last_signin_at: null,
  version: 5,
  sign_in: { password: true, passkeys: 0, providers: [], totp: false },
  ...more,
});
const client = {
  id: 'cli_1',
  name: 'My App',
  kind: 'confidential',
  redirect_uris: ['https://app.test/cb'],
  logout_uris: [],
  allowed_origins: [],
  scopes: ['openid'],
  first_party: false,
  tool: false,
  direct_signin: false,
  own_app: false,
  enabled: true,
  version: 3,
};
const provider = {
  id: 'idp_1',
  kind: 'oidc',
  name: 'Work',
  issuer: 'https://idp.test',
  client_id: 'abc',
  scopes: 'openid',
  allowed_domains: [] as string[],
  join_verified_email: false,
  enabled: true,
  version: 4,
};
let status: string;
let attributes: object;
let groups: string[];
let version: number;

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
  sent.length = 0;
  isProven = false;
  status = 'active';
  attributes = {};
  groups = [];
  version = 5;
  provider.allowed_domains = [];
  client.kind = 'confidential';
  const list = (name: string, rows: object[]) =>
    http.get(at(`/heimdall/v1/${name}`), () => json({ [name]: rows, next_cursor: null }));
  server.use(
    ...around(),
    http.get(at('/heimdall/v1/me'), () => json({ id: 'usr_1', email: 'ada@example.com' })),
    http.get(at('/heimdall/v1/me/proof'), () => json({ proven_at: null, ways: ['password'] })),
    http.post(at('/heimdall/v1/me/proof'), () => {
      isProven = true;
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(at('/heimdall/v1/users/:id'), ({ params }) =>
      json(account(String(params['id']), { status, attributes, groups, version })),
    ),
    http.get(at('/heimdall/v1/members/:id/keys'), () => json({ keys: [] })),
    list('users', [account('usr_9')]),
    list('groups', [{ id: 'grp_1', name: 'Ops', members: 0, created_at: '' }]),
    list('clients', [client]),
    list('providers', [provider]),
    list('keys', []),
    list('invites', []),
    list('members', [
      { user: { id: 'usr_1', display_name: 'Ada', email: 'ada@example.com' }, role: 'owner' },
      { user: { id: 'usr_3', display_name: 'Dev', email: 'dev@example.com' }, role: 'developer' },
    ]),
    http.get(at('/odin/v1/settings'), () => json({ settings: [] })),
    http.post(at('/heimdall/v1/keys'), guarded({ id: 'key_1', secret: 'made-key' }, 201)),
    http.post(at('/heimdall/v1/clients'), guarded({ ...client, secret: 'made-secret' }, 201)),
    http.patch(at('/heimdall/v1/clients/:id'), guarded(client)),
    http.post(at('/heimdall/v1/clients/:id/secret'), guarded({ ...client, secret: 'made-secret' })),
    http.post(at('/heimdall/v1/providers'), guarded(provider, 201)),
    http.patch(at('/heimdall/v1/providers/:id'), guarded(provider)),
    http.put(at('/heimdall/v1/members/:id'), guarded({})),
    http.post(at('/heimdall/v1/members/transfer-owner'), guarded({})),
    http.post(at('/heimdall/v1/invites'), guarded({}, 201)),
    http.post(at('/heimdall/v1/users'), guarded(account('usr_9'), 201)),
    http.patch(at('/heimdall/v1/users/:id'), guarded(account('usr_9', { version: 6 }))),
  );
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const button = (name: string | RegExp) => screen.findByRole('button', { name });
const asked = () => screen.findByRole('dialog', { name: 'Confirm that it is you' });

/** Sees the change in the dialog, proves it, and looks at the two writes. Returns what was sent. */
async function confirm(user: User, words: string[]) {
  const dialog = await asked();
  const field = await within(dialog).findByLabelText('Password');
  await waitFor(() => expect(document.activeElement).toBe(field));
  // All of them, in this order, and nothing else is sent that is not said.
  const said = [...dialog.querySelectorAll('dl > div:last-child dd')].map((one) => one.textContent);
  expect(said).toEqual(words);
  expect(dialog.textContent).not.toContain(SECRET);
  expect(writes()).toHaveLength(1);
  await user.type(field, `${PASSWORD}{Enter}`);
  await waitFor(() => expect(writes()).toHaveLength(2));
  const [first, second] = writes();
  await waitFor(() => expect(second!.body).toBe(first!.body));
  expect(second!.path).toBe(first!.path);
  // With the key of the first one Heimdall would answer its refusal again.
  expect(first!.key).toMatch(/./);
  expect(second!.key).toMatch(/./);
  expect(second!.key).not.toBe(first!.key);
  return second!;
}

test('a key: what was typed stays through a cancel, and its secret is shown after the proof', async () => {
  const { user } = await show(log, '/keys', 'admin');
  await user.click((await screen.findAllByRole('button', { name: 'Make a key' }))[0]!);
  await user.type(screen.getByRole('textbox', { name: 'Name' }), 'deploy');
  await user.click(screen.getByRole('checkbox', { name: 'Call models (huginn.call)' }));
  await user.click(screen.getByRole('button', { name: 'Make key' }));
  await accessible();
  await user.click(within(await asked()).getByRole('button', { name: 'Cancel' }));
  await screen.findByText(/Your sign-in is too old/);
  const name = screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' });
  expect(name.value).toBe('deploy');
  expect(writes()).toHaveLength(1);

  sent.length = 0;
  await user.click(screen.getByRole('button', { name: 'Make key' }));
  await confirm(user, ['Make a key: deploy', 'Scopes: huginn.call', 'Expires: Never']);
  await screen.findByText('made-key');
});

test('a new secret of an application', async () => {
  const { user } = await show(log, '/clients/cli_1', 'admin');
  await user.click(await button('New secret'));
  const question = within(await screen.findByRole('dialog', { name: 'New secret' }));
  await user.type(question.getByRole('textbox'), 'My App');
  await user.click(question.getByRole('button', { name: 'New secret' }));
  await confirm(user, ['My App: New secret']);
  await screen.findByText('made-secret');
});

test('an application: its switch', async () => {
  const { user } = await show(log, '/clients/cli_1', 'admin');
  await user.click(await screen.findByRole('switch', { name: 'Allow sign-ins' }));
  const { body } = await confirm(user, ['Name: My App', 'Allow sign-ins: Off']);
  expect(JSON.parse(body)).toEqual({ version: 3, enabled: false });
});

test('an application: where its sign-ins go is named before it is confirmed', async () => {
  const { user } = await show(log, '/clients/cli_1', 'admin');
  await user.click(await button('Edit'));
  const box = screen.getByRole('textbox', { name: /^Redirect addresses/ });
  await user.clear(box);
  await user.type(box, 'https://other.test/cb');
  await user.click(screen.getByRole('button', { name: 'Save application' }));
  await confirm(user, [
    'Save application: My App',
    'Redirect addresses, added: https://other.test/cb',
    'Redirect addresses, removed: https://app.test/cb',
  ]);
});

test('a provider: its secret is named and not shown', async () => {
  const { user } = await show(log, '/signin', 'admin');
  await user.click(await button('Edit'));
  await user.type(screen.getByLabelText('Client secret'), SECRET);
  await user.click(screen.getByRole('button', { name: 'Save provider' }));
  const { body } = await confirm(user, [
    'Save provider: Work',
    'Client secret: a new value, not shown here',
  ]);
  expect(JSON.parse(body).client_secret).toBe(SECRET);
});

test('a provider: rules that are widened are named, also the one that is now empty', async () => {
  provider.allowed_domains = ['example.com'];
  const { user } = await show(log, '/signin', 'admin');
  await user.click(await button('Edit'));
  await user.type(screen.getByRole('textbox', { name: 'Name' }), ' 2');
  await user.clear(screen.getByRole('textbox', { name: /^Allowed email domains/ }));
  await user.click(screen.getByRole('checkbox', { name: /^Join an account/ }));
  await user.click(screen.getByRole('button', { name: 'Save provider' }));
  const { body } = await confirm(user, [
    'Save provider: Work',
    'Name: Work 2',
    'Allowed email domains, removed: example.com',
    'Join an account with the same verified address: Yes',
  ]);
  expect(JSON.parse(body)).toMatchObject({ allowed_domains: [], join_verified_email: true });
});

test('a new provider: everything is named', async () => {
  const { user } = await show(log, '/signin', 'admin');
  await user.click(await button('Add provider'));
  const form = within(await screen.findByRole('dialog'));
  await user.type(form.getByRole('textbox', { name: 'Name' }), 'Other');
  await user.type(form.getByRole('textbox', { name: 'Issuer' }), 'https://other.test');
  await user.type(form.getByRole('textbox', { name: 'Client id' }), 'xyz');
  await user.type(form.getByLabelText('Client secret'), SECRET);
  await user.click(form.getByRole('button', { name: 'Save provider' }));
  await confirm(user, [
    'Add provider: Other',
    'Kind: OpenID Connect',
    'Issuer: https://other.test',
    'Client id: xyz',
    'Client secret: a new value, not shown here',
    'Scopes: openid, email, profile',
    'Allowed email domains: None',
    'Join an account with the same verified address: No',
  ]);
});

test('a new application: everything is named', async () => {
  const { user } = await show(log, '/clients', 'admin');
  await user.click(await button('Register application'));
  const form = within(await screen.findByRole('dialog'));
  await user.type(form.getByRole('textbox', { name: 'Name' }), 'Other');
  await user.type(form.getByRole('textbox', { name: /^Redirect/ }), 'https://other.test/cb');
  await user.click(form.getByRole('button', { name: 'Save application' }));
  const dialog = await asked();
  for (const label of [
    'Register application: Other',
    /^Kind: /,
    'May sign users in with its own forms: No',
    /^What it may ask users for: .*openid/,
    'Redirect addresses: https://other.test/cb',
    'Addresses after sign-out: None',
    'Allowed origins: None',
  ])
    within(dialog).getByText(label);
});

test('an application that becomes an own app, with another name', async () => {
  client.kind = 'public';
  const { user } = await show(log, '/clients/cli_1', 'owner');
  await user.click(await button('Edit'));
  await user.type(screen.getByRole('textbox', { name: 'Name' }), ' 2');
  await user.click(screen.getByRole('switch', { name: 'Own app' }));
  await user.click(screen.getByRole('button', { name: 'Save application' }));
  const { body } = await confirm(user, [
    'Save application: My App',
    'Name: My App 2',
    'Own app: Yes',
    'May sign users in with its own forms: Yes',
  ]);
  expect(JSON.parse(body)).toMatchObject({ own_app: true, direct_signin: true, kind: 'public' });
});

test('a provider: its switch', async () => {
  const { user } = await show(log, '/signin', 'admin');
  await user.click(await screen.findByRole('switch', { name: 'Offer at sign-in' }));
  await confirm(user, ['Name: Work', 'Offer at sign-in: Off']);
});

test('a role', async () => {
  const { user } = await show(log, '/members', 'owner');
  await user.click(await screen.findByRole('combobox', { name: 'Role of Dev' }));
  await user.click(screen.getByRole('option', { name: 'Admin' }));
  await user.click(await button('Change role'));
  const { body } = await confirm(user, ['Role of Dev (dev@example.com): Admin']);
  expect(JSON.parse(body)).toEqual({ role: 'admin' });
});

test('a lower role names the keys that go with it', async () => {
  server.use(
    http.get(at('/heimdall/v1/members/:id/keys'), () =>
      json({
        keys: [
          { key: { id: 'key_a', name: 'robot', hint: 'ok_1', scopes: [] }, acts_for_users: true },
          { key: { id: 'key_b', name: 'other', hint: 'ok_2', scopes: [] }, acts_for_users: false },
        ],
      }),
    ),
  );
  const { user } = await show(log, '/members', 'owner');
  await user.click(await screen.findByRole('combobox', { name: 'Role of Dev' }));
  await user.click(screen.getByRole('option', { name: 'Reader' }));
  await screen.findByRole('checkbox', { name: /robot/ });
  const change = await button('Change role');
  await waitFor(() => expect(change.matches(':disabled')).toBe(false));
  await user.click(change);
  const { body } = await confirm(user, [
    'Role of Dev (dev@example.com): Reader',
    'Revokes these keys: robot',
  ]);
  expect(JSON.parse(body)).toEqual({ role: 'reader', revoke_keys: ['key_a'] });
});

test('an invitation', async () => {
  const { user } = await show(log, '/members', 'owner');
  await user.click(await button('Invite'));
  await user.type(screen.getByRole('textbox', { name: 'Address' }), 'new@example.com');
  await user.click(screen.getByRole('button', { name: 'Send invitation' }));
  const { body } = await confirm(user, ['Invite: new@example.com', 'Role: No console role']);
  expect(JSON.parse(body)).toEqual({ email: 'new@example.com' });
});

test('the transfer of the owner stays on the page until it is done, then signs out', async () => {
  const { user, went } = await show(log, '/members?transfer=1', 'owner');
  await user.click(await screen.findByRole('combobox', { name: 'New owner' }));
  await user.click(screen.getByRole('option', { name: 'Dev (dev@example.com)' }));
  await user.click(screen.getByRole('button', { name: 'Transfer and sign out' }));
  await asked();
  expect(went).toEqual([]);
  const { body } = await confirm(user, ['New owner: Dev (dev@example.com)']);
  expect(JSON.parse(body)).toEqual({ user: 'usr_3' });
  await waitFor(() => expect(went.some((url) => url.includes('/logout'))).toBe(true));
});

test('a new account: its password is named and not shown', async () => {
  const { user } = await show(log, '/users', 'admin');
  await user.click(await button('Make an account'));
  const form = within(await screen.findByRole('dialog'));
  await user.type(form.getByLabelText('Email address'), 'new@example.com');
  await user.type(form.getByLabelText('Name'), 'New');
  await user.type(form.getByLabelText('Password', { selector: 'input' }), SECRET);
  await user.click(await form.findByRole('checkbox', { name: 'Ops' }));
  await user.click(form.getByRole('button', { name: 'Make account' }));
  const { body } = await confirm(user, [
    'Make an account: new@example.com',
    'Name: New',
    'The address is verified: No',
    'Password: a new value, not shown here',
    'Groups: Ops',
  ]);
  expect(JSON.parse(body)).toMatchObject({ password: SECRET, groups: ['grp_1'] });
});

test('the groups of a user', async () => {
  const { user } = await show(log, '/users/usr_9', 'admin');
  await user.click(await screen.findByRole('checkbox', { name: 'Ops' }));
  await user.click(await button('Save'));
  const { body } = await confirm(user, ['Email address: usr_9@example.com', 'Groups, added: Ops']);
  expect(JSON.parse(body)).toEqual({ version: 5, groups: ['grp_1'] });
});

test('a group that is taken away is named', async () => {
  groups = ['grp_1'];
  const { user } = await show(log, '/users/usr_9', 'admin');
  await user.click(await screen.findByRole('checkbox', { name: 'Ops' }));
  await user.click(await button('Save'));
  const { body } = await confirm(user, [
    'Email address: usr_9@example.com',
    'Groups, removed: Ops',
  ]);
  expect(JSON.parse(body)).toEqual({ version: 5, groups: [] });
});

test('a suspension that is lifted', async () => {
  status = 'suspended';
  const { user } = await show(log, '/users/usr_9', 'admin');
  await user.click(await button('Activate'));
  const { body } = await confirm(user, ['Activate: usr_9@example.com']);
  expect(JSON.parse(body)).toEqual({ version: 5, status: 'active' });
});

test('the attributes of a user are named with their values', async () => {
  attributes = { team: 'red' };
  const { user } = await show(log, '/users/usr_9', 'admin');
  const box = await screen.findByDisplayValue('red');
  await user.clear(box);
  await user.type(box, 'blue');
  await user.click(await button('Save'));
  const { body } = await confirm(user, [
    'Email address: usr_9@example.com',
    'Attributes: team: blue',
  ]);
  expect(JSON.parse(body)).toEqual({ version: 5, attributes: { team: 'blue' } });
});

test('an attribute that is taken away is named', async () => {
  attributes = { team: 'red', limited: true };
  const { user } = await show(log, '/users/usr_9', 'admin');
  await user.click(await button(/^Remove limited/));
  await user.click(await button('Save'));
  const { body } = await confirm(user, [
    'Email address: usr_9@example.com',
    'Attributes, removed: limited',
  ]);
  expect(JSON.parse(body)).toEqual({ version: 5, attributes: { team: 'red' } });
});

test('after a conflict the dialog names what somebody else added and this save would take away', async () => {
  attributes = { team: 'red' };
  server.use(
    http.patch(at('/heimdall/v1/users/:id'), async ({ request }) => {
      const { version: from } = (await request.clone().json()) as { version: number };
      return from === version ? undefined : failure(409, 'version_conflict');
    }),
  );
  const { user } = await show(log, '/users/usr_9', 'admin');
  const box = await screen.findByDisplayValue('red');
  await user.clear(box);
  await user.type(box, 'blue');
  // Another administrator, meanwhile.
  attributes = { team: 'red', limited: true };
  version = 6;
  await user.click(await button('Save'));
  await waitFor(() => expect(writes()).toHaveLength(1));
  await screen.findByRole('alert');
  sent.length = 0;
  await user.click(await button('Save'));
  const { body } = await confirm(user, [
    'Email address: usr_9@example.com',
    'Attributes: team: blue',
    'Attributes, removed: limited',
  ]);
  expect(JSON.parse(body).version).toBe(6);
});

test('a suspension taken back from its message, after its dialog is gone', async () => {
  const { user } = await show(log, '/users/usr_9', 'admin');
  isProven = true;
  await user.click(await button('Take access away'));
  const way = within(await screen.findByRole('dialog'));
  await user.click(way.getByRole('radio', { name: 'Suspend the account' }));
  const suspend = way.getByRole('button', { name: /^Suspend/ });
  await waitFor(() => expect(suspend.matches(':disabled')).toBe(false));
  await user.click(suspend);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  isProven = false;
  sent.length = 0;
  await user.click(await button('Undo'));
  const { body } = await confirm(user, ['Activate: usr_9@example.com']);
  expect(JSON.parse(body)).toEqual({ version: 6, status: 'active' });
});

test('a refusal straight after an accepted proof is said, and nobody is asked in a circle', async () => {
  server.use(
    // Accepted, and forgotten at once.
    http.post(at('/heimdall/v1/me/proof'), () => new HttpResponse(null, { status: 204 })),
  );
  const { user } = await show(log, '/members', 'owner');
  await user.click(await button('Invite'));
  const address = screen.getByRole<HTMLInputElement>('textbox', { name: 'Address' });
  await user.type(address, 'new@example.com');
  await user.click(screen.getByRole('button', { name: 'Send invitation' }));
  await confirm(user, ['Invite: new@example.com', 'Role: No console role']);
  const still = await screen.findByRole('dialog', { name: 'The server still asks for a proof' });
  await user.click(within(still).getByRole('button', { name: 'Close' }));
  await screen.findByText(/Your sign-in is too old/);
  expect(screen.queryByRole('dialog', { name: 'Confirm that it is you' })).toBeNull();
  expect(address.value).toBe('new@example.com');
  expect(sent.filter((one) => one.path.endsWith('/me/proof'))).toHaveLength(1);
  expect(writes()).toHaveLength(2);
});
