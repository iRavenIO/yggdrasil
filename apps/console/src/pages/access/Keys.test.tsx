// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import type { Key, MadeKey } from '../../api/hooks/heimdall';
import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, json, record, show } from '../../test/render';

const { server, log } = heimdall();
const sent = record(server);
const writes = () => sent.filter((one) => one.method !== 'GET');

const SECRET = 'odk_abc_the-secret-string-of-this-key';
const key = (id: string, name: string, by: string): Key => ({
  id,
  name,
  hint: 'ab12',
  owner_user: null,
  scopes: ['huginn.call'],
  expires_at: null,
  created_by: by,
  created_at: '2026-01-01T00:00:00Z',
  revoked_at: null,
  last_used_on: null,
});
let keys: (cursor: string | null) => Response;
const page = (rows: Key[], next: string | null = null) => json({ keys: rows, next_cursor: next });

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
  sent.length = 0;
  keys = () => page([key('key_1', 'ci', 'usr_1'), key('key_2', '<b>old</b>', 'usr_9')]);
  server.use(
    ...around(),
    http.get(at('/heimdall/v1/keys'), ({ request }) =>
      keys(new URL(request.url).searchParams.get('cursor')),
    ),
    http.get(at('/heimdall/v1/members'), () =>
      json({
        members: [{ user: { id: 'usr_1', display_name: 'Ada' }, role: 'admin' }],
        next_cursor: null,
      }),
    ),
  );
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const made = (): MadeKey => ({ ...key('key_3', 'deploy', 'usr_1'), secret: SECRET });
const link = (name: string) => screen.findByRole('link', { name });

describe('states', () => {
  test('a key whose last day is over reads as expired, not as active', async () => {
    const past = { ...key('key_1', 'gone', 'usr_1'), expires_at: '2020-01-01T00:00:00Z' };
    const later = { ...key('key_2', 'later', 'usr_1'), expires_at: '2999-01-01T00:00:00Z' };
    const both = { ...past, id: 'key_4', name: 'both', revoked_at: '2020-01-01T00:00:00Z' };
    keys = () => page([past, later, both]);
    await show(log, '/keys', 'reader');
    const row = async (name: string) => within((await link(name)).closest('tr')!);
    (await row('gone')).getByText('Expired');
    expect((await row('gone')).queryByText('Active')).toBeNull();
    (await row('later')).getByText('Active');
    (await row('both')).getByText('Revoked');
  });

  test('rows, with who made each, and names as text only', async () => {
    await show(log, '/keys', 'reader');
    await link('<b>old</b>');
    expect(document.querySelector('td b')).toBeNull();
    screen.getByRole('cell', { name: 'Ada' });
    await screen.findByRole('cell', { name: 'Not a member now (usr_9)' });
    await accessible();
  });

  test('empty', async () => {
    keys = () => page([]);
    await show(log, '/keys', 'reader');
    await screen.findByText('No key yet.');
    expect(screen.queryByRole('button', { name: 'Make a key' })).toBeNull();
  });

  test('an error with its code', async () => {
    keys = () => failure(503, 'store_unavailable');
    await show(log, '/keys', 'reader');
    await screen.findByText('store_unavailable');
  });

  test('loading', async () => {
    server.use(http.get(at('/heimdall/v1/keys'), () => new Promise<never>(() => {})));
    await show(log, '/keys', 'reader');
    await screen.findByRole('heading', { level: 1, name: 'Keys' });
    await waitFor(() => expect(screen.getAllByText('Loading').length).toBeGreaterThan(0));
  });

  test.each(['owner', 'admin', 'developer'])('%s may make and revoke', async (role) => {
    await show(log, '/keys', role);
    await link('ci');
    screen.getByRole('button', { name: 'Make a key' });
    screen.getByRole('button', { name: 'Revoke ci' });
  });

  test('reader may neither make nor revoke', async () => {
    await show(log, '/keys', 'reader');
    await link('ci');
    expect(screen.queryByRole('button', { name: /Make a key|Revoke/ })).toBeNull();
  });
});

