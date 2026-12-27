// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import type { components } from '../../api/generated/odin';
import { at, heimdall } from '../../test/fake';
import { accessible, around, failure, json, record, show } from '../../test/render';

type Setting = components['schemas']['Setting'];

const { server, log } = heimdall();
const sent = record(server);
const writes = () => sent.filter((one) => one.method !== 'GET');

const setting = (name: string, value: unknown, more: Partial<Setting> = {}): Setting => ({
  name: `heimdall.${name}`,
  product: 'heimdall',
  type: typeof value === 'boolean' ? 'bool' : Array.isArray(value) ? 'list' : 'text',
  value,
  default: value,
  limits: { min: null, max: null, allowed: null, format: null, max_items: null },
  write_role: 'admin',
  locked: false,
  is_set: true,
  version: 3,
  updated_by: null,
  updated_at: null,
  ...more,
});
let settings: Setting[];
const all = (): Setting[] => [
  setting('signin.password.enabled', true),
  setting('signin.email_code.enabled', false),
  setting('signin.passkey.enabled', true),
  setting('signin.totp.enabled', true),
  setting('signin.require_verified_email', false, { locked: true }),
  setting('registration.policy', 'invite'),
  setting('token.attribute_names', ['team']),
];

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  window.sessionStorage.clear();
  sent.length = 0;
  settings = all();
  server.use(
    ...around(),
    http.get(at('/odin/v1/settings'), () => json({ settings })),
    http.put(at('/odin/v1/settings/:name'), () => json(settings[0] ?? {})),
  );
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const toggle = (name: string) => screen.findByRole('switch', { name });

describe('states', () => {
  test('asks for the settings of heimdall', async () => {
    await show(log, '/signin', 'admin');
    await toggle('Password');
    expect(sent.find((one) => one.path === '/odin/v1/settings')).toMatchObject({
      query: '?product=heimdall',
    });
    await accessible();
  });

  test('loading', async () => {
    server.use(http.get(at('/odin/v1/settings'), () => new Promise<never>(() => {})));
    await show(log, '/signin', 'admin');
    await screen.findByRole('heading', { level: 1, name: 'Sign-in' });
    await waitFor(() => expect(screen.getAllByText('Loading').length).toBeGreaterThan(0));
  });

  test('empty', async () => {
    settings = [];
    await show(log, '/signin', 'admin');
    await screen.findByText('There are no sign-in settings.');
  });

  test('an error with its code', async () => {
    server.use(http.get(at('/odin/v1/settings'), () => failure(403, 'forbidden')));
    await show(log, '/signin', 'admin');
    await screen.findByText('forbidden');
  });

  test.each(['developer', 'reader'])('%s reads and cannot change', async (role) => {
    await show(log, '/signin', role);
    await screen.findByText('Password: On');
    screen.getByText('Who may register: Invited people');
    screen.getByText('Attributes in the token: team');
    expect(screen.queryAllByRole('switch')).toEqual([]);
    expect(screen.queryAllByRole('combobox')).toEqual([]);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  test('a setting that only the owner writes is read only for an admin', async () => {
    settings = [setting('signin.password.enabled', true, { write_role: 'owner' })];
    await show(log, '/signin', 'admin');
    await screen.findByText('Password: On');
    expect(screen.queryByRole('switch')).toBeNull();
  });
});

describe('writes', () => {
  test('a switch sends the version it was made from', async () => {
    const { user } = await show(log, '/signin', 'owner');
    await user.click(await toggle('Code by mail'));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({
      method: 'PUT',
      path: '/odin/v1/settings/heimdall.signin.email_code.enabled',
      body: '{"value":true,"if_version":3}',
    });
  });

  test('the last way that is on cannot be switched off, and a line says why', async () => {
    settings = [
      setting('signin.password.enabled', true),
      setting('signin.email_code.enabled', false),
      setting('signin.passkey.enabled', false),
      // A second step is no way to sign in.
      setting('signin.totp.enabled', true),
    ];
    const { user } = await show(log, '/signin', 'admin');
    const last = await toggle('Password');
    expect(last.hasAttribute('disabled')).toBe(true);
    screen.getByText(/This is the last way to sign in/);
    await user.click(last);
    expect((await toggle('Passkey')).hasAttribute('disabled')).toBe(false);
    expect(writes()).toEqual([]);
  });

  test('a locked setting is shown as such and cannot be changed', async () => {
    await show(log, '/signin', 'admin');
    const locked = await toggle('Require a proved address');
    expect(locked.hasAttribute('disabled')).toBe(true);
    screen.getByText(/Set by the deployment/);
  });

  test('the registration policy', async () => {
    const { user } = await show(log, '/signin', 'admin');
    await user.click(await screen.findByRole('combobox', { name: 'Who may register' }));
    await user.click(screen.getByRole('option', { name: 'Anyone' }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]?.body).toBe('{"value":"open","if_version":3}');
  });

  test('the attribute names', async () => {
    const { user } = await show(log, '/signin', 'admin');
    await user.type(
      await screen.findByRole('textbox', { name: 'Attributes in the token' }),
      'unit{Enter}',
    );
    await user.click(screen.getByRole('button', { name: 'Save attributes' }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]?.body).toBe('{"value":["team","unit"],"if_version":3}');
  });

  test('a stale version has words and the settings are read again', async () => {
    server.use(http.put(at('/odin/v1/settings/:name'), () => failure(409, 'version_conflict')));
    const { user } = await show(log, '/signin', 'admin');
    await user.click(await toggle('Code by mail'));
    await screen.findByText(/This changed since you opened it/);
    await waitFor(() =>
      expect(sent.filter((one) => one.method === 'GET').length).toBeGreaterThan(1),
    );
  });
});
