// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import type { Invite, Member } from '../../api/hooks/heimdall';
import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, json, record, show } from '../../test/render';

const { server, log } = heimdall();
const sent = record(server);
const writes = () => sent.filter((one) => one.method !== 'GET');

const person = (id: string, name: string, role: string): Member => ({
  user: { id, email: `${id}@example.com`, display_name: name },
  role,
  added_by: 'usr_2',
  added_at: '2026-01-01T00:00:00Z',
});
let members: () => Response;
let invites: () => Response;
const list = (rows: Member[]) => json({ members: rows, next_cursor: null });
const everyone = () =>
  list([
    person('usr_1', 'Ada', 'admin'),
    person('usr_2', 'Olle', 'owner'),
    person('usr_3', '<img src=x>', 'developer'),
  ]);
const invite: Invite = {
  id: 'inv_1',
  email: 'new@example.com',
  role: 'reader',
  expires_at: '2999-01-01T00:00:00Z',
  used_at: null,
  created_by: 'usr_2',
};

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  window.sessionStorage.clear();
  sent.length = 0;
  members = everyone;
  invites = () => json({ invites: [invite], next_cursor: null });
  server.use(
    ...around(),
    http.get(at('/heimdall/v1/members'), () => members()),
    http.get(at('/heimdall/v1/invites'), () => invites()),
    http.get(at('/heimdall/v1/members/:id/keys'), () => json({ keys: [] })),
  );
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const cell = (name: string) => screen.findByRole('cell', { name });
const button = (name: string) => screen.queryByRole('button', { name });
const combo = (name: string) => screen.queryByRole('combobox', { name });

describe('states', () => {
  test('loading, then the rows, with names as text only', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((done) => (release = done));
    server.use(
      http.get(at('/heimdall/v1/members'), async () => {
        await gate;
        return everyone();
      }),
    );
    await show(log, '/members', 'admin');
    await screen.findByRole('heading', { level: 1, name: 'Members' });
    await waitFor(() => expect(screen.getAllByText('Loading').length).toBeGreaterThan(0));
    release();
    await cell('<img src=x>');
    expect(document.querySelector('img[src="x"]')).toBeNull();
    await cell('usr_1@example.com');
    await accessible();
  });

  test('empty', async () => {
    members = () => list([]);
    await show(log, '/members', 'reader');
    await screen.findByText('No member yet.');
  });

  test('an error with its code and request id', async () => {
    members = () => failure(403, 'forbidden');
    await show(log, '/members', 'reader');
    await screen.findByText(/You may not do this/);
    screen.getByText('forbidden');
    screen.getByText('rqs_9');
  });
});