describe('the maker', () => {
  test('the filter of former members asks for every page before it answers', async () => {
    keys = (cursor) =>
      cursor === 'two'
        ? page([key('key_2', 'left-behind', 'usr_9')])
        : page([key('key_1', 'ci', 'usr_1')], 'two');
    await show(log, '/keys?maker=former', 'admin');
    await link('left-behind');
    expect(screen.queryByRole('link', { name: 'ci' })).toBeNull();
  });

  test('a filter by a member', async () => {
    await show(log, '/keys?maker=usr_1', 'admin');
    await link('ci');
    expect(screen.queryByRole('link', { name: '<b>old</b>' })).toBeNull();
  });

  test('a key by its address', async () => {
    await show(log, '/keys/key_2', 'reader');
    const dialog = await screen.findByRole('dialog');
    within(dialog).getByText('key_2');
    // Who made it is asked by itself and comes later.
    await within(dialog).findByText('Not a member now (usr_9)');
  });
});

describe('making a key', () => {
  const open = async (role: string) => {
    const view = await show(log, '/keys', role);
    await link('ci');
    await view.user.click(screen.getByRole('button', { name: 'Make a key' }));
    return view;
  };
  const scopes = () =>
    within(screen.getByRole('dialog'))
      .getAllByRole('checkbox')
      .map((box) => /\(([^()]+)\)$/.exec(box.parentElement?.textContent ?? '')?.[1]);

  test('a developer is offered only what a developer may give', async () => {
    await open('developer');
    expect(scopes()).toContain('heimdall.users.read');
    expect(scopes()).toContain('huginn.call');
    for (const scope of ['act_for_user', 'heimdall.users.write', 'heimdall.groups.write']) {
      expect(scopes()).not.toContain(scope);
    }
    await accessible();
  });

  test('an admin is offered act_for_user, and no scope that no key may hold', async () => {
    await open('admin');
    expect(scopes()).toContain('act_for_user');
    expect(scopes()).toHaveLength(20);
    expect(scopes().filter((s) => /members|config|\.keys\.|owner/.test(s ?? ''))).toEqual([]);
  });

  test('the secret is shown once, and is nowhere afterwards', async () => {
    const said: unknown[] = [];
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation((...words) => void said.push(words)),
    );
    server.use(http.post(at('/heimdall/v1/keys'), () => json(made(), 201)));
    const view = await open('admin');
    await view.user.type(screen.getByRole('textbox', { name: 'Name' }), 'deploy');
    await view.user.click(screen.getByRole('checkbox', { name: 'Call models (huginn.call)' }));
    await view.user.click(screen.getByRole('button', { name: 'Make key' }));
    const shown = await screen.findByRole('textbox', { name: 'Key' });
    expect(shown.textContent).toBe(SECRET);
    expect(writes()[0]?.body).toBe('{"name":"deploy","scopes":["huginn.call"]}');
    await view.user.keyboard('{Escape}');
    screen.getByRole('textbox', { name: 'Key' });
    await view.user.click(screen.getByRole('button', { name: 'I have saved it' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(view.client.isFetching()).toBe(0));

    const kept = [
      document.body.innerHTML,
      JSON.stringify(
        view.client
          .getQueryCache()
          .getAll()
          .map((q) => q.state),
      ),
      JSON.stringify(
        view.client
          .getMutationCache()
          .getAll()
          .map((m) => m.state),
      ),
      JSON.stringify({ ...window.sessionStorage }),
      JSON.stringify({ ...window.localStorage }),
      window.location.href,
      JSON.stringify(sent),
      JSON.stringify(said),
    ];
    for (const place of kept) expect(place).not.toContain(SECRET);
    for (const spy of spies) spy.mockRestore();
  });

  test('a key ends with the last second of the day that was typed', async () => {
    server.use(http.post(at('/heimdall/v1/keys'), () => json(made(), 201)));
    const { user } = await open('admin');
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'deploy');
    await user.click(screen.getByRole('checkbox', { name: 'Call models (huginn.call)' }));
    await user.type(screen.getByRole('textbox', { name: 'Expires on (optional)' }), '2099-10-25');
    await user.click(screen.getByRole('button', { name: 'Make key' }));
    await screen.findByRole('textbox', { name: 'Key' });
    expect(JSON.parse(writes()[0]!.body)).toEqual({
      name: 'deploy',
      scopes: ['huginn.call'],
      expires_at: new Date(2099, 9, 25, 23, 59, 59).toISOString(),
    });
  });

  test.each([
    ['2099-02-30', /There is no such day/],
    ['2020-01-01', /The first possible day is/],
  ])('with the day %s no key is made: not one without an end', async (day, words) => {
    const { user } = await open('admin');
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'deploy');
    await user.click(screen.getByRole('checkbox', { name: 'Call models (huginn.call)' }));
    const box = screen.getByRole('textbox', { name: 'Expires on (optional)' });
    await user.type(box, `${day}{Enter}`);
    await screen.findByText(words);
    const make = screen.getByRole<HTMLButtonElement>('button', { name: 'Make key' });
    expect(make.disabled).toBe(true);
    await user.click(make);
    make.closest('form')?.requestSubmit();
    expect(writes()).toEqual([]);
    await user.clear(box);
    expect(make.disabled).toBe(false);
  });

  test('Escape closes the calendar and leaves the form as it is', async () => {
    const { user } = await open('admin');
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'deploy');
    await user.click(screen.getByRole('button', { name: 'Calendar Expires on (optional)' }));
    await screen.findByRole('grid');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('grid')).toBeNull());
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' }).value).toBe('deploy');
  });

  test('two presses make one key', async () => {
    server.use(
      http.post(at('/heimdall/v1/keys'), async () => {
        await new Promise((done) => setTimeout(done, 50));
        return json(made(), 201);
      }),
    );
    const view = await open('admin');
    await view.user.type(screen.getByRole('textbox', { name: 'Name' }), 'deploy');
    await view.user.click(screen.getByRole('checkbox', { name: 'Call models (huginn.call)' }));
    const form = screen.getByRole('button', { name: 'Make key' }).closest('form');
    form?.requestSubmit();
    form?.requestSubmit();
    await screen.findByRole('textbox', { name: 'Key' });
    expect(writes()).toHaveLength(1);
  });

  test('a refused scope is named', async () => {
    server.use(
      http.post(at('/heimdall/v1/keys'), () =>
        failure(400, 'invalid_request', { field: 'scopes', scope: 'huginn.call' }),
      ),
    );
    const view = await open('admin');
    await view.user.type(screen.getByRole('textbox', { name: 'Name' }), 'deploy');
    await view.user.click(screen.getByRole('checkbox', { name: 'Call models (huginn.call)' }));
    await view.user.click(screen.getByRole('button', { name: 'Make key' }));
    await screen.findByText('The server refused the scope huginn.call. Call models');
  });
});

describe('revoking', () => {
  test('asks for the name first', async () => {
    server.use(
      http.delete(at('/heimdall/v1/keys/key_1'), () => new HttpResponse(null, { status: 204 })),
    );
    const { user } = await show(log, '/keys', 'developer');
    await user.click(await screen.findByRole('button', { name: 'Revoke ci' }));
    screen.getByText(/Every program that uses the key ci stops/);
    expect(writes()).toEqual([]);
    await user.type(screen.getByRole('textbox'), 'ci');
    await user.click(screen.getByRole('button', { name: 'Revoke' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes()).toMatchObject([{ method: 'DELETE', path: '/heimdall/v1/keys/key_1' }]);
  });
});
