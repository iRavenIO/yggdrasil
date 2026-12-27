// @vitest-environment jsdom
// Users, groups, clients, providers and the keys of one who loses power. Each rule has a test.
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import { holdsText } from '../../shell/held';
import { at, heimdall } from '../../test/fake';
import { sharedSpace } from '../../test/muninn';
import { accessible, around, failure, json, show } from '../../test/render';
import { originProblem, redirectProblem } from './addresses';

const { server, log } = heimdall();

const sent: { method: string; path: string; search: string; body: string }[] = [];
server.events.on('request:start', ({ request }) => {
  const url = new URL(request.url);
  if (!/^\/(heimdall|huginn)\/v1\//.test(url.pathname)) return;
  const entry = { method: request.method, path: url.pathname, search: url.search, body: '' };
  sent.push(entry);
  void request
    .clone()
    .text()
    .then((body) => (entry.body = body));
});
const writes = () => sent.filter((one) => one.method !== 'GET');

const user = (id: string, more: object = {}) => ({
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
const made = (id: string, acts: boolean, scopes: string[] = []) => ({
  key: { id, name: id, hint: 'ok_…1234', scopes },
  acts_for_users: acts,
});
const client = (more: object = {}) => ({
  id: 'cli_1',
  name: 'My App',
  kind: 'public',
  redirect_uris: ['https://app.test/cb'],
  logout_uris: [],
  allowed_origins: [],
  scopes: ['openid', 'profile', 'email'],
  first_party: false,
  tool: false,
  direct_signin: false,
  own_app: false,
  enabled: true,
  version: 2,
  ...more,
});
const provider = {
  id: 'idp_1',
  kind: 'oidc',
  name: 'Work',
  issuer: 'https://idp.test',
  client_id: 'abc',
  scopes: 'openid',
  allowed_domains: [],
  join_verified_email: false,
  enabled: true,
  version: 4,
};

let users = [user('usr_9')];
let clients = [client()];
let keys = [made('key_a', true), made('key_b', false)];

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  window.sessionStorage.clear();
  sent.length = 0;
  users = [user('usr_9')];
  clients = [client()];
  keys = [made('key_a', true), made('key_b', false)];
  server.use(
    ...around(),
    http.get(at('/heimdall/v1/users'), () => json({ users, next_cursor: null })),
    http.get(at('/heimdall/v1/users/:id'), ({ params }) =>
      json(users.find((one) => one.id === params['id']) ?? {}),
    ),
    http.get(at('/heimdall/v1/groups'), () => json({ groups: [] })),
    http.get(at('/heimdall/v1/members/:id/keys'), () => json({ keys })),
    http.get(at('/heimdall/v1/clients'), () => json({ clients })),
    http.get(at('/heimdall/v1/providers'), () => json({ providers: [provider] })),
    http.get(at('/odin/v1/settings'), () => json({ settings: [] })),
  );
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const off = (element: HTMLElement) =>
  element.matches(':disabled') || element.getAttribute('aria-disabled') === 'true';
const press = (name: string | RegExp) => screen.queryByRole('button', { name });
const kept = (client: Awaited<ReturnType<typeof show>>['client']) =>
  [client.getQueryCache(), client.getMutationCache()]
    .map((cache) => JSON.stringify(cache.getAll().map((one) => one.state)))
    .join() + JSON.stringify({ ...window.sessionStorage, ...window.localStorage });

const SUSPEND = 'Suspend the account';
const DELETE = 'Delete the account';
// The button says the way, and the keys it revokes with it.
const GO_SUSPEND = /^Suspend/;
const GO_DELETE = /^Delete/;

/** The one step that takes access away, with a way chosen. */
async function takeAway(view: Awaited<ReturnType<typeof show>>, way: string) {
  await view.user.click(await screen.findByRole('button', { name: 'Take access away' }));
  const dialog = await screen.findByRole('dialog');
  await view.user.click(within(dialog).getByRole('radio', { name: way }));
  return dialog;
}

async function openDelete(view: Awaited<ReturnType<typeof show>>) {
  const dialog = await takeAway(view, DELETE);
  await view.user.type(within(dialog).getByRole('textbox'), 'usr_9@example.com');
  return within(dialog);
}

describe('the keys of one who goes', () => {
  test('those that act for users are chosen, and go along', async () => {
    server.use(http.delete(at('/heimdall/v1/users/usr_9'), () => json({}, 200)));
    const view = await show(log, '/users/usr_9', 'admin');
    const dialog = await openDelete(view);
    expect(
      (await dialog.findByRole('checkbox', { name: /key_a.*acts for users/ })).getAttribute(
        'aria-checked',
      ),
    ).toBe('true');
    expect(dialog.getByRole('checkbox', { name: /key_b/ }).getAttribute('aria-checked')).toBe(
      'false',
    );
    await view.user.click(dialog.getByRole('button', { name: GO_DELETE }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    await waitFor(() => expect(writes()[0]!.body).toBe('{"revoke_keys":["key_a"]}'));
  });

  test('without the list nothing is deleted, and it says so', async () => {
    server.use(http.get(at('/heimdall/v1/members/:id/keys'), () => failure(503, 'internal')));
    const view = await show(log, '/users/usr_9', 'admin');
    const dialog = await openDelete(view);
    expect(await dialog.findByText(/could not be read/)).toBeTruthy();
    await view.user.click(dialog.getByRole('button', { name: GO_DELETE }));
    expect(writes()).toHaveLength(0);
  });

  test('a refusal reloads the list and keeps the choice, also when the list changed', async () => {
    server.use(
      http.delete(at('/heimdall/v1/users/usr_9'), () => {
        keys = [made('key_a', true), made('key_b', false), made('key_c', true)];
        return failure(409, 'version_conflict');
      }),
    );
    const view = await show(log, '/users/usr_9', 'admin');
    const dialog = await openDelete(view);
    await view.user.click(await dialog.findByRole('checkbox', { name: /key_b/ }));
    await view.user.click(dialog.getByRole('button', { name: GO_DELETE }));
    expect(await dialog.findByRole('checkbox', { name: /key_c/ })).toBeTruthy();
    await view.user.click(dialog.getByRole('button', { name: GO_DELETE }));
    await waitFor(() => expect(writes()).toHaveLength(2));
    await waitFor(() =>
      expect(JSON.parse(writes()[1]!.body).revoke_keys).toEqual(['key_a', 'key_b', 'key_c']),
    );
  });

  const members = (role: string) =>
    server.use(
      http.get(at('/heimdall/v1/members'), () =>
        json({
          members: [{ user: user('usr_9'), role, added_by: 'usr_1' }],
          next_cursor: null,
        }),
      ),
      http.get(at('/heimdall/v1/invites'), () => json({ invites: [], next_cursor: null })),
      http.put(at('/heimdall/v1/members/usr_9'), () => json({})),
    );
  const pick = async (view: Awaited<ReturnType<typeof show>>, role: string) => {
    await view.user.click(await screen.findByRole('combobox', { name: /usr_9/ }));
    await view.user.click(await screen.findByRole('option', { name: role }));
    return within(await screen.findByRole('dialog'));
  };

  test('a role is not lowered while the keys cannot be read', async () => {
    members('admin');
    server.use(http.get(at('/heimdall/v1/members/:id/keys'), () => failure(503, 'internal')));
    const view = await show(log, '/members', 'admin');
    const dialog = await pick(view, 'Reader');
    expect(await dialog.findByText(/could not be read/)).toBeTruthy();
    expect(off(dialog.getByRole('button', { name: 'Change role' }))).toBe(true);
  });

  test('an admin who becomes a manager loses every key they made, and may keep some', async () => {
    members('admin');
    server.use(
      http.get(at('/odin/v1/settings/heimdall.members.roles'), () =>
        json({ name: 'heimdall.members.roles', value: ['admin', 'manager'] }),
      ),
    );
    const view = await show(log, '/members', 'owner');
    const down = await pick(view, 'Manager');
    await view.user.click(await down.findByRole('checkbox', { name: /key_a/ }));
    await view.user.click(down.getByRole('button', { name: 'Change role' }));
    await waitFor(() =>
      expect(writes()[0]?.body).toBe('{"role":"manager","revoke_keys":["key_b"]}'),
    );
  });

  test('a lowered role takes the chosen keys, a raised one asks for none', async () => {
    members('developer');
    const view = await show(log, '/members', 'admin');
    const down = await pick(view, 'Reader');
    await down.findByRole('checkbox', { name: /key_a/ });
    await view.user.click(down.getByRole('button', { name: 'Change role' }));
    await waitFor(() =>
      expect(writes()[0]?.body).toBe('{"role":"reader","revoke_keys":["key_a"]}'),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const up = await pick(view, 'Admin');
    expect(up.queryByRole('checkbox')).toBeNull();
    await view.user.click(up.getByRole('button', { name: 'Change role' }));
    await waitFor(() => expect(writes()[1]?.body).toBe('{"role":"admin"}'));
  });
});

describe('a manager', () => {
  const desk = { name: 'desk', label: 'Example desk', type: 'boolean' };
  const manager = async (path: string, rights: string[]) => {
    server.use(
      http.get(at('/heimdall/v1/user-attributes'), () => json({ attributes: [desk] })),
      http.patch(at('/heimdall/v1/users/usr_9'), () => json({})),
    );
    log.rights = rights;
    return show(log, path, 'manager');
  };
  afterEach(() => (log.rights = undefined));

  test('changes the one attribute by its label, and sends the others as they were', async () => {
    users = [user('usr_9', { role: 'reader', attributes: { team: 'ops', seats: 3 } })];
    const view = await manager('/users/usr_9', [
      'heimdall.users.read',
      'heimdall.users.attribute.write:desk',
    ]);
    const field = await screen.findByRole('switch', { name: 'Example desk' });
    expect(off(screen.getByRole('textbox', { name: 'Name' }))).toBe(true);
    expect(press('Take access away')).toBeNull();
    await view.user.click(field);
    await view.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(writes()[0]?.body).toBe(
        '{"version":5,"attributes":{"team":"ops","seats":3,"desk":true}}',
      ),
    );
  });

  test('changes a person without a role only', async () => {
    users = [user('usr_9', { role: 'reader' })];
    const rights = ['heimdall.users.read', 'heimdall.users.write', 'heimdall.users.delete'];
    await manager('/users/usr_9', rights);
    expect(off(await screen.findByRole('textbox', { name: 'Name' }))).toBe(true);
    expect(off(await screen.findByRole('switch', { name: 'Example desk' }))).toBe(true);
    expect(press('Take access away')).toBeNull();
    expect(press('Save')).toBeNull();
  });

  test('begins at the first page that is open, and sees no other in the menu', async () => {
    await manager('/', ['heimdall.users.read']);
    expect(await screen.findByRole('heading', { level: 1, name: 'Users' })).toBeTruthy();
    expect(window.location.pathname).toBe('/console/users');
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();
  });
});

describe('removing a member, and what uses a group', () => {
  test('removal waits for the keys and takes the chosen ones', async () => {
    server.use(
      http.get(at('/heimdall/v1/members'), () =>
        json({
          members: [{ user: user('usr_9'), role: 'reader', added_by: 'usr_1' }],
          next_cursor: null,
        }),
      ),
      http.get(at('/heimdall/v1/invites'), () => json({ invites: [], next_cursor: null })),
      http.delete(at('/heimdall/v1/members/usr_9'), () => json({})),
    );
    const view = await show(log, '/members', 'admin');
    await view.user.click(await screen.findByRole('button', { name: /Remove/ }));
    const dialog = within(await screen.findByRole('dialog'));
    await dialog.findByRole('checkbox', { name: /key_a/ });
    await view.user.click(dialog.getByRole('button', { name: /Remove/ }));
    await waitFor(() => expect(writes()[0]?.body).toBe('{"revoke_keys":["key_a"]}'));
  });

  test('a group says what uses it', async () => {
    server.use(
      http.get(at('/heimdall/v1/groups'), () =>
        json({ groups: [{ id: 'grp_1', name: 'Ops', members: 1, created_at: '' }] }),
      ),
      http.get(at('/huginn/v1/ceilings'), () =>
        json({
          ceilings: [{ id: 'cei_1', subject_kind: 'group', subject_id: 'grp_1', window: 'day' }],
        }),
      ),
      http.get(at('/huginn/v1/admin/names'), () =>
        json({ names: [{ id: 'nam_1', name: 'fast', visible_to: ['grp_1'] }] }),
      ),
      http.get(at('/muninn/v1/admin/shared'), () =>
        json({
          spaces: [
            sharedSpace({ id: 'spc_1', name: 'Handbook', read: ['grp_1'], write: [] }),
            sharedSpace({ id: 'spc_2', name: 'Written', read: 'all_users', write: ['grp_1'] }),
            sharedSpace({ id: 'spc_3', name: 'Open to all', read: 'all_users', write: [] }),
          ],
        }),
      ),
    );
    await show(log, '/groups/grp_1', 'admin');
    expect(await screen.findByRole('link', { name: 'Shared space: Handbook' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Shared space: Written' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Shared space: Open to all' })).toBeNull();
    expect(await screen.findByRole('link', { name: 'Spending ceiling, each day' })).toBeTruthy();
    expect(await screen.findByRole('link', { name: 'Name of a model: fast' })).toBeTruthy();
    await accessible();
  });
});

describe('making and changing an account', () => {
  const make = async (password?: string) => {
    const view = await show(log, '/users', 'admin');
    await view.user.click(await screen.findByRole('button', { name: 'Make an account' }));
    const dialog = within(await screen.findByRole('dialog'));
    await view.user.type(dialog.getByLabelText('Email address'), 'new@example.com');
    await view.user.type(dialog.getByLabelText('Name'), 'New');
    if (password) await view.user.type(dialog.getByLabelText('Password'), password);
    return { view, dialog };
  };
  const accepts = () =>
    server.use(http.post(at('/heimdall/v1/users'), () => json(user('usr_new'), 201)));

  test('without a password none is sent', async () => {
    accepts();
    const { view, dialog } = await make();
    await view.user.click(dialog.getByRole('button', { name: 'Make account' }));
    await waitFor(() => expect(writes()[0]?.body).toContain('new@example.com'));
    expect(JSON.parse(writes()[0]!.body)).toEqual({
      email: 'new@example.com',
      display_name: 'New',
      email_verified: false,
    });
  });

  test('a password and the groups are sent, and the password is kept nowhere', async () => {
    accepts();
    server.use(
      http.get(at('/heimdall/v1/groups'), () =>
        json({ groups: [{ id: 'grp_1', name: 'Ops', members: 0, created_at: '' }] }),
      ),
    );
    const { view, dialog } = await make('a long passphrase 9');
    await view.user.click(dialog.getByRole('checkbox', { name: 'Ops' }));
    await view.user.click(dialog.getByRole('button', { name: 'Make account' }));
    await waitFor(() => expect(writes()[0]?.body).toContain('grp_1'));
    expect(JSON.parse(writes()[0]!.body).password).toBe('a long passphrase 9');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(kept(view.client)).not.toContain('passphrase');
    expect(document.body.innerHTML).not.toContain('passphrase');
  });

  test('a taken address is said, and what is typed stays', async () => {
    server.use(http.post(at('/heimdall/v1/users'), () => failure(409, 'email_taken')));
    const { view, dialog } = await make();
    await view.user.click(dialog.getByRole('button', { name: 'Make account' }));
    expect((await dialog.findByRole('alert')).textContent).toContain('email_taken');
    expect((dialog.getByLabelText('Email address') as HTMLInputElement).value).toBe(
      'new@example.com',
    );
  });

  test('attributes of an account are saved', async () => {
    server.use(http.patch(at('/heimdall/v1/users/usr_9'), () => json({})));
    const view = await show(log, '/users/usr_9', 'admin');
    await view.user.type(await screen.findByRole('textbox', { name: 'Name' }), ' Two');
    await view.user.type(screen.getByRole('textbox', { name: 'Attribute' }), 'team');
    await view.user.type(screen.getByRole('textbox', { name: 'Value' }), 'ops');
    await view.user.click(screen.getByRole('button', { name: 'Add' }));
    await view.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(writes()[0]?.body).toContain('"attributes":{"team":"ops"}'));
    // Saved, so that leaving asks nothing any more.
    await waitFor(() => expect(holdsText()).toBe(false));
  });

  test('suspend asks for no address, names the keys it revokes and sends the version', async () => {
    server.use(http.patch(at('/heimdall/v1/users/usr_9'), () => json({})));
    const view = await show(log, '/users/usr_9', 'admin');
    const dialog = within(await takeAway(view, SUSPEND));
    const go = dialog.getByRole('button', { name: GO_SUSPEND });
    await dialog.findByRole('checkbox', { name: /key_a/ });
    expect(dialog.queryByRole('textbox')).toBeNull();
    expect(go.textContent).toBe('Suspend and revoke 1 key');
    await view.user.click(go);
    await waitFor(() =>
      expect(writes()[0]?.body).toBe('{"version":5,"status":"suspended","revoke_keys":["key_a"]}'),
    );
  });

  test('a suspension made from an old version is told and read again', async () => {
    server.use(
      http.patch(at('/heimdall/v1/users/usr_9'), () => {
        users = [user('usr_9', { version: 6 })];
        return failure(409, 'version_conflict');
      }),
    );
    const view = await show(log, '/users/usr_9', 'admin');
    const dialog = within(await takeAway(view, SUSPEND));
    await dialog.findByRole('checkbox', { name: /key_a/ });
    await view.user.click(dialog.getByRole('button', { name: GO_SUSPEND }));
    expect((await dialog.findByRole('alert')).textContent).toContain('version_conflict');
    await view.user.click(dialog.getByRole('button', { name: GO_SUSPEND }));
    await waitFor(() => expect(writes()[1]?.body).toContain('"version":6'));
  });

  test('a suspended account is activated', async () => {
    users = [user('usr_9', { status: 'suspended' })];
    server.use(http.patch(at('/heimdall/v1/users/usr_9'), () => json({})));
    const view = await show(log, '/users/usr_9', 'admin');
    await view.user.click(await screen.findByRole('button', { name: 'Activate' }));
    await waitFor(() => expect(writes()[0]?.body).toBe('{"version":5,"status":"active"}'));
  });

  const open = async (role: string, tab: string) => {
    server.use(
      http.get(at('/heimdall/v1/users/usr_9/sessions'), () =>
        json({
          sessions: [
            { id: 'ses_1', client: { id: 'c', name: 'Web' }, ua: 'Browser', last_seen_at: null },
          ],
        }),
      ),
      http.get(at('/heimdall/v1/users/usr_9/keys'), () =>
        json({ keys: [{ id: 'key_u', name: 'mine', hint: 'ok_…9', revoked_at: null }] }),
      ),
    );
    const view = await show(log, '/users/usr_9', role);
    await view.user.click(await screen.findByRole('tab', { name: tab }));
    return view;
  };

  test('every session of a user is ended', async () => {
    server.use(http.delete(at('/heimdall/v1/users/usr_9/sessions'), () => json({})));
    const view = await open('admin', 'Sessions');
    await view.user.click(await screen.findByRole('button', { name: 'Sign out everywhere' }));
    await waitFor(() =>
      expect(writes()[0]).toMatchObject({
        method: 'DELETE',
        path: '/heimdall/v1/users/usr_9/sessions',
      }),
    );
  });

  test('a key of a user is revoked', async () => {
    server.use(http.delete(at('/heimdall/v1/users/usr_9/keys/key_u'), () => json({})));
    const view = await open('admin', 'Keys');
    await view.user.click(await screen.findByRole('button', { name: 'Revoke mine' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(writes()).toHaveLength(0);
    await view.user.click(dialog.getByRole('button', { name: 'Revoke the key' }));
    await waitFor(() => expect(writes()[0]?.path).toBe('/heimdall/v1/users/usr_9/keys/key_u'));
  });

  for (const role of ['reader', 'developer']) {
    test(`a ${role} ends no session and revokes no key`, async () => {
      const view = await open(role, 'Sessions');
      await screen.findByText('Browser');
      expect(press('Sign out everywhere')).toBeNull();
      await view.user.click(screen.getByRole('tab', { name: 'Keys' }));
      await screen.findByText('mine');
      expect(press(/Revoke/)).toBeNull();
    });

    test(`a ${role} sees providers and changes none`, async () => {
      await show(log, '/signin', role);
      await screen.findByRole('heading', { name: 'Work' });
      expect(press(/^(Add provider|Edit|Test|Delete provider)$/)).toBeNull();
      expect(screen.queryByRole('switch', { name: 'Offer at sign-in' })).toBeNull();
    });

    test(`a ${role} is offered no account to make, suspend or delete`, async () => {
      await show(log, '/users/usr_9', role);
      await screen.findByLabelText('Name');
      expect(press(/^(Suspend|Delete|Activate|Make an account)$/)).toBeNull();
    });
  }
});

describe('how a user can sign in', () => {
  const open = async (sign_in: object) => {
    users = [user('usr_9', { sign_in })];
    await show(log, '/users/usr_9', 'admin');
    return within(await screen.findByRole('region', { name: 'Ways to sign in' }));
  };
  const none = { password: false, passkeys: 0, providers: [], totp: false };

  test('each way is named', async () => {
    const ways = await open({
      password: true,
      passkeys: 2,
      providers: ['<b>Work</b>'],
      totp: true,
    });
    expect(ways.getAllByRole('listitem').map((one) => one.textContent)).toEqual([
      'Password',
      '2 passkeys',
      'Outside provider: <b>Work</b>',
    ]);
    expect(ways.getByText('A time-based code is asked as a second step.')).toBeTruthy();
    expect(ways.queryByRole('alert')).toBeNull();
  });

  test('no way of its own is said, with what to do, also with a code set up', async () => {
    const ways = await open({ ...none, totp: true });
    expect(ways.getByRole('alert').textContent).toContain('no password, no passkey');
    expect(ways.getByText(/Forgot password/)).toBeTruthy();
    expect(ways.getByRole('link', { name: 'Open Sign-in' }).getAttribute('href')).toContain(
      '/signin',
    );
  });

  test.each([
    ['a passkey', { passkeys: 1 }],
    ['a provider', { providers: ['Work'] }],
    ['a password', { password: true }],
  ])('%s is a way', async (_, one) => {
    const ways = await open({ ...none, ...one });
    expect(ways.queryByRole('alert')).toBeNull();
  });
});

describe('keys chosen from the start', () => {
  const manager = () => [
    made('key_a', true),
    made('key_b', false, ['huginn.call']),
    made('key_h', false, ['heimdall.members.write']),
  ];
  const checked = (dialog: ReturnType<typeof within>, name: RegExp) =>
    dialog.getByRole('checkbox', { name }).getAttribute('aria-checked');

  test('suspending lists them, chooses the two kinds, says why and sends them', async () => {
    keys = manager();
    server.use(http.patch(at('/heimdall/v1/users/usr_9'), () => json({})));
    const view = await show(log, '/users/usr_9', 'admin');
    const dialog = within(await takeAway(view, SUSPEND));
    await dialog.findByRole('checkbox', { name: /key_a/ });
    expect(checked(dialog, /key_a.*acts for users/)).toBe('true');
    expect(checked(dialog, /key_h.*can change who has access/)).toBe('true');
    expect(checked(dialog, /key_b/)).toBe('false');
    expect(dialog.getByText(/keep that power/)).toBeTruthy();
    await view.user.click(dialog.getByRole('button', { name: GO_SUSPEND }));
    await waitFor(() =>
      expect(writes()[0]?.body).toBe(
        '{"version":5,"status":"suspended","revoke_keys":["key_a","key_h"]}',
      ),
    );
  });

  test('nothing is suspended while the keys cannot be read', async () => {
    server.use(http.get(at('/heimdall/v1/members/:id/keys'), () => failure(503, 'internal')));
    const view = await show(log, '/users/usr_9', 'admin');
    const dialog = within(await takeAway(view, SUSPEND));
    expect(await dialog.findByText(/could not be read/)).toBeTruthy();
    await view.user.click(dialog.getByRole('button', { name: GO_SUSPEND }));
    expect(writes()).toHaveLength(0);
  });

  test('who made none sees no list', async () => {
    keys = [];
    const view = await show(log, '/users/usr_9', 'admin');
    const dialog = within(await takeAway(view, SUSPEND));
    await dialog.findByText(/made no keys/);
    expect(dialog.queryByRole('checkbox')).toBeNull();
    expect(dialog.queryByRole('group')).toBeNull();
  });
});

describe('what an application may ask for', () => {
  const HUGINN = "Call AI models in the user's name; counts against the user's limits";

  test('the page shows it in words; an unknown scope by its name', async () => {
    clients = [client({ scopes: ['openid', 'huginn.call', 'muninn.user', 'muninn.other'] })];
    await show(log, '/clients/cli_1', 'admin');
    const list = within(await screen.findByRole('list', { name: 'What it may ask users for' }));
    expect(list.getAllByRole('listitem').map((one) => one.textContent)).toEqual([
      'Know who the user is (always on)',
      HUGINN,
      "Read, change and delete every file in the user's space",
      'muninn.other',
    ]);
  });

  test('openid stays on; what is chosen is sent; what was held is kept', async () => {
    clients = [client({ scopes: ['muninn.other'] })];
    server.use(http.patch(at('/heimdall/v1/clients/cli_1'), () => json(client())));
    const view = await show(log, '/clients/cli_1', 'admin');
    await view.user.click(await screen.findByRole('button', { name: 'Edit' }));
    const openid = screen.getByRole('checkbox', { name: /always on/ });
    expect(off(openid)).toBe(true);
    expect(openid.getAttribute('aria-checked')).toBe('true');
    expect(
      screen.getByRole('checkbox', { name: 'muninn.other' }).getAttribute('aria-checked'),
    ).toBe('true');
    await view.user.click(screen.getByRole('checkbox', { name: HUGINN }));
    await view.user.click(screen.getByRole('button', { name: 'Save application' }));
    await waitFor(() => expect(writes()[0]?.body).toContain('scopes'));
    expect(JSON.parse(writes()[0]!.body).scopes).toEqual(['openid', 'muninn.other', 'huginn.call']);
  });

  test('a new client has openid though none was said', async () => {
    server.use(http.post(at('/heimdall/v1/clients'), () => json(client(), 201)));
    const view = await show(log, '/clients', 'admin');
    await view.user.click(await screen.findByRole('button', { name: 'Register application' }));
    await view.user.type(screen.getByLabelText('Name'), 'New');
    await view.user.click(screen.getByRole('button', { name: 'Save application' }));
    await waitFor(() => expect(writes()[0]?.body).toContain('openid'));
    expect(JSON.parse(writes()[0]!.body).scopes).toEqual([
      'openid',
      'profile',
      'email',
      'offline_access',
    ]);
  });

  test('a tool shows them and cannot be changed', async () => {
    clients = [client({ tool: true, scopes: ['openid', 'huginn.call'] })];
    await show(log, '/clients/cli_1', 'admin');
    expect(await screen.findByText(HUGINN)).toBeTruthy();
    expect(press('Edit')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});

describe('the mark of an own application', () => {
  const change = () =>
    server.use(http.patch(at('/heimdall/v1/clients/cli_1'), () => json(client())));
  const mark = () => screen.queryByRole('switch', { name: 'Own app' });
  const save = () => screen.getByRole('button', { name: 'Save application' });
  const marked = () => client({ own_app: true, direct_signin: true });

  test('the list and the page say what it is', async () => {
    clients = [marked()];
    const view = await show(log, '/clients', 'admin');
    expect(await screen.findByText('Own app')).toBeTruthy();
    await view.user.click(screen.getByRole('link', { name: 'My App' }));
    expect(
      await screen.findByText(/sign in inside the app without a page of consent/),
    ).toBeTruthy();
  });

  test('an owner turns it on, with sign-in by its own forms', async () => {
    change();
    const view = await show(log, '/clients/cli_1', 'owner');
    await view.user.click(await screen.findByRole('button', { name: 'Edit' }));
    await view.user.click(mark()!);
    expect(screen.getByText(/also lets the app sign users in with its own forms/)).toBeTruthy();
    await view.user.click(save());
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(JSON.parse(writes()[0]!.body)).toEqual({
      name: 'My App',
      kind: 'public',
      direct_signin: true,
      own_app: true,
      scopes: ['openid', 'profile', 'email'],
      redirect_uris: ['https://app.test/cb'],
      logout_uris: [],
      allowed_origins: [],
      version: 2,
    });
  });

  test('taking it off asks first and names the effect', async () => {
    clients = [marked()];
    change();
    const view = await show(log, '/clients/cli_1', 'owner');
    await view.user.click(await screen.findByRole('button', { name: 'Edit' }));
    await view.user.click(mark()!);
    expect(screen.getByRole('alert').textContent).toContain('signed out');
    expect(mark()!.getAttribute('aria-checked')).toBe('true');
    await view.user.click(screen.getByRole('button', { name: 'Keep the mark' }));
    expect(screen.queryByRole('alert')).toBeNull();
    await view.user.click(mark()!);
    await view.user.click(screen.getByRole('button', { name: 'Remove the mark' }));
    expect(mark()!.getAttribute('aria-checked')).toBe('false');
    expect(writes()).toHaveLength(0);
    await view.user.click(save());
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(JSON.parse(writes()[0]!.body)).toEqual({
      name: 'My App',
      kind: 'public',
      direct_signin: true,
      own_app: false,
      scopes: ['openid', 'profile', 'email'],
      redirect_uris: ['https://app.test/cb'],
      logout_uris: [],
      allowed_origins: [],
      version: 2,
    });
  });

  test.each([{ before: false }, { before: true }])(
    'after a conflict a second save leaves the mark as the server has it, from $before',
    async ({ before }) => {
      const app = (own_app: boolean, version: number) =>
        client({ own_app, direct_signin: own_app, version });
      clients = [app(before, 2)];
      let refused = false;
      server.use(
        http.patch(at('/heimdall/v1/clients/cli_1'), () => {
          if (refused) return json(client());
          refused = true;
          // Somebody else has changed the mark meanwhile.
          clients = [app(!before, 3)];
          return HttpResponse.json(
            { error: { code: 'version_conflict', message: 'no', request_id: 'rqs_1' } },
            { status: 409 },
          );
        }),
      );
      const view = await show(log, '/clients/cli_1', 'owner');
      await view.user.click(await screen.findByRole('button', { name: 'Edit' }));
      await view.user.click(save());
      await waitFor(() => expect(mark()!.getAttribute('aria-checked')).toBe(String(!before)));
      await view.user.click(save());
      await waitFor(() => expect(writes()).toHaveLength(2));
      expect(JSON.parse(writes()[1]!.body)).not.toHaveProperty('own_app');
      expect(JSON.parse(writes()[1]!.body).version).toBe(3);
    },
  );

  test('a choice made before a conflict is not sent until it is made again', async () => {
    let refused = false;
    server.use(
      http.patch(at('/heimdall/v1/clients/cli_1'), () => {
        if (refused) return json(client());
        refused = true;
        return HttpResponse.json(
          { error: { code: 'version_conflict', message: 'no', request_id: 'rqs_1' } },
          { status: 409 },
        );
      }),
    );
    const view = await show(log, '/clients/cli_1', 'owner');
    await view.user.click(await screen.findByRole('button', { name: 'Edit' }));
    await view.user.click(mark()!);
    await view.user.click(save());
    await waitFor(() => expect(mark()!.getAttribute('aria-checked')).toBe('false'));
    await view.user.click(save());
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(JSON.parse(writes()[1]!.body)).not.toHaveProperty('own_app');
  });

  test('an admin cannot change, renew or remove a marked one', async () => {
    clients = [marked()];
    await show(log, '/clients/cli_1', 'admin');
    expect(await screen.findByText(/Only an owner can change/)).toBeTruthy();
    for (const name of ['Edit', 'New secret', 'Delete application']) expect(press(name)).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(writes()).toHaveLength(0);
  });

  test('an admin has no switch and sends no mark', async () => {
    change();
    const view = await show(log, '/clients/cli_1', 'admin');
    await view.user.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(mark()).toBeNull();
    await view.user.click(save());
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(JSON.parse(writes()[0]!.body)).not.toHaveProperty('own_app');
  });
});

describe('open registration', () => {
  test('says what it needs, with a link to Mail', async () => {
    server.use(
      http.get(at('/odin/v1/settings'), () =>
        json({
          settings: [
            { name: 'heimdall.registration.policy', value: 'open', version: 1, locked: false },
          ],
        }),
      ),
    );
    await show(log, '/signin', 'admin');
    expect(await screen.findByText(/works as “Invited people”/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Set up mail' }).getAttribute('href')).toContain(
      '/mail',
    );
  });
});

describe('what a user holds is only text', () => {
  test('markup, direction marks, a long name, a picture address', async () => {
    const long = 'x'.repeat(254);
    users = [
      user('usr_9', {
        display_name: `<img src=x>\u202Eevil ${long}`,
        attributes: { picture: 'https://elsewhere.test/a.png', level: 3 },
      }),
    ];
    server.use(http.patch(at('/heimdall/v1/users/usr_9'), () => json({})));
    const view = await show(log, '/users', 'admin');
    const name = await screen.findByRole('link', { name: /evil/ });
    expect(name.querySelector('bdi')?.textContent).toContain('<img src=x>');
    expect(document.querySelector('img')).toBeNull();
    await view.user.click(name);
    const attribute = await screen.findByDisplayValue('https://elsewhere.test/a.png');
    expect(attribute).toBeTruthy();
    expect(document.querySelector('img')).toBeNull();
    // A number that was not touched stays a number.
    await view.user.type(screen.getByDisplayValue('https://elsewhere.test/a.png'), 'x');
    await view.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(writes()[0]?.body).toContain('"level":3'));
    expect(JSON.parse(writes()[0]!.body).version).toBe(5);
  });

  test('a link in the list stays the same one when the groups arrive', async () => {
    users = [user('usr_9', { groups: ['grp_1'] })];
    let release = () => {};
    const gate = new Promise<void>((done) => (release = done));
    server.use(
      http.get(at('/heimdall/v1/groups'), async () => {
        await gate;
        return json({ groups: [{ id: 'grp_1', name: 'Ops', members: 1, created_at: '' }] });
      }),
    );
    await show(log, '/users', 'admin');
    const link = await screen.findByRole('link', { name: 'usr_9' });
    link.focus();
    release();
    await screen.findByText('Ops', { selector: 'bdi' });
    expect(link.isConnected).toBe(true);
    expect(document.activeElement).toBe(link);
  });

  test('the searched text is sent and stays out of the address of the page', async () => {
    const view = await show(log, '/users?role=admin', 'admin');
    await view.user.type(await screen.findByLabelText('Search'), 'ada@example.com');
    await view.user.click(within(screen.getByRole('main')).getByRole('button', { name: 'Search' }));
    await waitFor(() =>
      expect(sent.some((one) => one.search.includes('q=ada%40example.com'))).toBe(true),
    );
    expect(window.location.href).not.toContain('ada');
    expect(window.location.search).toBe('?role=admin');
    await accessible();
  });
});

describe('nobody is offered what is refused', () => {
  test('the owner cannot be suspended or deleted', async () => {
    users = [user('usr_9', { role: 'owner' })];
    await show(log, '/users/usr_9', 'admin');
    expect(await screen.findByText(/This is the owner/)).toBeTruthy();
    expect(press('Take access away')).toBeNull();
  });

  test('oneself cannot be suspended or deleted', async () => {
    users = [user('usr_1')];
    await show(log, '/users/usr_1', 'admin');
    await screen.findByLabelText('Name');
    expect(press('Take access away')).toBeNull();
  });

  test('a developer looks and changes nothing', async () => {
    const view = await show(log, '/users', 'developer');
    expect(await screen.findByText('Your role can look, not change.')).toBeTruthy();
    expect(press('Make an account')).toBeNull();
    await view.user.click(await screen.findByRole('link', { name: 'usr_9' }));
    expect(off(await screen.findByLabelText('Name'))).toBe(true);
    expect(press('Delete')).toBeNull();
    expect(press('Save')).toBeNull();
  });

  test('the server’s refusal is said in words', async () => {
    server.use(http.patch(at('/heimdall/v1/users/usr_9'), () => failure(403, 'forbidden')));
    const view = await show(log, '/users/usr_9', 'admin');
    await view.user.type(await screen.findByLabelText('Name'), 'x');
    await view.user.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findByRole('alert')).textContent).toContain('forbidden');
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('usr_9x');
  });

  test('a first-party and a tool client are read only', async () => {
    clients = [client({ first_party: true }), client({ id: 'cli_2', name: 'Tool', tool: true })];
    const view = await show(log, '/clients/cli_1', 'admin');
    await screen.findByText('Part of the installation. It cannot be changed.');
    expect(press(/^(Edit|Delete application|New secret)$/)).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    await accessible();
    view.unmount();
    await show(log, '/clients/cli_2', 'admin');
    await screen.findByText('Set by the deployment. It cannot be changed.');
    expect(press(/^(Edit|Delete application|New secret)$/)).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
  });

  test('a reader is offered no client and no provider to change', async () => {
    await show(log, '/clients', 'reader').catch(() => {});
    expect(press('Register application')).toBeNull();
  });
});

describe('secrets and addresses of a client', () => {
  test('a new secret is shown once and kept nowhere', async () => {
    server.use(
      http.post(at('/heimdall/v1/clients'), () =>
        json(client({ kind: 'confidential', secret: 'cs_ONCE' }), 201),
      ),
    );
    const view = await show(log, '/clients', 'admin');
    await view.user.click(await screen.findByRole('button', { name: 'Register application' }));
    await view.user.type(screen.getByLabelText('Name'), 'New');
    await view.user.type(
      screen.getByRole('textbox', { name: 'Redirect addresses' }),
      'https://a.test/cb',
    );
    await view.user.click(screen.getByRole('button', { name: 'Save application' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('cs_ONCE')).toBeTruthy();
    await view.user.click(within(dialog).getByRole('button', { name: 'I have kept it' }));
    await waitFor(() => expect(document.body.innerHTML).not.toContain('cs_ONCE'));
    expect(kept(view.client)).not.toContain('cs_ONCE');
    expect(JSON.stringify(sent)).not.toContain('cs_ONCE');
  });

  test('made confidential shows the secret; made public warns first', async () => {
    server.use(
      http.patch(at('/heimdall/v1/clients/cli_1'), () =>
        json(client({ kind: 'confidential', secret: 'cs_TURNED' })),
      ),
    );
    clients = [client({ kind: 'confidential' })];
    const view = await show(log, '/clients/cli_1', 'admin');
    await view.user.click(await screen.findByRole('button', { name: 'Edit' }));
    await view.user.click(screen.getByRole('combobox', { name: 'Kind' }));
    await view.user.click(await screen.findByRole('option', { name: 'Public' }));
    expect(screen.getByText(/A public application has no secret/)).toBeTruthy();
    await view.user.click(screen.getByRole('button', { name: 'Save application' }));
    expect(within(await screen.findByRole('dialog')).getByText('cs_TURNED')).toBeTruthy();
  });

  test('replacing the secret says what happens before it is done', async () => {
    clients = [client({ kind: 'confidential' })];
    const view = await show(log, '/clients/cli_1', 'admin');
    await view.user.click(await screen.findByRole('button', { name: 'New secret' }));
    expect(await screen.findByText(/The old secret stops at once/)).toBeTruthy();
    expect(writes()).toHaveLength(0);
  });

  test('the secret route answers the whole client, and its secret is shown', async () => {
    clients = [client({ kind: 'confidential' })];
    server.use(
      http.post(at('/heimdall/v1/clients/cli_1/secret'), () =>
        json(client({ kind: 'confidential', secret: 'cs_NEW' })),
      ),
    );
    const view = await show(log, '/clients/cli_1', 'admin');
    await view.user.click(await screen.findByRole('button', { name: 'New secret' }));
    const confirm = within(await screen.findByRole('dialog'));
    await view.user.type(confirm.getByRole('textbox'), 'My App');
    await view.user.click(confirm.getByRole('button', { name: 'New secret' }));
    expect(await screen.findByText('cs_NEW')).toBeTruthy();
    expect(kept(view.client)).not.toContain('cs_NEW');
  });

  test('origins and redirects are judged as the server does', () => {
    expect(originProblem('https://*.a.test')).toBe('wildcard');
    expect(originProblem('https://a.test/')).toBe('slash');
    expect(originProblem('https://a.test/x')).toBe('path');
    expect(originProblem('https://a.test:443')).toBe('port');
    expect(originProblem('http://a.test')).toBe('http');
    expect(originProblem('https://A.test')).toBe('form');
    expect(originProblem('http://localhost:5173')).toBeUndefined();
    expect(redirectProblem('https://a.test/cb#x')).toBe('characters');
    expect(redirectProblem('http://a.test/cb')).toBe('http');
    expect(redirectProblem('javascript:alert(1)')).toBe('form');
    expect(redirectProblem('com.example.app:/cb')).toBeUndefined();
    expect(redirectProblem('http://127.0.0.1:8000/cb')).toBeUndefined();
  });

  test('a wrong origin is explained, and the server’s answer names the field', async () => {
    server.use(
      http.patch(at('/heimdall/v1/clients/cli_1'), () =>
        failure(400, 'invalid_request', { field: 'logout_uris' }),
      ),
    );
    const view = await show(log, '/clients/cli_1', 'admin');
    await view.user.click(await screen.findByRole('button', { name: 'Edit' }));
    const origins = screen.getByLabelText('Allowed origins');
    await view.user.type(origins, 'https://a.test/');
    expect(screen.getByText(/no slash at the end/)).toBeTruthy();
    expect(off(screen.getByRole('button', { name: 'Save application' }))).toBe(true);
    await view.user.type(origins, '{Backspace}');
    await view.user.click(screen.getByRole('button', { name: 'Save application' }));
    expect(await screen.findByText('The server did not accept this.')).toBeTruthy();
    expect(screen.getByLabelText('Addresses after sign-out').getAttribute('aria-invalid')).toBe(
      'true',
    );
  });
});

describe('outside providers', () => {
  test('the secret is sent once, with a warning, and kept nowhere', async () => {
    server.use(http.patch(at('/heimdall/v1/providers/idp_1'), () => json(provider)));
    const view = await show(log, '/signin', 'admin');
    await view.user.click(await screen.findByRole('button', { name: 'Edit' }));
    await view.user.type(screen.getByLabelText('Client secret'), 'ps_SECRET');
    expect(screen.getByText(/replaces the stored secret/)).toBeTruthy();
    await view.user.click(screen.getByRole('button', { name: 'Save provider' }));
    await waitFor(() => expect(writes()[0]?.body).toContain('ps_SECRET'));
    expect(JSON.parse(writes()[0]!.body).version).toBe(4);
    await waitFor(() => expect(screen.queryByLabelText('Client secret')).toBeNull());
    await view.user.click(screen.getByRole('switch', { name: 'Offer at sign-in' }));
    await waitFor(() => expect(writes()).toHaveLength(2));
    await waitFor(() => expect(writes()[1]!.body).not.toBe(''));
    expect(writes()[1]!.body).not.toContain('ps_SECRET');
    expect(document.body.innerHTML).not.toContain('ps_SECRET');
    expect(kept(view.client)).not.toContain('ps_SECRET');
  });

  test('switching off the last way says why, and the redirect address is shown', async () => {
    server.use(
      http.patch(at('/heimdall/v1/providers/idp_1'), () => failure(409, 'last_signin_method')),
    );
    const view = await show(log, '/signin', 'admin');
    expect(
      await screen.findByText(`${window.location.origin}/heimdall/v1/signin/sso/callback`),
    ).toBeTruthy();
    await view.user.click(await screen.findByRole('switch', { name: 'Offer at sign-in' }));
    expect((await screen.findByRole('alert')).textContent).toContain('last way to sign in');
  });
});

describe('taking access away', () => {
  const calls = (rows: object[]) =>
    http.get(at('/huginn/v1/usage'), () => json({ rows, next_cursor: null }));
  const own = () =>
    http.get(at('/heimdall/v1/users/usr_9/keys'), () =>
      json({ keys: [{ id: 'key_u', name: 'mine', hint: 'ok_…9', revoked_at: null }] }),
    );
  const read = (dialog: HTMLElement) => dialog.textContent ?? '';

  test('suspending says what stops, how fast and what stays, and names the keys in use', async () => {
    server.use(
      own(),
      calls([
        { key: 'key_u', calls: 12, credits: 0 },
        { key: 'key_a', calls: 486, credits: 0 },
      ]),
      http.get(at('/odin/v1/settings'), () =>
        json({ settings: [{ name: 'heimdall.token.access_minutes', value: 7 }] }),
      ),
    );
    const view = await show(log, '/users/usr_9', 'admin');
    const dialog = await takeAway(view, SUSPEND);
    await waitFor(() => expect(read(dialog)).toContain('mine, 12 calls today'));
    expect(read(dialog)).toContain('within 5 seconds');
    await waitFor(() => expect(read(dialog)).toContain('up to 7 minutes'));
    within(dialog).getByRole('heading', { name: 'What stops' });
    within(dialog).getByRole('heading', { name: 'What stays' });
    await within(dialog).findByRole('checkbox', { name: /key_a.*486 calls today/ });
    await within(dialog).findByRole('checkbox', { name: /key_b.*No call today/ });
  });

  test('a suspension is undone from the message after it', async () => {
    server.use(
      http.patch(at('/heimdall/v1/users/usr_9'), () => {
        users = [user('usr_9', { status: 'suspended', version: 6 })];
        return json(users[0]!);
      }),
    );
    const view = await show(log, '/users/usr_9', 'admin');
    const dialog = within(await takeAway(view, SUSPEND));
    await dialog.findByRole('checkbox', { name: /key_a/ });
    await view.user.click(dialog.getByRole('button', { name: GO_SUSPEND }));
    await view.user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(writes()[1]?.body).toBe('{"version":6,"status":"active"}'));
  });

  test('ending the sessions asks for no address', async () => {
    server.use(http.delete(at('/heimdall/v1/users/usr_9/sessions'), () => json({})));
    const view = await show(log, '/users/usr_9', 'admin');
    const dialog = within(await takeAway(view, 'Sign out everywhere'));
    expect(dialog.queryByRole('textbox')).toBeNull();
    await view.user.click(dialog.getByRole('button', { name: 'Sign out everywhere' }));
    await waitFor(() =>
      expect(writes()[0]).toMatchObject({
        method: 'DELETE',
        path: '/heimdall/v1/users/usr_9/sessions',
      }),
    );
  });

  test('a member loses the role and keeps the account', async () => {
    users = [user('usr_9', { role: 'developer' })];
    keys = [];
    server.use(http.delete(at('/heimdall/v1/members/usr_9'), () => json({})));
    const view = await show(log, '/users/usr_9', 'admin');
    const dialog = await takeAway(view, 'Remove from the console');
    expect(read(dialog)).toContain('The account stays');
    await within(dialog).findByText(/made no keys/);
    await view.user.click(within(dialog).getByRole('button', { name: /^Remove/ }));
    await waitFor(() =>
      expect(writes()[0]).toMatchObject({ method: 'DELETE', path: '/heimdall/v1/members/usr_9' }),
    );
  });

  test('a key that a program uses is named before it is revoked', async () => {
    server.use(own(), calls([{ key: 'key_u', calls: 12, credits: 0 }]));
    const view = await show(log, '/users/usr_9', 'admin');
    await view.user.click(await screen.findByRole('tab', { name: 'Keys' }));
    await view.user.click(await screen.findByRole('button', { name: 'Revoke mine' }));
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(read(dialog)).toContain('mine, 12 calls today'));
  });

  test('the owner is told before, not after', async () => {
    users = [user('usr_9', { role: 'owner' })];
    await show(log, '/users/usr_9', 'admin');
    await screen.findByText(/cannot be suspended, removed or deleted/);
    expect(press('Take access away')).toBeNull();
  });
});