describe('by role', () => {
  test('the owner: selects for others, none for the owner row, and the transfer', async () => {
    members = () => list([person('usr_1', 'Ada', 'owner'), person('usr_3', 'Dev', 'developer')]);
    await show(log, '/members', 'owner');
    await cell('usr_3@example.com');
    expect(combo('Role of Dev')).not.toBeNull();
    expect(combo('Role of Ada')).toBeNull();
    expect(button('Transfer ownership')).not.toBeNull();
    expect(button('Invite')).not.toBeNull();
  });

  test('an admin: no select for oneself or for the owner, and no transfer', async () => {
    await show(log, '/members', 'admin');
    await cell('usr_3@example.com');
    expect(combo('Role of <img src=x>')).not.toBeNull();
    expect(combo('Role of Ada')).toBeNull();
    expect(combo('Role of Olle')).toBeNull();
    expect(button('Remove Olle')).toBeNull();
    expect(button('Remove Ada')).toBeNull();
    expect(button('Transfer ownership')).toBeNull();
  });

  test('an admin cannot open the transfer by its address', async () => {
    await show(log, '/members?transfer=1', 'admin');
    await cell('usr_3@example.com');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test.each(['developer', 'reader'])('%s sees the list and no control', async (role) => {
    const { user } = await show(log, '/members', role);
    await cell('usr_3@example.com');
    expect(screen.queryAllByRole('combobox', { name: /^Role of/ })).toEqual([]);
    expect(button('Invite')).toBeNull();
    expect(screen.queryByRole('button', { name: /Remove/ })).toBeNull();
    await user.click(screen.getByRole('combobox', { name: 'Members and invitations' }));
    await user.click(await screen.findByRole('option', { name: 'Invitations' }));
    await cell('new@example.com');
    expect(screen.queryByRole('button', { name: /Withdraw|Invite/ })).toBeNull();
  });
});

describe('writes', () => {
  test('the role select offers no owner; a change asks first and sends the role', async () => {
    server.use(
      http.put(at('/heimdall/v1/members/usr_3'), () => json(person('usr_3', 'D', 'reader'))),
    );
    const { user } = await show(log, '/members', 'owner');
    await cell('usr_3@example.com');
    await user.click(screen.getByRole('combobox', { name: 'Role of <img src=x>' }));
    const offered = screen.getAllByRole('option').map((one) => one.textContent);
    expect(offered).toEqual(['Admin', 'Developer', 'Reader', 'Manager']);
    await user.click(screen.getByRole('option', { name: 'Reader' }));
    expect(writes()).toEqual([]);
    await user.click(await screen.findByRole('button', { name: 'Change role' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes()).toMatchObject([
      { method: 'PUT', path: '/heimdall/v1/members/usr_3', body: '{"role":"reader"}' },
    ]);
  });

  test.each([
    [403, 'forbidden', 'You may not do this.'],
    [409, 'version_conflict', 'This changed since you opened it.'],
    [429, 'rate_limited', 'Too many requests.'],
  ])('a refusal %i %s has words', async (status, code, words) => {
    server.use(http.put(at('/heimdall/v1/members/usr_3'), () => failure(status, code)));
    const { user } = await show(log, '/members', 'admin');
    await cell('usr_3@example.com');
    await user.click(screen.getByRole('combobox', { name: 'Role of <img src=x>' }));
    await user.click(screen.getByRole('option', { name: 'Reader' }));
    await user.click(await screen.findByRole('button', { name: 'Change role' }));
    const alert = await within(screen.getByRole('dialog')).findByRole('alert');
    expect(alert.textContent).toContain(words);
    expect(alert.textContent).toContain(code);
  });

  test('removing asks for no address and then deletes', async () => {
    server.use(
      http.delete(at('/heimdall/v1/members/usr_3'), () => new HttpResponse(null, { status: 204 })),
    );
    const { user } = await show(log, '/members', 'admin');
    await user.click(await screen.findByRole('button', { name: 'Remove <img src=x>' }));
    expect(writes()).toEqual([]);
    expect(screen.queryByRole('textbox')).toBeNull();
    await accessible();
    const go = screen.getByRole('button', { name: /^Remove/ });
    await waitFor(() => expect(go.matches(':disabled')).toBe(false));
    await user.click(go);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes()).toMatchObject([{ method: 'DELETE', path: '/heimdall/v1/members/usr_3' }]);
  });

  test('inviting sends the address and the role', async () => {
    server.use(http.post(at('/heimdall/v1/invites'), () => json(invite, 201)));
    const { user } = await show(log, '/members?tab=invitations', 'admin');
    await cell('new@example.com');
    await user.click(screen.getByRole('button', { name: 'Invite' }));
    await user.type(screen.getByRole('textbox', { name: 'Address' }), ' b@example.com ');
    await user.click(screen.getByRole('combobox', { name: 'Role' }));
    await user.click(screen.getByRole('option', { name: 'Developer' }));
    await user.click(screen.getByRole('button', { name: 'Send invitation' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes()[0]?.body).toBe('{"email":"b@example.com","role":"developer"}');
  });

  test('mail that is not set up has words', async () => {
    server.use(
      http.post(at('/heimdall/v1/invites'), () =>
        failure(400, 'invalid_request', { reason: 'mail_not_set_up' }),
      ),
    );
    const { user } = await show(log, '/members', 'admin');
    await user.click(await screen.findByRole('button', { name: 'Invite' }));
    await user.type(screen.getByRole('textbox', { name: 'Address' }), 'b@example.com');
    await user.click(screen.getByRole('button', { name: 'Send invitation' }));
    await screen.findByText(/Mail is not set up/);
  });

  test('withdrawing asks first and then deletes', async () => {
    invites = () => json({ invites: [invite], next_cursor: null });
    server.use(
      http.delete(at('/heimdall/v1/invites/inv_1'), () => new HttpResponse(null, { status: 204 })),
    );
    const { user } = await show(log, '/members?tab=invitations', 'admin');
    await user.click(
      await screen.findByRole('button', { name: 'Withdraw the invitation of new@example.com' }),
    );
    expect(writes()).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Withdraw' }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ method: 'DELETE', path: '/heimdall/v1/invites/inv_1' });
  });

  test('no invitation', async () => {
    invites = () => json({ invites: [], next_cursor: null });
    await show(log, '/members?tab=invitations', 'admin');
    await screen.findByText('No invitation yet.');
  });
});

describe('the transfer of the owner', () => {
  beforeEach(() => {
    members = () => list([person('usr_1', 'Ada', 'owner'), person('usr_3', 'Dev', 'developer')]);
  });
  const choose = async (user: Awaited<ReturnType<typeof show>>['user']) => {
    await user.click(await screen.findByRole('combobox', { name: 'New owner' }));
    expect(screen.queryByRole('option', { name: /Ada/ })).toBeNull();
    await user.click(screen.getByRole('option', { name: 'Dev (usr_3@example.com)' }));
  };

  test('says that the owner is signed out, and signs out after it', async () => {
    server.use(
      http.post(
        at('/heimdall/v1/members/transfer-owner'),
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
    const { user, went } = await show(log, '/members?transfer=1', 'owner');
    await screen.findByText(/are signed out at once/);
    await choose(user);
    await user.click(screen.getByRole('button', { name: 'Transfer and sign out' }));
    await waitFor(() => expect(went.some((url) => url.includes('/logout'))).toBe(true));
    expect(writes()[0]?.body).toBe('{"user":"usr_3"}');
  });

  test('an old sign-in leads through a new one and back, and nothing is sent again', async () => {
    server.use(
      http.post(at('/heimdall/v1/members/transfer-owner'), () =>
        failure(403, 'forbidden', { reason: 'sign_in_again' }),
      ),
    );
    const { user, went, unmount } = await show(log, '/members', 'owner');
    await user.click(await screen.findByRole('button', { name: 'Transfer ownership' }));
    await choose(user);
    await user.click(screen.getByRole('button', { name: 'Transfer and sign out' }));
    await screen.findByText(/Your sign-in is too old/);
    await user.click(screen.getByRole('button', { name: 'Sign in again' }));
    await waitFor(() => expect(went).toHaveLength(1));
    const url = new URL(went[0] ?? '');
    expect(url.searchParams.get('prompt')).toBe('login');
    const stored = window.sessionStorage.getItem(`oidc.${url.searchParams.get('state')}`);
    expect(stored).toContain('/console/members?transfer=1');
    expect(writes()).toHaveLength(1);

    unmount();
    sent.length = 0;
    await show(log, '/members?transfer=1', 'owner');
    await screen.findByRole('dialog');
    await screen.findByRole('combobox', { name: 'New owner' });
    expect(writes()).toEqual([]);
  });
});
